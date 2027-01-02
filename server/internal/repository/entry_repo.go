package repository

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"ccf-directory/internal/model"
)

type EntryRepo struct {
	db *sql.DB
}

func NewEntryRepo(db *sql.DB) *EntryRepo {
	return &EntryRepo{db: db}
}

const entryColumns = `id, type, ccf_domain, ccf_level, ccf_abbr, ccf_full,
	ccf_publisher, ccf_url, ccf_relations, letpub_url, journalid, name,
	journal_abbr, issn, eissn, publisher, country, language,
	periodicity, research_area, is_oa, gold_oa_ratio,
	official_url, submission_url, sci_type, ` + journalIndexes + `,
	impact_factor, realtime_if, five_year_if, jci_value,
	h_index, cite_score, sjr, snip,
	self_citation_rate, review_speed, acceptance_rate,
	article_count, letpub_score,
	xinrui, cas2025, cas2023, wos_zone, wos_status, wos_reason,
	jif, jci_json, citescore_rankings,
	is_ccf, catalog_source, inclusion_reason, last_scraped_at, last_scrape_error,
	journal_abbr_source,journal_abbr_source_url,cas_partitions,latest_cas_year,latest_cas,partition_checked_at,previous_issns,impact_factor_review,journal_abbr_aliases`

const listColumns = `e.id, e.type, e.ccf_domain, e.ccf_level, e.ccf_abbr, e.ccf_full,
	e.ccf_publisher, e.ccf_url, e.ccf_relations, e.letpub_url, e.journalid, e.name, e.journal_abbr, e.issn, e.eissn, e.publisher,
	e.journal_abbr_source, e.journal_abbr_source_url,
	e.impact_factor, e.cite_score, e.h_index,
	e.cas2025, e.xinrui, e.wos_zone, e.wos_status, e.wos_reason, e.sci_type, ` + journalIndexes + `, e.article_count, e.letpub_score,
	e.is_ccf, e.catalog_source, e.inclusion_reason, e.last_scraped_at, e.latest_cas_year, e.latest_cas, e.partition_checked_at, e.impact_factor_review,
	e.type='journal' AND COALESCE(NULLIF(e.journal_abbr,''),e.ccf_abbr,'') COLLATE NOCASE IN (
		SELECT COALESCE(NULLIF(journal_abbr,''),ccf_abbr) AS abbr FROM entries
		WHERE type='journal' AND catalog_source NOT IN ('historical_ccf','historical_non_ccf')
			AND COALESCE(NULLIF(journal_abbr,''),ccf_abbr,'') <> ''
		GROUP BY abbr COLLATE NOCASE HAVING count(*) > 1
	)`

func (r *EntryRepo) GetByID(id int) (*model.Entry, error) {
	query := fmt.Sprintf("SELECT %s FROM entries e WHERE id = ?", entryColumns)
	row := r.db.QueryRow(query, id)
	return model.ScanEntry(row)
}

var (
	ErrInvalidEntryRef   = errors.New("invalid entry reference")
	ErrAmbiguousEntryRef = errors.New("multiple journals match this serial")
	serialRef            = regexp.MustCompile(`^issn-([0-9]{4}-[0-9]{3}[0-9Xx])$`)
)

// Numeric links remain valid for an existing database. A serial link must
// identify exactly one journal, including archived entries with saved notes.
func (r *EntryRepo) GetByRef(ref string) (*model.Entry, error) {
	match := serialRef.FindStringSubmatch(ref)
	if match == nil {
		id, err := strconv.Atoi(ref)
		if err != nil || id <= 0 || strconv.Itoa(id) != ref {
			return nil, ErrInvalidEntryRef
		}
		return r.GetByID(id)
	}
	var id, count int
	err := r.db.QueryRow(`SELECT COALESCE(MIN(id),0), COUNT(*) FROM entries
		WHERE type='journal' AND (issn = ?1 COLLATE NOCASE OR eissn = ?1 COLLATE NOCASE)`, match[1]).Scan(&id, &count)
	// Never redirect a link belonging to a real predecessor, including an
	// archived entry. Former ISSNs resolve only when there is no direct hit.
	if err == nil && count == 0 {
		err = r.db.QueryRow(`SELECT COALESCE(MIN(id),0), COUNT(*) FROM entries e
			WHERE e.type='journal' AND `+previousSerialSQL, match[1]).Scan(&id, &count)
	}
	if err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, sql.ErrNoRows
	}
	if count > 1 {
		return nil, ErrAmbiguousEntryRef
	}
	return r.GetByID(id)
}

// escapeLike escapes LIKE wildcard characters in user input
func escapeLike(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `%`, `\%`)
	s = strings.ReplaceAll(s, `_`, `\_`)
	return s
}

var ErrOwnerRequired = errors.New("device_id or auth required")

// Include legacy primary memberships and all catalog relations. Filtering and
// statistics use the same pairs so a level must match within its own domain.
const memberships = `WITH memberships(entry_id, domain, level) AS (
	SELECT id, ccf_domain, ccf_level FROM entries
	UNION ALL
	SELECT e.id, json_extract(rel.value,'$.domain'), json_extract(rel.value,'$.level')
	FROM entries e, json_each(CASE WHEN json_valid(e.ccf_relations) THEN e.ccf_relations ELSE '[]' END) rel
	WHERE rel.type='object'
) `

func (r *EntryRepo) List(q *model.ListQuery) ([]model.EntryListItem, int64, error) {
	if q.RequiresOwner() && q.UserID == nil && q.DeviceID == "" {
		return nil, 0, ErrOwnerRequired
	}
	var conditions []string
	var args []interface{}
	// Archived entries remain accessible through their owner's personal records.
	if !q.RequiresOwner() {
		conditions = append(conditions, "e.catalog_source NOT IN ('historical_ccf','historical_non_ccf')")
	}

	// Build WHERE conditions
	if q.Type != "" {
		conditions = append(conditions, "e.type = ?")
		args = append(args, q.Type)
	}
	if q.Catalog == "ccf" {
		conditions = append(conditions, "e.is_ccf = 1")
	} else if q.Catalog == "non_ccf" {
		conditions = append(conditions, "e.type = 'journal' AND e.is_ccf = 0 AND e.catalog_source NOT IN ('historical_ccf','historical_non_ccf')")
	}
	domains, levels := q.Domains(), q.Levels()
	var prefix string
	if len(domains) > 0 || len(levels) > 0 {
		prefix = memberships
		var predicates []string
		for _, field := range []struct {
			column string
			values []string
		}{{"domain", domains}, {"level", levels}} {
			if len(field.values) == 0 {
				continue
			}
			placeholders := strings.TrimSuffix(strings.Repeat("?,", len(field.values)), ",")
			predicates = append(predicates, field.column+" IN ("+placeholders+")")
			for _, v := range field.values {
				args = append(args, v)
			}
		}
		conditions = append(conditions, "e.id IN (SELECT entry_id FROM memberships WHERE "+strings.Join(predicates, " AND ")+")")
	}
	filters, params, err := r.journalFilters(q)
	if err != nil {
		return nil, 0, err
	}
	conditions = append(conditions, filters...)
	args = append(args, params...)
	search := keywordSearch(q.Q, q.AbbrOnly)
	if search.where != "" {
		conditions = append(conditions, search.where)
		args = append(args, search.args...)
	}

	// Each personal table has at most one row per owner and entry.
	personal := ", '[]', '', 0, ''"
	var joins string
	var owner any
	if q.UserID != nil || q.DeviceID != "" {
		personal = ", COALESCE(f.tags,'[]'), COALESCE(n.content,''), f.id IS NOT NULL, COALESCE(s.status,'')"
		owner = q.DeviceID
		if q.UserID != nil {
			owner = *q.UserID
		}
		joins = " LEFT JOIN favorites f ON f.entry_id=e.id AND " + ownerPredicate("f", q.UserID) +
			" LEFT JOIN notes n ON n.entry_id=e.id AND " + ownerPredicate("n", q.UserID) +
			" LEFT JOIN submissions s ON s.entry_id=e.id AND " + ownerPredicate("s", q.UserID) + " "
	}
	if q.HasNote {
		conditions = append(conditions, "n.content <> ''")
	}
	if q.Status != "" {
		conditions = append(conditions, "e.type='journal' AND s.entry_id IS NOT NULL")
		if q.Status != "any" {
			conditions = append(conditions, "s.status=?")
			args = append(args, q.Status)
		}
	}
	if q.Favorites {
		conditions = append(conditions, "f.id IS NOT NULL")
		if q.Tag != "" {
			conditions = append(conditions, "EXISTS (SELECT 1 FROM json_each(f.tags) tag WHERE tag.value = ?)")
			args = append(args, q.Tag)
		}
	}

	// Top journal filter uses the latest official CAS partition, not Xinrui.
	if q.Top {
		conditions = append(conditions, "json_extract("+casJSON+", '$.isTop') = 1")
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	// An all-pages export can use the length of the returned rows.
	var total int64
	if q.PerPage != -1 {
		countArgs := args
		countJoins := ""
		if q.RequiresOwner() {
			countJoins = joins
			countArgs = append([]any{owner, owner, owner}, args...)
		}
		countQuery := prefix + "SELECT COUNT(*) FROM entries e " + countJoins + whereClause
		if err := r.db.QueryRow(countQuery, countArgs...).Scan(&total); err != nil {
			return nil, 0, err
		}
	}

	// Sort
	const displayName = "COALESCE(NULLIF(e.journal_abbr, ''), NULLIF(e.ccf_abbr, ''), NULLIF(e.name, ''), e.ccf_full)"
	sortMap := map[string]string{
		"impact_factor": "e.impact_factor",
		"cite_score":    "e.cite_score",
		"name":          displayName,
		"article_count": "e.article_count",
		"ccf_level":     "e.ccf_level",
		"h_index":       "e.h_index",
		"letpub_score":  "e.letpub_score",
	}
	sortCol := "e.is_ccf DESC, e.ccf_level, " + displayName
	if q.Sort != "" {
		if col, ok := sortMap[q.Sort]; ok {
			sortCol = col
		}
	}
	order := "ASC"
	if q.Order == "desc" {
		order = "DESC"
	}
	if q.Sort != "" && q.Sort != "name" && q.Sort != "ccf_level" && q.Order == "" {
		order = "DESC"
	}

	order += " NULLS LAST, e.id ASC"

	// Pagination
	offset := (q.Page - 1) * q.PerPage

	var allArgs []any
	subjectColumn := ", NULL"
	if q.Subject != "" {
		subjectColumn = ", (SELECT group_concat(DISTINCT json_extract(j.value,'$.quartile'))" + subjectRows + ")"
		allArgs = append(allArgs, strings.TrimSpace(q.Subject))
	}
	if q.CASSubject != "" {
		subjectColumn += ", (SELECT group_concat(DISTINCT " + casSubjectZone + ")" + casSubjectRows + ")"
		allArgs = append(allArgs, q.CASSubject)
	} else {
		subjectColumn += ", NULL"
	}
	aliasColumn := ", NULL"
	if search.alias != "" {
		aliasColumn = ", CASE WHEN e.journal_abbr_aliases IS NOT NULL THEN " + search.alias + " END AS matched_abbr_alias"
		allArgs = append(allArgs, search.aliasArgs...)
	}
	if owner != nil {
		allArgs = append(allArgs, owner, owner, owner)
	}
	allArgs = append(allArgs, args...) // WHERE params
	if q.Sort == "" && search.rank != "" {
		sortCol = search.rank + ", " + sortCol
		allArgs = append(allArgs, search.rankArgs...)
	}
	allArgs = append(allArgs, q.PerPage, offset)

	query := prefix + fmt.Sprintf(
		"SELECT %s%s%s%s FROM entries e %s %s ORDER BY %s %s LIMIT ? OFFSET ?",
		listColumns, personal, subjectColumn, aliasColumn, joins, whereClause, sortCol, order,
	)
	rows, err := r.db.Query(query, allArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var items []model.EntryListItem
	for rows.Next() {
		var item model.EntryListItem
		var tagsJSON string
		err := rows.Scan(
			&item.ID, &item.Type, &item.CCFDomain, &item.CCFLevel,
			&item.CCFAbbr, &item.CCFFull, &item.CCFPublisher, &item.CCFUrl, &item.CCFRelations,
			&item.LetPubUrl, &item.JournalID, &item.Name, &item.JournalAbbr, &item.ISSN, &item.EISSN, &item.Publisher,
			&item.JournalAbbrSource, &item.JournalAbbrSourceURL,
			&item.ImpactFactor, &item.CiteScore,
			&item.HIndex, &item.CAS2025, &item.Xinrui, &item.WoSZone, &item.WoSStatus, &item.WoSReason,
			&item.SCIType, &item.IndexTypes, &item.ArticleCount, &item.LetPubScore,
			&item.IsCCF, &item.CatalogSource, &item.InclusionReason, &item.LastScrapedAt, &item.LatestCASYear, &item.LatestCAS, &item.PartitionCheckedAt,
			&item.ImpactFactorReview, &item.AmbiguousAbbr,
			&tagsJSON, &item.Note, &item.IsFavorite, &item.SubmissionStatus, &item.SubjectQuartile, &item.CASSubjectZone,
			&item.MatchedAbbrAlias,
		)
		if err != nil {
			return nil, 0, err
		}
		json.Unmarshal([]byte(tagsJSON), &item.Tags)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}

	if q.PerPage == -1 {
		total = int64(len(items))
	}
	return items, total, nil
}

func (r *EntryRepo) GetStats() (*model.Stats, error) {
	stats := &model.Stats{
		ByDomain:  make(map[string]int),
		ByLevel:   make(map[string]int),
		ByCASZone: make(map[string]int),
	}

	// Total counts
	var catalogJSON string
	if err := r.db.QueryRow("SELECT value FROM catalog_metadata WHERE key = 'journal_catalog'").Scan(&catalogJSON); err == nil && json.Valid([]byte(catalogJSON)) {
		stats.JournalCatalog = json.RawMessage(catalogJSON)
	}
	if err := r.db.QueryRow("SELECT COUNT(*) FROM entries WHERE type = 'conference'").Scan(&stats.TotalConferences); err != nil {
		return nil, err
	}
	// Normalize timestamps before comparisons so offsets, legacy invalid dates
	// and retired records cannot move the apparent publication window.
	c := &stats.Coverage
	if err := r.db.QueryRow(`WITH active AS (
		SELECT is_ccf, impact_factor, wos_zone, json_extract(`+casJSON+`, '$.bigZone') AS cas_zone,
			strftime('%Y-%m-%dT%H:%M:%fZ', last_scraped_at) AS collected,
			strftime('%Y-%m-%dT%H:%M:%fZ', partition_checked_at) AS cas_checked,
			strftime('%Y-%m-%dT%H:%M:%fZ', json_extract(impact_factor_review,'$.checkedAt')) AS if_checked,
			json_extract(impact_factor_review,'$.previous') AS previous_if
		FROM entries e WHERE type='journal' AND catalog_source NOT IN ('historical_ccf','historical_non_ccf')
	)
	SELECT COUNT(*), COUNT(CASE WHEN is_ccf=1 THEN 1 END), COUNT(CASE WHEN is_ccf=0 THEN 1 END),
		COUNT(collected), MIN(collected), MAX(collected),
		COUNT(CASE WHEN julianday(collected)<julianday('now','-90 days') THEN 1 END),
		COUNT(impact_factor), COUNT(if_checked), COUNT(previous_if), MAX(if_checked),
		COUNT(CASE WHEN cas_zone GLOB '[1-4]区' THEN 1 END), COUNT(cas_checked), MAX(cas_checked),
		COUNT(CASE WHEN wos_zone GLOB '[1-4]区' THEN 1 END)
	FROM active`).Scan(&stats.TotalJournals, &stats.CCFJournals, &stats.NonCCFJournals,
		&c.Scraped, &c.FirstScrapedAt, &stats.DataUpdatedAt, &c.OlderThan90Days,
		&c.ImpactFactors, &c.IFReviewed, &c.PreviousIF, &c.LastIFCheck,
		&c.CASZones, &c.CASReviewed, &c.LastCASCheck, &c.JCRZones); err != nil {
		return nil, err
	}

	for _, dimension := range []struct {
		column string
		counts map[string]int
	}{
		{"domain", stats.ByDomain}, {"level", stats.ByLevel},
	} {
		query := memberships + fmt.Sprintf(`SELECT m.%[1]s, COUNT(DISTINCT m.entry_id)
			FROM memberships m JOIN entries e ON e.id=m.entry_id
			WHERE e.catalog_source NOT IN ('historical_ccf','historical_non_ccf') AND m.%[1]s IS NOT NULL GROUP BY m.%[1]s`, dimension.column)
		if err := r.readCounts(query, dimension.counts); err != nil {
			return nil, err
		}
	}

	// The list, TOP and statistics must use the same annual edition.
	if err := r.readCounts(`SELECT COALESCE(NULLIF(json_extract(`+casJSON+`,'$.bigZone'),''),'未分区') AS zone,COUNT(*)
		FROM entries e WHERE type='journal' AND catalog_source NOT IN ('historical_ccf','historical_non_ccf')
		GROUP BY zone ORDER BY zone`, stats.ByCASZone); err != nil {
		return nil, err
	}
	var err error
	stats.Subjects, err = r.readSubjects(`SELECT DISTINCT json_extract(j.value,'$.subject') AS subject
    FROM entries e, json_each(` + jifJSON + `) j
    WHERE e.type = 'journal' AND e.catalog_source NOT IN ('historical_ccf','historical_non_ccf')
    AND CASE WHEN j.type='object' THEN json_extract(j.value,'$.subject') != '' ELSE 0 END ORDER BY subject`)
	if err != nil {
		return nil, err
	}
	stats.CASSubjects, err = r.readSubjects(`SELECT ` + casSubject + ` AS subject FROM entries e, ` + casPairs + `
		WHERE e.type='journal' AND e.catalog_source NOT IN ('historical_ccf','historical_non_ccf') AND ` + validCASPair + `
		GROUP BY subject COLLATE NOCASE ORDER BY COUNT(DISTINCT e.id) DESC, subject`)
	return stats, err
}

func (r *EntryRepo) readSubjects(query string) ([]string, error) {
	rows, err := r.db.Query(query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	subjects := []string{}
	for rows.Next() {
		var subject string
		if err := rows.Scan(&subject); err != nil {
			return nil, err
		}
		subjects = append(subjects, subject)
	}
	return subjects, rows.Err()
}

func (r *EntryRepo) readCounts(query string, counts map[string]int) error {
	rows, err := r.db.Query(query)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var key string
		var count int
		if err := rows.Scan(&key, &count); err != nil {
			return err
		}
		counts[key] = count
	}
	return rows.Err()
}
