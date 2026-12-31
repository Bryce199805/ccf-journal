package db

import (
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"os"
	"sort"
	"strconv"
	"strings"

	"ccf-directory/internal/model"
)

// ImportData represents the data to import
type ImportData struct {
	RejectedNonCCF           []string                    `json:"rejectedNonCCF"`
	JournalCatalog           json.RawMessage             `json:"journalCatalog"`
	JournalCatalogComplete   bool                        `json:"journalCatalogComplete"`
	Journals                 []JournalImport             `json:"journals"`
	Conferences              []ConferenceImport          `json:"conferences"`
	RetiredJournalIdentities []JournalIdentityRetirement `json:"retiredJournalIdentities"`
}

// A verified predecessor must be detached before title-based lookup of its successor.
// This updates catalog metadata only; entry IDs, metrics and personal references stay intact.
type JournalIdentityRetirement struct {
	Kind          string `json:"kind,omitempty"`
	JournalID     string `json:"journalid"`
	ISSN          string `json:"issn"`
	EISSN         string `json:"eissn,omitempty"`
	ExpectedName  string `json:"expectedName"`
	LegacyFull    string `json:"legacyFull"`
	SuccessorFull string `json:"successorFull"`
	SuccessorISSN string `json:"successorIssn"`
	Reason        string `json:"reason"`
}

func retireJournalIdentities(tx *sql.Tx, data ImportData) error {
	if len(data.RetiredJournalIdentities) > 0 && !data.JournalCatalogComplete {
		return fmt.Errorf("journal identity retirement requires a complete catalog")
	}
	for _, retired := range data.RetiredJournalIdentities {
		if retired.JournalID == "" || retired.ISSN == "" || retired.ExpectedName == "" ||
			retired.LegacyFull == "" || retired.SuccessorFull == "" || retired.SuccessorISSN == "" {
			return fmt.Errorf("incomplete journal identity retirement")
		}
		replacementExists := false
		for _, journal := range data.Journals {
			if journal.CCFFull == retired.SuccessorFull && journal.JournalID != retired.JournalID &&
				(journal.IsCCF == nil || *journal.IsCCF) &&
				(journal.ISSN == retired.SuccessorISSN || journal.EISSN == retired.SuccessorISSN) {
				replacementExists = true
				break
			}
		}
		if !replacementExists {
			return fmt.Errorf("missing verified successor identity for %s", retired.LegacyFull)
		}
		if retired.Kind == "same_title_mismatch" {
			// This journal was never the catalog member. Keep its actual
			// publisher, provider data and personal records, without CCF links.
			if retired.EISSN == "" || retired.ISSN == retired.SuccessorISSN || retired.LegacyFull == retired.SuccessorFull {
				return fmt.Errorf("incomplete namesake correction for %s", retired.SuccessorFull)
			}
			_, err := tx.Exec(`UPDATE entries SET ccf_domain='',ccf_level='',ccf_abbr='',ccf_publisher='',ccf_url='',
				journal_abbr=NULL,journal_abbr_source=NULL,journal_abbr_source_url=NULL,journal_abbr_aliases=NULL
				WHERE type='journal' AND journalid=? AND issn=? AND name=? AND ccf_full=?
				AND (eissn IS NULL OR eissn='' OR eissn=?)`, retired.JournalID, retired.ISSN, retired.ExpectedName, retired.SuccessorFull, retired.EISSN)
			if err != nil {
				return err
			}
		}
		result, err := tx.Exec(`UPDATE entries SET is_ccf = 0, ccf_relations = NULL,
			catalog_source = 'historical_ccf', inclusion_reason = ?, ccf_full = ?,
			updated_at = CURRENT_TIMESTAMP
			WHERE type = 'journal' AND journalid = ? AND issn = ? AND name = ?
			  AND (?6='' OR eissn IS NULL OR eissn='' OR eissn=?6)
			  AND ccf_full IN (?2,?7)
			  AND (is_ccf, ccf_relations, catalog_source, inclusion_reason, ccf_full)
			    IS NOT (0, NULL, 'historical_ccf', ?1, ?2)`,
			retired.Reason, retired.LegacyFull, retired.JournalID, retired.ISSN, retired.ExpectedName, retired.EISSN, retired.SuccessorFull)
		if err != nil {
			return err
		}
		count, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if count == 0 {
			var unresolved int
			if err := tx.QueryRow(`SELECT count(*) FROM entries WHERE type = 'journal'
				AND journalid = ? AND ccf_full = ?`, retired.JournalID, retired.SuccessorFull).Scan(&unresolved); err != nil {
				return err
			}
			if unresolved > 0 {
				return fmt.Errorf("predecessor snapshot does not match retirement for %s", retired.SuccessorFull)
			}
		}
	}
	return nil
}

type JournalImport struct {
	CCFDomain         string      `json:"ccfDomain"`
	CCFLevel          string      `json:"ccfLevel"`
	CCFAbbr           string      `json:"ccfAbbr"`
	CCFFull           string      `json:"ccfFull"`
	CCFPublisher      string      `json:"ccfPublisher"`
	CCFUrl            string      `json:"ccfUrl"`
	CCFRelations      interface{} `json:"ccfRelations"`
	LetPubUrl         string      `json:"letpubUrl"`
	JournalID         string      `json:"journalid"`
	Name              string      `json:"name"`
	JournalAbbr       string      `json:"journalAbbr"`
	ISSN              string      `json:"issn"`
	EISSN             string      `json:"eissn"`
	PreviousISSNs     []string    `json:"previousISSNs"`
	Publisher         string      `json:"publisher"`
	Country           string      `json:"country"`
	Language          string      `json:"language"`
	Periodicity       string      `json:"periodicity"`
	ResearchArea      string      `json:"researchArea"`
	IsOA              string      `json:"isOA"`
	GoldOARatio       string      `json:"goldOARatio"`
	OfficialUrl       string      `json:"officialUrl"`
	SubmissionUrl     string      `json:"submissionUrl"`
	SCIType           string      `json:"sciType"`
	ImpactFactor      interface{} `json:"impactFactor"`
	RealtimeIF        interface{} `json:"realtimeIF"`
	FiveYearIF        interface{} `json:"fiveYearIF"`
	JCIValue          interface{} `json:"jciValue"`
	HIndex            interface{} `json:"hIndex"`
	CiteScore         interface{} `json:"citeScore"`
	SJR               interface{} `json:"sjr"`
	SNIP              interface{} `json:"snip"`
	SelfCitationRate  string      `json:"selfCitationRate"`
	ReviewSpeed       string      `json:"reviewSpeed"`
	AcceptanceRate    string      `json:"acceptanceRate"`
	ArticleCount      interface{} `json:"articleCount"`
	LetPubScore       interface{} `json:"letpubScore"`
	Xinrui            interface{} `json:"xinrui"`
	CAS2025           interface{} `json:"cas2025"`
	CAS2023           interface{} `json:"cas2023"`
	WoSZone           string      `json:"wosZone"`
	WoSStatus         string      `json:"wosStatus"`
	WoSReason         string      `json:"wosReason"`
	JIF               interface{} `json:"jif"`
	JCI               interface{} `json:"jci"`
	CiteScoreRankings interface{} `json:"citeScoreRankings"`
	IsCCF             *bool       `json:"isCCF"`
	CatalogSource     string      `json:"catalogSource"`
	InclusionReason   string      `json:"inclusionReason"`
	LastScrapedAt     string      `json:"lastScrapedAt"`
	FetchedAt         string      `json:"fetchedAt"`

	JournalAbbrSource    string         `json:"journalAbbrSource"`
	JournalAbbrSourceURL string         `json:"journalAbbrSourceUrl"`
	JournalAbbrAliases   []string       `json:"journalAbbrAliases"`
	CASPartitions        map[string]any `json:"casPartitions"`
	LatestCASYear        string         `json:"latestCASYear"`
	LatestCAS            any            `json:"latestCAS"`
	PartitionCheckedAt   string         `json:"partitionCheckedAt"`

	ImpactFactorReview *model.ImpactFactorReview `json:"impactFactorReview"`
}

type ConferenceImport struct {
	Domain    string `json:"domain"`
	Level     string `json:"level"`
	Abbr      string `json:"abbr"`
	Full      string `json:"full"`
	Publisher string `json:"publisher"`
	Url       string `json:"url"`
}

func toFloat64(v interface{}) *float64 {
	var f float64
	switch val := v.(type) {
	case float64:
		f = val
	case string:
		var err error
		f, err = strconv.ParseFloat(strings.TrimSpace(val), 64)
		if err != nil {
			return nil
		}
	default:
		return nil
	}
	if math.IsNaN(f) || math.IsInf(f, 0) {
		return nil
	}
	return &f
}

func toInt(v interface{}) *int {
	switch val := v.(type) {
	case float64:
		i := int(val)
		if float64(i) == val {
			return &i
		}
	case string:
		if i, err := strconv.Atoi(strings.TrimSpace(val)); err == nil {
			return &i
		}
	}
	return nil
}

// Legacy imports can predate the scraper's missing-IF normalization.
func importedIF(j JournalImport) *float64 {
	value := toFloat64(j.ImpactFactor)
	if value != nil && *value == 0 && j.WoSZone == "" &&
		(j.WoSStatus == "not_indexed" || j.WoSStatus == "partition_unavailable") {
		rows, _ := j.JIF.([]any)
		for _, v := range rows {
			row, _ := v.(map[string]any)
			switch row["quartile"] {
			case "Q1", "Q2", "Q3", "Q4":
				return value
			}
		}
		return nil
	}
	return value
}

func toJSON(v interface{}) *string {
	if v == nil {
		return nil
	}
	b, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	s := string(b)
	if s == "null" || s == `""` {
		return nil
	}
	return &s
}

func strPtr(s string) *string {
	if s == "" || s == "-" {
		return nil
	}
	return &s
}

var entryImportColumns = []string{
	"type", "ccf_domain", "ccf_level", "ccf_abbr", "ccf_full", "ccf_publisher", "ccf_url", "ccf_relations",
	"letpub_url", "journalid", "name", "journal_abbr", "issn", "eissn", "publisher", "country", "language",
	"periodicity", "research_area", "is_oa", "gold_oa_ratio", "official_url", "submission_url", "sci_type",
	"impact_factor", "realtime_if", "five_year_if", "jci_value", "h_index", "cite_score", "sjr", "snip",
	"self_citation_rate", "review_speed", "acceptance_rate", "article_count", "letpub_score",
	"xinrui", "cas2025", "cas2023", "wos_zone", "wos_status", "wos_reason", "jif", "jci_json", "citescore_rankings",
	"is_ccf", "catalog_source", "inclusion_reason", "last_scraped_at", "last_scrape_error",
	"journal_abbr_source", "journal_abbr_source_url", "cas_partitions", "latest_cas_year", "latest_cas", "partition_checked_at",
	"previous_issns", "impact_factor_review", "journal_abbr_aliases",
}

// Prefer the named annual partitions. Older snapshots may only have the
// legacy year-specific fields, or a single latestCAS and its explicit year.
func journalPartitions(j JournalImport) (map[string]any, string) {
	annual := map[string]any{}
	add := func(year string, data any) {
		if len(year) != 4 || !strings.HasPrefix(year, "20") || strings.Trim(year, "0123456789") != "" || annual[year] != nil {
			return
		}
		if obj, ok := data.(map[string]any); ok && len(obj) > 0 {
			annual[year] = data
		}
	}
	for year, data := range j.CASPartitions {
		add(year, data)
	}
	add("2025", j.CAS2025)
	add("2023", j.CAS2023)
	add(j.LatestCASYear, j.LatestCAS)
	var latest string
	for year := range annual {
		if year > latest {
			latest = year
		}
	}
	if latest == "" {
		return nil, ""
	}
	return annual, latest
}

func journalImportArgs(j JournalImport) []interface{} {
	isCCF := true
	if j.IsCCF != nil {
		isCCF = *j.IsCCF
	}
	catalogSource := j.CatalogSource
	if catalogSource == "" {
		catalogSource = "ccf"
	}
	inclusionReason := j.InclusionReason
	if inclusionReason == "" {
		inclusionReason = "CCF推荐目录"
	}
	lastScrapedAt := j.LastScrapedAt
	if lastScrapedAt == "" {
		lastScrapedAt = j.FetchedAt
	}
	annual, year := journalPartitions(j)
	return []interface{}{
		"journal", j.CCFDomain, j.CCFLevel, j.CCFAbbr, j.CCFFull, j.CCFPublisher, j.CCFUrl,
		toJSON(j.CCFRelations), strPtr(j.LetPubUrl), strPtr(j.JournalID), strPtr(j.Name), strPtr(j.JournalAbbr), strPtr(j.ISSN), strPtr(j.EISSN),
		strPtr(j.Publisher), strPtr(j.Country), strPtr(j.Language), strPtr(j.Periodicity),
		strPtr(j.ResearchArea), strPtr(j.IsOA), strPtr(j.GoldOARatio), strPtr(j.OfficialUrl),
		strPtr(j.SubmissionUrl), strPtr(j.SCIType), importedIF(j), toFloat64(j.RealtimeIF),
		toFloat64(j.FiveYearIF), toFloat64(j.JCIValue), toInt(j.HIndex), toFloat64(j.CiteScore),
		toFloat64(j.SJR), toFloat64(j.SNIP), strPtr(j.SelfCitationRate), strPtr(j.ReviewSpeed),
		strPtr(j.AcceptanceRate), toInt(j.ArticleCount), toFloat64(j.LetPubScore), toJSON(j.Xinrui),
		toJSON(annual["2025"]), toJSON(annual["2023"]), strPtr(j.WoSZone), strPtr(j.WoSStatus), strPtr(j.WoSReason),
		toJSON(j.JIF), toJSON(j.JCI), toJSON(j.CiteScoreRankings), isCCF, catalogSource, inclusionReason,
		strPtr(lastScrapedAt), nil,
		strPtr(j.JournalAbbrSource), strPtr(j.JournalAbbrSourceURL), toJSON(annual), strPtr(year), toJSON(annual[year]), strPtr(j.PartitionCheckedAt),
		toJSON(j.PreviousISSNs), toJSON(j.ImpactFactorReview), toJSON(j.JournalAbbrAliases),
	}
}

func conferenceImportArgs(c ConferenceImport) []interface{} {
	args := make([]interface{}, len(entryImportColumns))
	args[0], args[1], args[2], args[3] = "conference", c.Domain, c.Level, c.Abbr
	args[4], args[5], args[6] = c.Full, c.Publisher, c.Url
	args[46], args[47], args[48] = true, "ccf", "CCF推荐目录"
	return args
}

func findExistingJournalID(tx *sql.Tx, j JournalImport, complete bool) (int, error) {
	// A serial can move between the print and electronic fields on correction.
	// UNION deduplicates hits on the same entry but exposes competing IDs.
	var low, high sql.NullInt64
	err := tx.QueryRow(`SELECT min(id), max(id) FROM (
		SELECT id FROM entries WHERE type='journal' AND journalid=?
		UNION SELECT id FROM entries WHERE type='journal' AND issn IN (?2,?3)
		UNION SELECT id FROM entries WHERE type='journal' AND eissn IN (?2,?3)
	)`, strPtr(j.JournalID), strPtr(j.ISSN), strPtr(j.EISSN)).Scan(&low, &high)
	if err != nil {
		return 0, err
	}
	if low != high {
		return 0, fmt.Errorf("conflicting journal identifiers for %q: entries %d and %d", j.CCFFull, low.Int64, high.Int64)
	}
	strongID := int(low.Int64)
	column, value := "ccf_full", j.CCFFull
	if value == "" || value == "-" {
		// An acronym is only a fallback when no stronger match or title exists.
		if strongID != 0 {
			return strongID, nil
		}
		column, value = "ccf_abbr", j.CCFAbbr
	}
	if value == "" || value == "-" {
		return strongID, nil
	}
	query := "SELECT min(id), max(id) FROM entries WHERE type='journal' AND " + column + "=?"
	if strongID != 0 && complete && (j.IsCCF == nil || *j.IsCCF) {
		// A complete catalog retires superseded title-only placeholders separately.
		query += " AND (journalid IS NOT NULL OR issn IS NOT NULL OR eissn IS NOT NULL)"
	}
	if err := tx.QueryRow(query, value).Scan(&low, &high); err != nil {
		return 0, err
	}
	if low != high || (strongID != 0 && low.Valid && int(low.Int64) != strongID) {
		return 0, fmt.Errorf("ambiguous journal %s %q: identifier match %d, name matches %v..%v", column, value, strongID, low.Int64, high.Int64)
	}
	if strongID != 0 {
		return strongID, nil
	}
	if low.Valid {
		// A title (or legacy acronym) alone cannot resolve contradictory IDs.
		var incompatible bool
		if err := tx.QueryRow(`SELECT
			(journalid IS NOT NULL AND ?1 IS NOT NULL AND journalid != ?1)
			OR ((issn IS NOT NULL OR eissn IS NOT NULL) AND (?2 IS NOT NULL OR ?3 IS NOT NULL))
			FROM entries WHERE id=?4`, strPtr(j.JournalID), strPtr(j.ISSN), strPtr(j.EISSN), low.Int64).Scan(&incompatible); err != nil {
			return 0, err
		}
		if incompatible {
			return 0, fmt.Errorf("journal %s %q matches entry %d only by name with incompatible identifiers", column, value, low.Int64)
		}
	}
	return int(low.Int64), nil
}

var aliasSeparators = strings.NewReplacer("-", "", " ", "", ".", "")

func abbreviationKey(value string) string {
	return strings.ToUpper(aliasSeparators.Replace(value))
}

// Check the packet again before a complete snapshot can archive existing rows.
func validateMembership(data ImportData, previous []byte) error {
	for _, j := range data.Journals {
		if len(j.JournalAbbrAliases) > 0 {
			seen := map[string]bool{"": true, abbreviationKey(j.JournalAbbr): true, abbreviationKey(j.CCFAbbr): true}
			for _, alias := range j.JournalAbbrAliases {
				key := abbreviationKey(alias)
				if abbreviationKey(j.JournalAbbr) == "" || strings.TrimSpace(alias) != alias || seen[key] {
					return fmt.Errorf("invalid abbreviation alias for journal %q", j.JournalID)
				}
				seen[key] = true
			}
		}
		if j.ImpactFactorReview != nil {
			value := importedIF(j)
			if value == nil || *value <= 0 || !j.ImpactFactorReview.Valid() {
				return fmt.Errorf("invalid impact factor review for journal %q", j.JournalID)
			}
		}
	}
	if !data.JournalCatalogComplete {
		return nil
	}
	// Legacy packets with no edition metadata may only update an unversioned database.
	if (len(data.JournalCatalog) == 0 || string(data.JournalCatalog) == "null") && (len(previous) == 0 || string(previous) == "null") {
		return nil
	}
	var meta struct {
		PDF   string `json:"formalPdfSha256"`
		Audit struct {
			Titles    int    `json:"uniqueJournalTitles"`
			Relations int    `json:"verifiedRelations"`
			Digest    string `json:"relationsSha256"`
		} `json:"pdfAudit"`
	}
	if err := json.Unmarshal(data.JournalCatalog, &meta); err != nil {
		return fmt.Errorf("missing catalog audit: %w", err)
	}
	// Packets produced before relation digests were included identify this edition by its PDF.
	if meta.PDF == "271b630b576bf8a4f802e767f5694caded93680e22b3a19bef7902591c45c1d3" {
		meta.Audit.Digest = "0e16256c0e76640a7fa7ca5cd528d3b4b7bd1e7ff711878697d32ec6d6846d9c"
	}
	var keys []string
	titles := map[string]bool{}
	for _, j := range data.Journals {
		if j.IsCCF != nil && !*j.IsCCF {
			continue
		}
		if titles[j.CCFFull] {
			return fmt.Errorf("duplicate CCF journal %s", j.CCFFull)
		}
		titles[j.CCFFull] = true
		relations, _ := j.CCFRelations.([]interface{})
		for _, value := range relations {
			rel, _ := value.(map[string]interface{})
			domain, _ := rel["domain"].(string)
			level, _ := rel["level"].(string)
			full, _ := rel["full"].(string)
			abbr, _ := rel["abbr"].(string)
			if full != j.CCFFull || domain == "" {
				return fmt.Errorf("invalid relation for %s", j.CCFFull)
			}
			keys = append(keys, strings.Join([]string{domain, level, full, abbr}, "\t"))
		}
	}
	sort.Strings(keys)
	if len(titles) != meta.Audit.Titles || len(keys) != meta.Audit.Relations || fmt.Sprintf("%x", sha256.Sum256([]byte(strings.Join(keys, "\n")))) != meta.Audit.Digest {
		return fmt.Errorf("catalog membership does not match the audited edition")
	}
	return nil
}

// ImportFromJSON incrementally inserts or updates catalog data while preserving entry IDs.
func ImportFromJSON(db *sql.DB, path string) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("failed to read import file: %w", err)
	}

	var importData ImportData
	if err := json.Unmarshal(data, &importData); err != nil {
		return fmt.Errorf("failed to parse import file: %w", err)
	}

	return importCatalog(db, importData, nil)
}

func importCatalog(db *sql.DB, importData ImportData, release *ReleaseInfo) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var previous []byte
	if err := tx.QueryRow("SELECT value FROM catalog_metadata WHERE key='journal_catalog'").Scan(&previous); err != nil && err != sql.ErrNoRows {
		return err
	}
	if err := validateMembership(importData, previous); err != nil {
		return err
	}
	for _, id := range importData.RejectedNonCCF {
		if id == "" {
			return fmt.Errorf("empty rejected journal ID")
		}
		if _, err := tx.Exec(`UPDATE entries SET catalog_source='historical_non_ccf', inclusion_reason='已退出非 CCF 收录范围', updated_at=CURRENT_TIMESTAMP WHERE type='journal' AND is_ccf=0 AND journalid=? AND catalog_source NOT IN ('historical_ccf','historical_non_ccf')`, id); err != nil {
			return err
		}
	}
	if err := retireJournalIdentities(tx, importData); err != nil {
		return err
	}
	if importData.JournalCatalogComplete {
		if len(importData.Journals) == 0 {
			return fmt.Errorf("empty complete journal catalog")
		}
		if _, err := tx.Exec("CREATE TEMP TABLE IF NOT EXISTS ccf_import_seen (id INTEGER PRIMARY KEY)"); err != nil {
			return err
		}
		if _, err := tx.Exec("DELETE FROM temp.ccf_import_seen"); err != nil {
			return err
		}
	}

	insertColumns := entryImportColumns
	insertPlaceholders := strings.TrimSuffix(strings.Repeat("?,", len(insertColumns)), ",")
	insertSQL := "INSERT INTO entries (" + strings.Join(insertColumns, ",") + ") VALUES (" + insertPlaceholders + ")"
	insertStmt, err := tx.Prepare(insertSQL)
	if err != nil {
		return err
	}
	defer insertStmt.Close()

	var assignments, differences []string
	for i, column := range entryImportColumns[1:] {
		param := fmt.Sprintf("?%d", i+1)
		assignments = append(assignments, column+" = "+param)
		differences = append(differences, column+" IS NOT "+param)
	}
	updateSQL := "UPDATE entries SET " + strings.Join(assignments, ",") +
		", updated_at = CURRENT_TIMESTAMP WHERE id = ? AND (" + strings.Join(differences, " OR ") + ")"
	updateStmt, err := tx.Prepare(updateSQL)
	if err != nil {
		return err
	}
	defer updateStmt.Close()

	var updated int64
	updateEntry := func(args []interface{}, id int) error {
		result, err := updateStmt.Exec(append(args[1:], id)...)
		if err != nil {
			return err
		}
		count, err := result.RowsAffected()
		updated += count
		return err
	}
	seenJournals := make(map[int]bool)
	var importErrors []string
	inserted := 0
	for _, j := range importData.Journals {
		id, lookupErr := findExistingJournalID(tx, j, importData.JournalCatalogComplete)
		if lookupErr != nil {
			return fmt.Errorf("catalog sync aborted: %w", lookupErr)
		}
		if seenJournals[id] {
			return fmt.Errorf("multiple input journals resolve to entry %d (%q)", id, j.CCFFull)
		}
		args := journalImportArgs(j)
		var execErr error
		if id == 0 {
			var result sql.Result
			result, execErr = insertStmt.Exec(args...)
			if execErr == nil {
				insertID, idErr := result.LastInsertId()
				if idErr != nil {
					return idErr
				}
				id = int(insertID)
				inserted++
			}
		} else {
			execErr = updateEntry(args, id)
		}
		if execErr != nil {
			importErrors = append(importErrors, fmt.Sprintf("journal %s: %v", j.CCFAbbr, execErr))
			continue
		}
		if importData.JournalCatalogComplete && (j.IsCCF == nil || *j.IsCCF) {
			if _, err := tx.Exec("INSERT OR IGNORE INTO temp.ccf_import_seen(id) VALUES (?)", id); err != nil {
				return err
			}
		}
		seenJournals[id] = true
	}

	// A matching abbreviation alone cannot establish identity. Reject ambiguous
	// renames before they can redirect favorites or notes to a different event.
	seenConferences := make(map[string]bool)
	for _, c := range importData.Conferences {
		c.Abbr, c.Full = strings.TrimSpace(c.Abbr), strings.TrimSpace(c.Full)
		key := strings.ToLower(c.Abbr)
		if key == "" || c.Full == "" || seenConferences[key] {
			return fmt.Errorf("missing or duplicate conference identity: %q (%q)", c.Abbr, c.Full)
		}
		seenConferences[key] = true
		var id, matches, exact int
		err := tx.QueryRow(`SELECT COALESCE(MIN(id), 0), COUNT(*),
			COUNT(CASE WHEN trim(ccf_abbr) = ?1 COLLATE NOCASE AND trim(ccf_full) = ?2 COLLATE NOCASE THEN 1 END)
			FROM entries WHERE type = 'conference' AND
			(trim(ccf_abbr) = ?1 COLLATE NOCASE OR trim(ccf_full) = ?2 COLLATE NOCASE)`,
			c.Abbr, c.Full).Scan(&id, &matches, &exact)
		if err != nil {
			return err
		}
		if matches > 1 || matches != exact {
			return fmt.Errorf("conflicting conference identity: %q (%q)", c.Abbr, c.Full)
		}
		args := conferenceImportArgs(c)
		var execErr error
		if matches == 0 {
			_, execErr = insertStmt.Exec(args...)
			if execErr == nil {
				inserted++
			}
		} else {
			execErr = updateEntry(args, id)
		}
		if execErr != nil {
			importErrors = append(importErrors, fmt.Sprintf("conference %s: %v", c.Abbr, execErr))
		}
	}

	// Preserve IDs, favorites and notes for titles removed from a complete snapshot.
	if importData.JournalCatalogComplete {
		_, err = tx.Exec(`UPDATE entries SET is_ccf = 0, ccf_relations = NULL,
			catalog_source = 'historical_ccf', inclusion_reason = '未列入当前CCF期刊目录', updated_at = CURRENT_TIMESTAMP
			WHERE type = 'journal' AND is_ccf = 1 AND id NOT IN (SELECT id FROM temp.ccf_import_seen)`)
		if err != nil {
			return err
		}
		if _, err := tx.Exec("DROP TABLE temp.ccf_import_seen"); err != nil {
			return err
		}
	}

	if len(importErrors) > 0 {
		log.Printf("Import had %d errors:", len(importErrors))
		for _, e := range importErrors {
			log.Printf("  %s", e)
		}
		return fmt.Errorf("catalog sync aborted with %d errors", len(importErrors))
	}

	if len(importData.JournalCatalog) > 0 && string(importData.JournalCatalog) != "null" {
		if _, err := tx.Exec("INSERT INTO catalog_metadata(key, value) VALUES ('journal_catalog', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE value IS NOT excluded.value", string(importData.JournalCatalog)); err != nil {
			return err
		}
	}
	if release != nil {
		if err := saveRelease(tx, release, seenJournals); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}

	log.Printf("Catalog sync complete: %d inserted, %d updated", inserted, updated)
	return nil
}
