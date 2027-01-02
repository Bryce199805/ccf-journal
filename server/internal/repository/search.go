package repository

import (
	"regexp"
	"strings"
)

type searchSQL struct {
	where, rank, alias        string
	args, rankArgs, aliasArgs []any
}

func normalizeSpaces(s string) string {
	return strings.Join(strings.Fields(s), " ")
}

// Some non-CCF rows have only the full publisher name. Keep these aliases in
// one place for both the advanced filter and qualified searches like IEEE TAP.
var publisherNames = [][]string{
	{"IEEE", "Institute of Electrical and Electronics Engineers"},
	{"ACM", "Association for Computing Machinery"},
}

func publisherAliases(term string) []string {
	for _, names := range publisherNames {
		for _, name := range names {
			if strings.EqualFold(term, name) || strings.EqualFold(term, name+" Inc.") {
				return names
			}
		}
	}
	return nil
}

func publisherFilter(term string) (string, []any) {
	names := publisherAliases(term)
	if len(names) == 0 {
		names = []string{term}
	}
	var clauses []string
	var args []any
	for _, name := range names {
		pattern := "%" + escapeLike(name) + "%"
		clauses = append(clauses, `e.publisher LIKE ? ESCAPE '\' OR e.ccf_publisher LIKE ? ESCAPE '\'`)
		args = append(args, pattern, pattern)
	}
	return "(" + strings.Join(clauses, " OR ") + ")", args
}

var compactID = strings.NewReplacer("-", "", "–", "", "‑", "", "‐", "", "—", "", " ", "", ".", "")

// Accept pasted identifiers, but never discard arbitrary surrounding text.
var (
	pastedSerial    = regexp.MustCompile(`(?i)^(?:(?:(?:p|e)[ -]?|(?:print|online) )?issn(?:-l)? *:? *)?([0-9]{4})[-‐‑–—. ]?([0-9]{3}[0-9x])$`)
	serialSeparator = regexp.MustCompile(`[/,;|、]`)
)

func serialSearch(term string) (searchSQL, bool) {
	const match = `(e.issn = ? COLLATE NOCASE OR e.eissn = ? COLLATE NOCASE OR ` + previousSerialSQL + `)`
	var q searchSQL
	parts := serialSeparator.Split(term, 2)
	for _, part := range parts {
		m := pastedSerial.FindStringSubmatch(strings.TrimSpace(part))
		if m == nil {
			return searchSQL{}, false
		}
		id := m[1] + "-" + strings.ToUpper(m[2])
		if q.where != "" {
			q.where += " AND "
		}
		q.where += match
		q.args = append(q.args, id, id, id)
		if len(parts) == 1 {
			q.rank = "CASE WHEN e.issn = ? COLLATE NOCASE OR e.eissn = ? COLLATE NOCASE THEN 0 ELSE 1 END"
			q.rankArgs = []any{id, id}
		}
	}
	return q, true
}

const previousSerialSQL = `(e.previous_issns IS NOT NULL AND EXISTS
	(SELECT 1 FROM json_each(e.previous_issns) old WHERE old.value = ? COLLATE NOCASE))`

// Return the catalog spelling, even when the query used different punctuation.
const aliasValueSQL = `(SELECT a.value FROM json_each(e.journal_abbr_aliases) a
	WHERE replace(replace(replace(a.value,'-',''),' ',''),'.','') = ? COLLATE NOCASE LIMIT 1)`

const aliasSQL = `(e.journal_abbr_aliases IS NOT NULL AND ` + aliasValueSQL + ` IS NOT NULL)`

const compactAbbrSQL = `replace(replace(replace(e.journal_abbr,'-',''),' ',''),'.','') = ? COLLATE NOCASE
	OR replace(replace(replace(e.ccf_abbr,'-',''),' ',''),'.','') = ? COLLATE NOCASE`

// CCF may provide only a former abbreviation, e.g. （原 IR）.
const formerAbbrSQL = `replace(replace(replace(replace(replace(e.ccf_abbr,
	'（','('),'）',')'),'-',''),' ',''),'.','') LIKE ? ESCAPE '\'`

func formerAbbrPattern(id string) string {
	return "%(原" + escapeLike(id) + ")"
}

const abbreviationMatch = "(" + compactAbbrSQL + " OR " + formerAbbrSQL + " OR " + aliasSQL + ")"

func abbreviationArgs(id string) []any {
	return []any{id, id, formerAbbrPattern(id), id}
}

const compactIDSQL = compactAbbrSQL + `
	OR replace(replace(e.issn,'-',''),' ','') = ? COLLATE NOCASE
	OR replace(replace(e.eissn,'-',''),' ','') = ? COLLATE NOCASE`

// Citation exports often strip periods. Only broaden known stems in multiword
// titles, leaving acronyms and literal user-supplied wildcards alone.
func citationStem(word string) bool {
	switch strings.ToLower(word) {
	case "acad", "anal", "appl", "artif", "assoc", "autom", "biol", "commun", "comput",
		"electr", "eng", "graph", "inf", "int", "intell", "learn", "mach", "math", "netw",
		"proc", "res", "robot", "sci", "stat", "syst", "technol", "trans", "transp":
		return true
	}
	return false
}

func titlePattern(term string) string {
	words := strings.Fields(term)
	for i, word := range words {
		word = escapeLike(word)
		if len(words) > 1 {
			switch {
			case strings.EqualFold(word, "J."), strings.EqualFold(word, "J"):
				word = "Journal%"
			case len(word) > 2 && strings.HasSuffix(word, ".") && strings.Count(word, ".") == 1:
				word = strings.TrimSuffix(word, ".") + "%"
			case citationStem(word):
				word += "%"
			}
		}
		words[i] = word
	}
	return "%" + strings.Join(words, " ") + "%"
}

func qualifiedPublisher(word string) (string, []any) {
	word = strings.ReplaceAll(word, ".", "")
	if publisherAliases(word) != nil {
		return publisherFilter(word)
	}
	// Joint titles such as the former IEEE/ACM Transactions on Networking
	// can now list just one publisher. Require the joint name in the title.
	if strings.EqualFold(word, "IEEE/ACM") || strings.EqualFold(word, "ACM/IEEE") {
		return `(e.ccf_full LIKE ? OR e.name LIKE ?)`, []any{"%" + word + " %", "%" + word + " %"}
	}
	return "", nil
}

func keywordSearch(raw string, abbrOnly bool) searchSQL {
	// Fold full-width keyboard input without changing the CCF's original
	// parenthesized labels, e.g. EITEE（原 FITEE）.
	term := normalizeSpaces(strings.Map(func(r rune) rune {
		if r >= '！' && r <= '～' && r != '（' && r != '）' {
			return r - '！' + '!'
		}
		return r
	}, raw))
	if term == "" {
		return searchSQL{}
	}
	if !abbrOnly {
		if q, ok := serialSearch(term); ok {
			return q
		}
	}
	id := compactID.Replace(term)
	var q searchSQL
	if abbrOnly {
		if id == "" {
			return searchSQL{where: "0"}
		}
		q.where = abbreviationMatch
		q.args = abbreviationArgs(id)
		q.rank = `CASE WHEN e.journal_abbr = ? COLLATE NOCASE OR e.ccf_abbr = ? COLLATE NOCASE THEN 0
			WHEN matched_abbr_alias IS NOT NULL THEN 2 ELSE 1 END`
		q.rankArgs = []any{term, term}
	} else {
		q = generalSearch(term, id)
	}
	if id == "" {
		return q
	}
	q.alias = aliasValueSQL
	q.aliasArgs = []any{id}
	words := strings.Fields(term)
	if len(words) > 1 {
		publisher, args := qualifiedPublisher(words[0])
		rest := words[1:]
		if publisher == "" {
			publisher, args = qualifiedPublisher(words[len(words)-1])
			rest = words[:len(words)-1]
		}
		if abbr := compactID.Replace(strings.Join(rest, "")); abbr != "" && publisher != "" {
			q.where = "(" + q.where + " OR (" + publisher + " AND " + abbreviationMatch + "))"
			q.args = append(q.args, args...)
			q.args = append(q.args, abbreviationArgs(abbr)...)
			q.alias = "COALESCE(" + q.alias + ", CASE WHEN " + publisher + " THEN " + aliasValueSQL + " END)"
			q.aliasArgs = append(q.aliasArgs, args...)
			q.aliasArgs = append(q.aliasArgs, abbr)
			q.rank = "CASE WHEN " + publisher + " AND (" + compactAbbrSQL + ") THEN 0 ELSE " + q.rank + " END"
			q.rankArgs = append(append(args, abbr, abbr), q.rankArgs...)
		}
	}
	return q
}

func generalSearch(term, id string) searchSQL {
	var fields []string
	var q searchSQL
	contains := "%" + escapeLike(term) + "%"
	for _, column := range []string{"ccf_abbr", "journal_abbr", "issn", "eissn"} {
		fields = append(fields, "e."+column+` LIKE ? ESCAPE '\'`)
		q.args = append(q.args, contains)
	}
	pub, params := publisherFilter(term)
	fields = append(fields, pub)
	q.args = append(q.args, params...)
	title := strings.ReplaceAll(term, " & ", " and ")
	pattern := titlePattern(title)
	for _, col := range []string{"e.name", "e.ccf_full"} {
		like := "replace(" + col + `, ' & ', ' and ') LIKE ? ESCAPE '\'`
		fields = append(fields, like)
		q.args = append(q.args, pattern)
		if literal := "%" + escapeLike(title) + "%"; literal != pattern {
			fields = append(fields, like)
			q.args = append(q.args, literal)
		}
	}
	if id != "" {
		fields = append(fields, compactIDSQL, formerAbbrSQL, aliasSQL)
		q.args = append(q.args, id, id, id, id, formerAbbrPattern(id), id)
		q.rank = `CASE
			WHEN e.journal_abbr = ? COLLATE NOCASE OR e.ccf_abbr = ? COLLATE NOCASE
				OR e.issn = ? COLLATE NOCASE OR e.eissn = ? COLLATE NOCASE THEN 0
			WHEN ` + compactIDSQL + ` THEN 1
			WHEN ` + formerAbbrSQL + ` THEN 1
			WHEN matched_abbr_alias IS NOT NULL THEN 2
			WHEN replace(e.ccf_full, ' & ', ' and ') = ? COLLATE NOCASE
				OR replace(e.name, ' & ', ' and ') = ? COLLATE NOCASE THEN 2
			WHEN e.journal_abbr LIKE ? ESCAPE '\' OR e.ccf_abbr LIKE ? ESCAPE '\' THEN 3
			WHEN replace(e.ccf_full, ' & ', ' and ') LIKE ? ESCAPE '\'
				OR replace(e.name, ' & ', ' and ') LIKE ? ESCAPE '\' THEN 4
			ELSE 5 END`
		prefix := escapeLike(term) + "%"
		titlePrefix := strings.TrimPrefix(pattern, "%")
		q.rankArgs = []any{term, term, term, term, id, id, id, id, formerAbbrPattern(id),
			title, title, prefix, prefix, titlePrefix, titlePrefix}
	}
	q.where = "(" + strings.Join(fields, " OR ") + ")"
	return q
}
