export interface CASPartition {
  year?: string
  bigZone: string
  bigCategory: string
  smallCategories?: { category: string; zone: string }[]
  smallZone: string
  smallCategory: string
  isTop: boolean
  isReview?: boolean
}

export interface JIFRanking {
  subject: string
  quartile: string
  rank: string
  subset?: string
}

export interface CiteScoreRanking {
  subject: string
  rank: string
  percentile: string
  zone?: string
  category?: string
}

export interface EntryListItem {
  id: number
  type: 'journal' | 'conference'
  ccf_domain: string
  ccf_level: string
  ccf_abbr: string
  ccf_full: string
  ccf_publisher: string
  ccf_url: string
  ccf_relations?: string | null
  letpub_url: string | null
  journalid: string | null
  name: string | null
  journal_abbr: string | null
  journal_abbr_source?: 'ccf' | 'official' | 'community' | 'generated'
  ambiguous_abbr?: boolean
  matched_abbr_alias?: string
  issn: string | null
  eissn: string | null
  publisher: string | null
  impact_factor: number | null
  impact_factor_review?: {
    edition: number
    checkedAt: string
    sourceUrl: string
    previous?: number
  }
  cite_score: number | null
  h_index: number | null
  cas2025: string | null
  latest_cas_year?: string
  latest_cas?: string
  partition_checked_at?: string
  xinrui: string | null
  subject_quartile?: string
  cas_subject_zone?: string
  wos_zone: string | null
  wos_status: 'available' | 'not_indexed' | 'partition_unavailable' | 'source_missing' | 'auth_required' | 'detail_not_found' | null
  wos_reason: string | null
  sci_type: string | null
  index_types?: string[]
  article_count: number | null
  letpub_score: number | null
  is_ccf: boolean
  catalog_source: string
  inclusion_reason: string
  last_scraped_at: string | null
  is_favorite: boolean
  submission_status: string
  tags: string[]
  note: string
}

export interface Entry extends EntryListItem {
  previous_issns?: string[]
  journal_abbr_source_url?: string
  journal_abbr_aliases?: string[]
  cas_partitions?: string
  country: string | null
  language: string | null
  periodicity: string | null
  research_area: string | null
  is_oa: string | null
  gold_oa_ratio: string | null
  official_url: string | null
  submission_url: string | null
  realtime_if: number | null
  five_year_if: number | null
  jci_value: number | null
  sjr: number | null
  snip: number | null
  self_citation_rate: string | null
  review_speed: string | null
  acceptance_rate: string | null
  cas2023: string | null
  jif: string | null
  jci_json: string | null
  citescore_rankings: string | null
}

export interface PaginatedResponse {
  data: EntryListItem[]
  total: number
  page: number
  per_page: number
  total_pages: number
}

export interface StatsResponse {
  coverage?: {
    scraped: number
    first_scraped_at: string | null
    older_than_90_days: number
    impact_factors: number
    if_reviewed: number
    previous_if: number
    last_if_check: string | null
    cas_zones: number
    cas_reviewed: number
    last_cas_check: string | null
    jcr_zones: number
  }
  catalog_stale?: boolean
  subjects?: string[]
  cas_subjects?: string[]
  journal_catalog?: { edition: string; publishedAt: string; officialAnnouncement: string }
  total_journals: number
  total_conferences: number
  by_domain: Record<string, number>
  by_level: Record<string, number>
  by_cas_zone: Record<string, number>
  ccf_journals: number
  non_ccf_journals: number
  data_updated_at: string | null
}

export interface EntryDetailResponse {
  entry: Entry
  is_favorite: boolean
}

export interface FavoriteRequest {
  device_id: string
  entry_id: number
  tags?: string[]
}

export interface FavoritesResponse {
  entry_ids: number[]
}

export type Advanced = Partial<Record<'sci_type' | 'oa' | 'xinrui_zone' | 'if_review' | 'publisher' | 'subject' |
  'cas_subject' | 'cas_subject_zone' | 'abbr_source' |
  'min_if' | 'max_if' | 'min_articles' | 'max_articles' | 'min_self' | 'max_self' | 'max_weeks', string>>

export interface FilterState {
  advanced: Advanced
  type: 'journal' | 'conference'
  catalog: 'all' | 'ccf' | 'non_ccf'
  domains: string[]
  levels: string[]
  casZones: string[]
  wosZones: string[]
  query: string
  abbrOnly: boolean
  sort: string
  order: 'asc' | 'desc'
  page: number
  perPage: number
  status: string
  favOnly: boolean
  hasNote: boolean
  topOnly: boolean
  tag: string
  layout: 'card' | 'table'
}

export interface User {
  id: number
  username: string
  created_at: string
}

export interface AuthResponse {
  token: string
  user: User
}

export interface RegisterRequest {
  username: string
  password: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface Note {
  entry_id: number
  ccf_abbr: string
  ccf_full: string
  ccf_level: string
  content: string
  updated_at: string
}

export interface NoteRequest {
  base?: string
  device_id: string
  entry_id: number
  content: string
}

export interface NotesResponse {
  notes: Note[]
}

export interface Tag {
  id?: number
  name: string
  color: string
}

export interface TagsResponse {
  tags: Tag[]
}

export interface CreateTagRequest {
  name: string
  color: string
}
