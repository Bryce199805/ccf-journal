package repository

import (
	"encoding/json"
	"regexp"
	"strconv"
	"strings"

	"ccf-directory/internal/model"
)

const casJSON = "CASE WHEN json_valid(e.latest_cas) THEN e.latest_cas WHEN json_valid(e.cas2025) THEN e.cas2025 END"
const jifJSON = "CASE WHEN json_valid(e.jif) THEN e.jif ELSE '[]' END"

// Some JIF rows carry several subsets, e.g. "SCIE, SSCI". Surround
// normalized names with commas so the list and filter use whole tokens.
const journalIndexes = `',' || upper(replace(COALESCE(e.sci_type,'') || ',' || COALESCE((
	SELECT group_concat(CASE WHEN j.type='object' THEN json_extract(j.value,'$.subset') END)
	FROM json_each(` + jifJSON + `) j
),'') ,' ','')) || ','`

// The projection and filter use the same JIF subject, including names with commas.
const subjectRows = " FROM json_each(" + jifJSON + ") j WHERE CASE WHEN j.type='object' THEN json_extract(j.value,'$.subject') = ? COLLATE NOCASE ELSE 0 END"

// Only use explicit category/zone pairs in the latest edition. In older
// snapshots one smallZone may accompany several unpaired subject names.
const casPairs = "json_each(" + casJSON + ",'$.smallCategories') s"
const casPair = "CASE WHEN s.type='object' THEN s.value END"
const casSubject = "trim(json_extract(" + casPair + ",'$.category'))"
const casSubjectZone = "json_extract(" + casPair + ",'$.zone')"
const validCASPair = "json_type(" + casJSON + ",'$.smallCategories') = 'array' AND json_type(" + casPair +
	",'$.category') = 'text' AND " + casSubject + " != '' AND " + casSubjectZone + " IN ('1区','2区','3区','4区')"
const casSubjectRows = " FROM " + casPairs + " WHERE " + validCASPair + " AND " + casSubject + " = ? COLLATE NOCASE"

func (r *EntryRepo) journalFilters(q *model.ListQuery) ([]string, []any, error) {
	var clauses []string
	var args []any
	add := func(sql string, values ...any) {
		clauses = append(clauses, sql)
		args = append(args, values...)
	}
	zones := func(column string, values []string, jif bool) string {
		if len(values) == 0 {
			return ""
		}
		for _, z := range values {
			n := strings.TrimSuffix(z, "区")
			if jif {
				args = append(args, "Q"+n)
			} else {
				args = append(args, n+"区")
			}
		}
		return column + " IN (" + strings.TrimSuffix(strings.Repeat("?,", len(values)), ",") + ")"
	}
	if z := zones("json_extract("+casJSON+", '$.bigZone')", q.CASZones(), false); z != "" {
		add(z)
	}
	if q.CASSubject != "" {
		sql := "e.type='journal' AND EXISTS (SELECT 1" + casSubjectRows
		args = append(args, q.CASSubject)
		if z := zones(casSubjectZone, q.CASSubjectZones(), false); z != "" {
			sql += " AND " + z
		}
		add(sql + ")")
	}
	if q.XinruiZone != "" {
		add("json_extract(CASE WHEN json_valid(e.xinrui) THEN e.xinrui END,'$.bigZone') = ?", q.XinruiZone)
	}
	if q.Subject != "" {
		sql := "EXISTS (SELECT 1" + subjectRows
		args = append(args, strings.TrimSpace(q.Subject))
		if z := zones("json_extract(j.value,'$.quartile')", q.WoSZones(), true); z != "" {
			sql += " AND " + z
		}
		add(sql + ")")
	} else if z := zones("e.wos_zone", q.WoSZones(), false); z != "" {
		add(z)
	}
	if q.SCIType != "" {
		add("instr("+journalIndexes+", ?) > 0", ","+q.SCIType+",")
	}
	if q.AbbrSource != "" {
		add("e.type = 'journal' AND e.journal_abbr_source = ?", q.AbbrSource)
	}
	if q.OA != "" {
		add(`CASE WHEN e.is_oa LIKE '%Hybrid%' THEN 'Hybrid'
        WHEN e.is_oa = 'No' OR e.is_oa LIKE 'No LetPub%' THEN 'No'
        WHEN e.is_oa = 'Yes' THEN 'Yes' END = ?`, q.OA)
	}
	if p := normalizeSpaces(q.Publisher); p != "" {
		sql, params := publisherFilter(p)
		add(sql, params...)
	}
	// The API can list both kinds of entries. An absent IF only applies to
	// journals, and a recorded zero still counts as a value.
	switch q.IFReview {
	case "reviewed":
		add("e.type = 'journal' AND e.impact_factor IS NOT NULL AND e.impact_factor_review IS NOT NULL")
	case "unverified":
		add("e.type = 'journal' AND e.impact_factor IS NOT NULL AND e.impact_factor_review IS NULL")
	case "missing":
		add("e.type = 'journal' AND e.impact_factor IS NULL")
	}
	if q.MinIF != nil {
		add("e.impact_factor >= ?", *q.MinIF)
	}
	if q.MaxIF != nil {
		add("e.impact_factor <= ?", *q.MaxIF)
	}
	if q.MinArticles != nil {
		add("e.article_count >= ?", *q.MinArticles)
	}
	if q.MaxArticles != nil {
		add("e.article_count <= ?", *q.MaxArticles)
	}
	if q.MinSelf != nil || q.MaxSelf != nil {
		const percent = "substr(e.self_citation_rate,1,length(e.self_citation_rate)-1)"
		add("substr(e.self_citation_rate,-1)='%' AND CASE WHEN json_valid(" + percent + ") THEN json_type(" + percent + ") IN ('integer','real') END")
		if q.MinSelf != nil {
			add("CAST("+percent+" AS REAL) >= ?", *q.MinSelf)
		}
		if q.MaxSelf != nil {
			add("CAST("+percent+" AS REAL) <= ?", *q.MaxSelf)
		}
	}
	if q.MaxReviewWeeks != nil {
		ids, err := r.withinReviewTime(*q.MaxReviewWeeks)
		if err != nil {
			return nil, nil, err
		}
		add("e.id IN (SELECT value FROM json_each(?))", ids)
	}
	return clauses, args, nil
}

var reviewDays = regexp.MustCompile(`(?i)(?:review time|submission to decision after review):\s*([0-9.]+)\s*days?`)
var reviewPeriod = regexp.MustCompile(`(?i)(?:^|平均|[,，;；：:]\s*)(?:[0-9.]+\s*[-~–]\s*)?([0-9.]+)\s*(周|weeks?|个?月)`)

// Use publisher review times before estimates. Never use time to first decision,
// or acceptance/publication times. Treat a range as its upper bound.
func reviewWeeks(raw string) (float64, bool) {
	if match := reviewDays.FindStringSubmatch(raw); match != nil {
		d, err := strconv.ParseFloat(match[1], 64)
		return d / 7, err == nil && d > 0
	}
	if _, publisher, ok := strings.Cut(raw, "来源"); ok {
		raw = publisher
	}
	match := reviewPeriod.FindStringSubmatch(strings.TrimSpace(raw))
	if match == nil {
		return 0, false
	}
	n, err := strconv.ParseFloat(match[1], 64)
	if strings.HasSuffix(match[2], "月") {
		n *= 52.0 / 12
	}
	return n, err == nil && n > 0
}

// Only parse review text when requested. Pass one JSON array to SQLite so that
// both the count and page queries apply the same filter even for old snapshots.
func (r *EntryRepo) withinReviewTime(limit float64) (string, error) {
	rows, err := r.db.Query("SELECT id,review_speed FROM entries WHERE type='journal' AND review_speed IS NOT NULL")
	if err != nil {
		return "", err
	}
	defer rows.Close()
	ids := []int{}
	for rows.Next() {
		var id int
		var raw string
		if err := rows.Scan(&id, &raw); err != nil {
			return "", err
		}
		if weeks, ok := reviewWeeks(raw); ok && weeks <= limit {
			ids = append(ids, id)
		}
	}
	if err := rows.Err(); err != nil {
		return "", err
	}
	b, err := json.Marshal(ids)
	return string(b), err
}
