package model

import (
	"database/sql"
	"encoding/json"
	"strings"
)

// The primary source field stays available separately from the union
// of all indexes reported for a journal and its JIF subjects.
type JournalIndexes []string

func (types *JournalIndexes) Scan(value any) error {
	text, _ := value.(string)
	*types = nil
	for _, name := range []string{"SCIE", "SSCI", "AHCI", "ESCI"} {
		if strings.Contains(text, ","+name+",") {
			*types = append(*types, name)
		}
	}
	return nil
}

// Entry represents a journal or conference entry
type Entry struct {
	ID                int      `json:"id"`
	Type              string   `json:"type"` // journal / conference
	CCFDomain         string   `json:"ccf_domain"`
	CCFLevel          string   `json:"ccf_level"`
	CCFAbbr           string   `json:"ccf_abbr"`
	CCFFull           string   `json:"ccf_full"`
	CCFPublisher      string   `json:"ccf_publisher"`
	CCFUrl            string   `json:"ccf_url"`
	CCFRelations      *string  `json:"ccf_relations"`
	LetPubUrl         *string  `json:"letpub_url"`
	JournalID         *string  `json:"journalid"`
	Name              *string  `json:"name"`
	JournalAbbr       *string  `json:"journal_abbr"`
	ISSN              *string  `json:"issn"`
	EISSN             *string  `json:"eissn"`
	Publisher         *string  `json:"publisher"`
	Country           *string  `json:"country"`
	Language          *string  `json:"language"`
	Periodicity       *string  `json:"periodicity"`
	ResearchArea      *string  `json:"research_area"`
	IsOA              *string  `json:"is_oa"`
	GoldOARatio       *string  `json:"gold_oa_ratio"`
	OfficialUrl       *string  `json:"official_url"`
	SubmissionUrl     *string  `json:"submission_url"`
	SCIType           *string  `json:"sci_type"`
	ImpactFactor      *float64 `json:"impact_factor"`
	RealtimeIF        *float64 `json:"realtime_if"`
	FiveYearIF        *float64 `json:"five_year_if"`
	JCIValue          *float64 `json:"jci_value"`
	HIndex            *int     `json:"h_index"`
	CiteScore         *float64 `json:"cite_score"`
	SJR               *float64 `json:"sjr"`
	SNIP              *float64 `json:"snip"`
	SelfCitationRate  *string  `json:"self_citation_rate"`
	ReviewSpeed       *string  `json:"review_speed"`
	AcceptanceRate    *string  `json:"acceptance_rate"`
	ArticleCount      *int     `json:"article_count"`
	LetPubScore       *float64 `json:"letpub_score"`
	Xinrui            *string  `json:"xinrui"`
	CAS2025           *string  `json:"cas2025"`
	CAS2023           *string  `json:"cas2023"`
	WoSZone           *string  `json:"wos_zone"`
	WoSStatus         *string  `json:"wos_status"`
	WoSReason         *string  `json:"wos_reason"`
	JIF               *string  `json:"jif"`
	JCIJson           *string  `json:"jci_json"`
	CitescoreRankings *string  `json:"citescore_rankings"`
	IsCCF             bool     `json:"is_ccf"`
	CatalogSource     string   `json:"catalog_source"`
	InclusionReason   string   `json:"inclusion_reason"`
	LastScrapedAt     *string  `json:"last_scraped_at"`
	LastScrapeError   *string  `json:"last_scrape_error"`

	JournalAbbrSource    *string  `json:"journal_abbr_source,omitempty"`
	JournalAbbrSourceURL *string  `json:"journal_abbr_source_url,omitempty"`
	JournalAbbrAliases   []string `json:"journal_abbr_aliases,omitempty"`
	CASPartitions        *string  `json:"cas_partitions,omitempty"`
	PreviousISSNs        []string `json:"previous_issns,omitempty"`

	IndexTypes         JournalIndexes `json:"index_types,omitempty"`
	LatestCASYear      *string        `json:"latest_cas_year,omitempty"`
	LatestCAS          *string        `json:"latest_cas,omitempty"`
	PartitionCheckedAt *string        `json:"partition_checked_at,omitempty"`

	ImpactFactorReview *ImpactFactorReview `json:"impact_factor_review,omitempty"`
}

// EntryListItem is a lightweight version for list views
type EntryListItem struct {
	JournalAbbrSource    *string  `json:"journal_abbr_source,omitempty"`
	JournalAbbrSourceURL *string  `json:"-"` // For exports. Detail responses include the link.
	AmbiguousAbbr        bool     `json:"ambiguous_abbr,omitempty"`
	MatchedAbbrAlias     *string  `json:"matched_abbr_alias,omitempty"`
	SubjectQuartile      *string  `json:"subject_quartile,omitempty"`
	CASSubjectZone       *string  `json:"cas_subject_zone,omitempty"`
	SubmissionStatus     string   `json:"submission_status"`
	CCFRelations         *string  `json:"ccf_relations"`
	ID                   int      `json:"id"`
	Type                 string   `json:"type"`
	CCFDomain            string   `json:"ccf_domain"`
	CCFLevel             string   `json:"ccf_level"`
	CCFAbbr              string   `json:"ccf_abbr"`
	CCFFull              string   `json:"ccf_full"`
	CCFPublisher         string   `json:"ccf_publisher"`
	CCFUrl               string   `json:"ccf_url"`
	LetPubUrl            *string  `json:"letpub_url"`
	JournalID            *string  `json:"journalid"`
	Name                 *string  `json:"name"`
	JournalAbbr          *string  `json:"journal_abbr"`
	ISSN                 *string  `json:"issn"`
	EISSN                *string  `json:"eissn"`
	Publisher            *string  `json:"publisher"`
	ImpactFactor         *float64 `json:"impact_factor"`
	CiteScore            *float64 `json:"cite_score"`
	HIndex               *int     `json:"h_index"`
	CAS2025              *string  `json:"cas2025"`
	Xinrui               *string  `json:"xinrui"`
	WoSZone              *string  `json:"wos_zone"`
	WoSStatus            *string  `json:"wos_status"`
	WoSReason            *string  `json:"wos_reason"`
	SCIType              *string  `json:"sci_type"`
	ArticleCount         *int     `json:"article_count"`
	LetPubScore          *float64 `json:"letpub_score"`
	IsCCF                bool     `json:"is_ccf"`
	CatalogSource        string   `json:"catalog_source"`
	InclusionReason      string   `json:"inclusion_reason"`
	LastScrapedAt        *string  `json:"last_scraped_at"`
	IsFavorite           bool     `json:"is_favorite"`
	Tags                 []string `json:"tags"`
	Note                 string   `json:"note"`

	IndexTypes         JournalIndexes `json:"index_types,omitempty"`
	LatestCASYear      *string        `json:"latest_cas_year,omitempty"`
	LatestCAS          *string        `json:"latest_cas,omitempty"`
	PartitionCheckedAt *string        `json:"partition_checked_at,omitempty"`

	ImpactFactorReview *ImpactFactorReview `json:"impact_factor_review,omitempty"`
}

// ScanEntry scans a full entry from a sql row
func ScanEntry(row *sql.Row) (*Entry, error) {
	e := &Entry{}
	var previous, aliases sql.NullString
	err := row.Scan(
		&e.ID, &e.Type, &e.CCFDomain, &e.CCFLevel, &e.CCFAbbr, &e.CCFFull,
		&e.CCFPublisher, &e.CCFUrl, &e.CCFRelations, &e.LetPubUrl, &e.JournalID, &e.Name, &e.JournalAbbr,
		&e.ISSN, &e.EISSN, &e.Publisher, &e.Country, &e.Language,
		&e.Periodicity, &e.ResearchArea, &e.IsOA, &e.GoldOARatio,
		&e.OfficialUrl, &e.SubmissionUrl, &e.SCIType, &e.IndexTypes,
		&e.ImpactFactor, &e.RealtimeIF, &e.FiveYearIF, &e.JCIValue,
		&e.HIndex, &e.CiteScore, &e.SJR, &e.SNIP,
		&e.SelfCitationRate, &e.ReviewSpeed, &e.AcceptanceRate,
		&e.ArticleCount, &e.LetPubScore,
		&e.Xinrui, &e.CAS2025, &e.CAS2023, &e.WoSZone, &e.WoSStatus, &e.WoSReason,
		&e.JIF, &e.JCIJson, &e.CitescoreRankings,
		&e.IsCCF, &e.CatalogSource, &e.InclusionReason, &e.LastScrapedAt, &e.LastScrapeError,
		&e.JournalAbbrSource, &e.JournalAbbrSourceURL, &e.CASPartitions, &e.LatestCASYear, &e.LatestCAS, &e.PartitionCheckedAt,
		&previous, &e.ImpactFactorReview, &aliases,
	)
	if err != nil {
		return nil, err
	}
	if previous.Valid {
		if err := json.Unmarshal([]byte(previous.String), &e.PreviousISSNs); err != nil {
			return nil, err
		}
	}
	if aliases.Valid {
		if err := json.Unmarshal([]byte(aliases.String), &e.JournalAbbrAliases); err != nil {
			return nil, err
		}
	}
	return e, nil
}

// Favorite represents a user's favorite entry
type Favorite struct {
	ID        int    `json:"id"`
	DeviceID  string `json:"device_id"`
	UserID    *int   `json:"user_id"`
	EntryID   int    `json:"entry_id"`
	Tags      string `json:"tags"`
	CreatedAt string `json:"created_at"`
}

// FavoriteRequest is the request body for adding/removing favorites
type FavoriteRequest struct {
	DeviceID string   `json:"device_id" binding:"max=64"`
	EntryID  int      `json:"entry_id" binding:"required,min=1"`
	Tags     []string `json:"tags" binding:"max=20"`
}

// UpdateFavoriteTagsRequest is the request body for updating favorite tags
type UpdateFavoriteTagsRequest struct {
	DeviceID string   `json:"device_id" binding:"max=64"`
	EntryID  int      `json:"entry_id" binding:"required,min=1"`
	Tags     []string `json:"tags" binding:"required,max=20"`
}

// ListQuery represents query parameters for listing entries
type ListQuery struct {
	AbbrSource     string   `form:"abbr_source" binding:"omitempty,oneof=ccf official community generated"`
	Status         string   `form:"status" binding:"omitempty,oneof=any 待投稿 已投稿 审稿中 返修 录用 拒稿"`
	SCIType        string   `form:"sci_type" binding:"omitempty,oneof=SCIE SSCI AHCI ESCI"`
	OA             string   `form:"oa" binding:"omitempty,oneof=Yes No Hybrid"`
	XinruiZone     string   `form:"xinrui_zone" binding:"omitempty,oneof=1区 2区 3区 4区"`
	Subject        string   `form:"subject" binding:"max=200"`
	CASSubject     string   `form:"cas_subject" binding:"max=200"`
	CASSubjectZone string   `form:"cas_subject_zone" binding:"max=11"`
	Publisher      string   `form:"publisher" binding:"max=150"`
	IFReview       string   `form:"if_review" binding:"omitempty,oneof=reviewed unverified missing"`
	MinIF          *float64 `form:"min_if" binding:"omitempty,gte=0,lte=10000"`
	MaxIF          *float64 `form:"max_if" binding:"omitempty,gte=0,lte=10000"`
	MinArticles    *int     `form:"min_articles" binding:"omitempty,gte=0,lte=100000000"`
	MaxArticles    *int     `form:"max_articles" binding:"omitempty,gte=0,lte=100000000"`
	MinSelf        *float64 `form:"min_self" binding:"omitempty,gte=0,lte=100"`
	MaxSelf        *float64 `form:"max_self" binding:"omitempty,gte=0,lte=100"`
	MaxReviewWeeks *float64 `form:"max_weeks" binding:"omitempty,gt=0,lte=10000"`
	Type           string   `form:"type" binding:"omitempty,oneof=journal conference"`
	Domain         string   `form:"domain" binding:"max=300"`
	Level          string   `form:"level" binding:"max=32"`
	CASZone        string   `form:"cas_zone" binding:"max=32"`
	WoSZone        string   `form:"wos_zone" binding:"max=32"`
	Q              string   `form:"q" binding:"max=120"`
	AbbrOnly       bool     `form:"abbr_only"`
	Sort           string   `form:"sort" binding:"omitempty,oneof=impact_factor cite_score name article_count ccf_level h_index letpub_score"`
	Order          string   `form:"order" binding:"omitempty,oneof=asc desc"`
	Page           int      `form:"page" binding:"min=1"`
	PerPage        int      `form:"per_page" binding:"min=1,max=100"`
	DeviceID       string   `form:"device_id" binding:"max=64"`
	Favorites      bool     `form:"favorites"`
	HasNote        bool     `form:"has_note"`
	Top            bool     `form:"top"`
	Tag            string   `form:"tag" binding:"max=40"`
	Catalog        string   `form:"catalog" binding:"omitempty,oneof=ccf non_ccf"`
	UserID         *int     `form:"-"` // injected from JWT, not from query params
}

// RequiresOwner reports whether selecting rows depends on personal records.
func (q *ListQuery) RequiresOwner() bool {
	return q.Favorites || q.HasNote || q.Status != ""
}

// Domains returns the list of domains (comma-separated)
func (q *ListQuery) Domains() []string {
	return splitMulti(q.Domain)
}

// Levels returns the list of levels (comma-separated)
func (q *ListQuery) Levels() []string {
	return splitMulti(q.Level)
}

// CASZones returns the list of CAS zones (comma-separated)
func (q *ListQuery) CASZones() []string {
	return splitMulti(q.CASZone)
}

func (q *ListQuery) CASSubjectZones() []string {
	return splitMulti(q.CASSubjectZone)
}

// WoSZones returns the list of WOS zones (comma-separated)
func (q *ListQuery) WoSZones() []string {
	return splitMulti(q.WoSZone)
}

func splitMulti(s string) []string {
	if s == "" {
		return nil
	}
	parts := strings.Split(s, ",")
	result := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" {
			result = append(result, p)
		}
	}
	if len(result) == 0 {
		return nil
	}
	return result
}

// JournalCoverage keeps independent evidence dates separate from the
// collection window for the underlying journal snapshots.
type JournalCoverage struct {
	Scraped         int     `json:"scraped"`
	FirstScrapedAt  *string `json:"first_scraped_at"`
	OlderThan90Days int     `json:"older_than_90_days"`
	ImpactFactors   int     `json:"impact_factors"`
	IFReviewed      int     `json:"if_reviewed"`
	PreviousIF      int     `json:"previous_if"`
	LastIFCheck     *string `json:"last_if_check"`
	CASZones        int     `json:"cas_zones"`
	CASReviewed     int     `json:"cas_reviewed"`
	LastCASCheck    *string `json:"last_cas_check"`
	JCRZones        int     `json:"jcr_zones"`
}

// Stats represents database statistics
type Stats struct {
	Coverage         JournalCoverage `json:"coverage"`
	CatalogStale     bool            `json:"catalog_stale,omitempty"`
	Subjects         []string        `json:"subjects"`
	CASSubjects      []string        `json:"cas_subjects"`
	JournalCatalog   json.RawMessage `json:"journal_catalog,omitempty"`
	TotalJournals    int             `json:"total_journals"`
	TotalConferences int             `json:"total_conferences"`
	ByDomain         map[string]int  `json:"by_domain"`
	ByLevel          map[string]int  `json:"by_level"`
	ByCASZone        map[string]int  `json:"by_cas_zone"`
	CCFJournals      int             `json:"ccf_journals"`
	NonCCFJournals   int             `json:"non_ccf_journals"`
	DataUpdatedAt    *string         `json:"data_updated_at"`
}

// PaginatedResponse wraps list results with pagination
type PaginatedResponse struct {
	Data       []EntryListItem `json:"data"`
	Total      int64           `json:"total"`
	Page       int             `json:"page"`
	PerPage    int             `json:"per_page"`
	TotalPages int             `json:"total_pages"`
}
