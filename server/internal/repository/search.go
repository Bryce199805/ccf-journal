package repository

import "strings"

type searchSQL struct {
	where, rank    string
	args, rankArgs []any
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

const previousSerialSQL = `(e.previous_issns IS NOT NULL AND EXISTS
	(SELECT 1 FROM json_each(e.previous_issns) old WHERE old.value = ? COLLATE NOCASE))`

const compactAbbrSQL = `replace(replace(replace(e.journal_abbr,'-',''),' ',''),'.','') = ? COLLATE NOCASE
	OR replace(replace(replace(e.ccf_abbr,'-',''),' ',''),'.','') = ? COLLATE NOCASE`

const compactIDSQL = compactAbbrSQL + `
	OR replace(replace(e.issn,'-',''),' ','') = ? COLLATE NOCASE
	OR replace(replace(e.eissn,'-',''),' ','') = ? COLLATE NOCASE`

// Only expand whole abbreviated words ("Trans.", "Intell.") in title queries.
// Escape wildcards supplied by the user, including in abbreviated words.
func titlePattern(term string) string {
	words := strings.Fields(term)
	for i, word := range words {
		word = escapeLike(word)
		if len(words) > 1 && len(word) > 2 && strings.HasSuffix(word, ".") && strings.Count(word, ".") == 1 {
			word = strings.TrimSuffix(word, ".") + "%"
		}
		words[i] = word
	}
	return "%" + strings.Join(words, " ") + "%"
}

func keywordSearch(raw string) searchSQL {
	term := normalizeSpaces(raw)
	if term == "" {
		return searchSQL{}
	}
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
		fields = append(fields, "replace("+col+`, ' & ', ' and ') LIKE ? ESCAPE '\'`)
		q.args = append(q.args, pattern)
	}
	if id := compactID.Replace(term); id != "" {
		if len(id) == 8 {
			serial := id[:4] + "-" + id[4:]
			if serialRef.MatchString("issn-" + serial) {
				fields = append(fields, previousSerialSQL)
				q.args = append(q.args, serial)
			}
		}
		fields = append(fields, compactIDSQL)
		q.args = append(q.args, id, id, id, id)
		q.rank = `CASE
			WHEN e.journal_abbr = ? COLLATE NOCASE OR e.ccf_abbr = ? COLLATE NOCASE
				OR e.issn = ? COLLATE NOCASE OR e.eissn = ? COLLATE NOCASE THEN 0
			WHEN ` + compactIDSQL + ` THEN 1
			WHEN replace(e.ccf_full, ' & ', ' and ') = ? COLLATE NOCASE
				OR replace(e.name, ' & ', ' and ') = ? COLLATE NOCASE THEN 2
			WHEN e.journal_abbr LIKE ? ESCAPE '\' OR e.ccf_abbr LIKE ? ESCAPE '\' THEN 3
			ELSE 4 END`
		prefix := escapeLike(term) + "%"
		q.rankArgs = []any{term, term, term, term, id, id, id, id, title, title, prefix, prefix}
	}
	words := strings.Fields(term)
	if len(words) > 1 {
		qualifier, rest := words[0], words[1:]
		if publisherAliases(qualifier) == nil {
			qualifier, rest = words[len(words)-1], words[:len(words)-1]
		}
		if abbr := compactID.Replace(strings.Join(rest, "")); abbr != "" && publisherAliases(qualifier) != nil {
			publisher, args := publisherFilter(qualifier)
			fields = append(fields, "("+publisher+" AND ("+compactAbbrSQL+"))")
			q.args = append(q.args, args...)
			q.args = append(q.args, abbr, abbr)
		}
	}
	q.where = "(" + strings.Join(fields, " OR ") + ")"
	return q
}
