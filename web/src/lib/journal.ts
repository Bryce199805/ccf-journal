import type { CASPartition, Entry, EntryListItem, JIFRanking } from '@/api/types'
import type { Locale } from './i18n'
import { formatDifficulty, formatFormerName, formatZoneNumber } from './i18n-data'

const dataDate = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Shanghai',
})

export function formatDataDate(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? dataDate.format(date) : ''
}

export function validSourceURL(value: string | null | undefined): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}

export function impactReview(entry: EntryListItem) {
  const review = entry.impact_factor_review
  if (!review || entry.impact_factor == null || entry.impact_factor <= 0 ||
    !Number.isInteger(review.edition) || review.edition < 2000 ||
    review.edition > new Date(review.checkedAt).getUTCFullYear() || !formatDataDate(review.checkedAt)) return null
  if (!validSourceURL(review.sourceUrl)) return null
  const previous = review.previous
  return { ...review, previous: previous != null && Number.isFinite(previous) && previous > 0 ? previous : null }
}

export function impactEditionLabel(entry: EntryListItem, locale: Locale = 'zh') {
  if (entry.impact_factor == null) return ''
  const review = impactReview(entry)
  if (review) return String(review.edition)
  return locale === 'en' ? 'Pending' : '待核对'
}

export function parseCAS(json: string | null): CASPartition | null {
  if (!json) return null
  try {
    const parsed = JSON.parse(json)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch { return null }
}

export function latestCAS(entry: EntryListItem) {
  return parseCAS(entry.latest_cas || null) || parseCAS(entry.cas2025)
}

export function casYear(entry: EntryListItem) {
  return entry.latest_cas_year || (parseCAS(entry.cas2025) ? '2025' : '')
}

export function historicalCAS(entry: Entry) {
  const annual = new Map<string, CASPartition>()
  for (const [year, raw] of [['2023', entry.cas2023], ['2025', entry.cas2025]] as const) {
    const value = parseCAS(raw)
    if (value) annual.set(year, value)
  }
  try {
    const source = JSON.parse(entry.cas_partitions || '{}')
    for (const [year, value] of Object.entries(source)) {
      if (/^20\d{2}$/.test(year) && value && typeof value === 'object' && !Array.isArray(value)) {
        annual.set(year, value as CASPartition)
      }
    }
  } catch { /* The fixed-year fields still work on older installations. */ }
  annual.delete(casYear(entry))
  return [...annual].sort(([a], [b]) => b.localeCompare(a))
}

export function subcategories(data: CASPartition) {
  if (Array.isArray(data.smallCategories) && data.smallCategories.length) return data.smallCategories
  const names = data.smallCategory?.trim().split(/\s{3,}/).filter(Boolean) ?? []
  // Old snapshots retain only one zone even when they contain several subjects.
  return names.map(category => ({ category, zone: names.length === 1 ? data.smallZone : '' }))
}

export function oaLabel(value: string | null, locale: Locale = 'zh') {
  if (!value) return ''
  if (/\bHybrid\b/i.test(value)) return locale === 'en' ? 'Hybrid (Optional OA)' : 'Hybrid（可选 OA）'
  if (/^No\b/i.test(value)) return locale === 'en' ? 'Non-OA' : '非 OA'
  if (/^Yes\b/i.test(value)) return 'OA'
  return ''
}

export function acceptance(value: string | null, locale: Locale = 'zh') {
  const [feedback, source, official] = (value || '').trim().split(/\s*来源\s*(.+?官网)\s*[：:]\s*/, 3)
  const percentage = (s: string) => {
    const n = s?.match(/^[约~≈]?\s*(\d+(?:\.\d+)?)\s*%$/)
    return n && Number(n[1]) <= 100 ? s : ''
  }
  const formatPct = (raw: string) => {
    if (!raw) return ''
    return locale === 'en' ? raw.replace(/^约\s*/, '~') : raw
  }
  const formatSource = (raw: string) => {
    if (!raw) return ''
    return locale === 'en' ? raw.replace(/官网$/, ' Official') : raw
  }
  const officialPct = percentage(official)
  return {
    difficulty: feedback && !feedback.includes('%') ? formatDifficulty(feedback, locale) : '',
    estimated: formatPct(percentage(feedback)),
    official: officialPct
      ? (locale === 'en' ? `${formatPct(officialPct)} (${formatSource(source)})` : `${officialPct}（${source}）`)
      : '',
  }
}

export function parseRows<T>(json: string | null): T[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json)
    return Array.isArray(parsed) ? parsed.filter(item => item && typeof item === 'object') : []
  } catch { return [] }
}

export function casSubjectZones(entry: EntryListItem, subject?: string, locale: Locale = 'zh') {
  if (!subject) return ''
  const pairs = latestCAS(entry)?.smallCategories
  if (!Array.isArray(pairs)) return ''
  const name = subject.trim().toUpperCase()
  const sep = locale === 'en' ? ', ' : '、'
  return [...new Set(pairs.filter(row => typeof row?.category === 'string' &&
    row.category.trim().toUpperCase() === name && /^[1-4]区$/.test(row.zone)).map(row => formatZoneNumber(row.zone, locale)))].join(sep)
}

export function subjectQuartiles(entry: Entry, subject?: string, locale: Locale = 'zh') {
  if (!subject) return ''
  const rows = parseRows<JIFRanking>(entry.jif)
  const sep = locale === 'en' ? ', ' : '、'
  return [...new Set(rows.filter(row => typeof row.subject === 'string' && row.subject.toUpperCase() === subject.trim().toUpperCase())
    .map(row => row.quartile).filter(zone => /^Q[1-4]$/.test(zone)))].join(sep)
}

export function journalLabel(entry: EntryListItem, disambiguate = entry.ambiguous_abbr, locale: Locale = 'zh') {
  const rawName = entry.journal_abbr || entry.ccf_abbr || entry.ccf_full || entry.name || ''
  const name = rawName ? formatFormerName(rawName, locale) : (locale === 'en' ? 'Unnamed Journal' : '未命名期刊')
  const rawId = entry.issn || entry.eissn || entry.ccf_full || entry.name || '#' + entry.id
  const identifier = formatFormerName(rawId, locale)
  return disambiguate && name !== identifier ? name + ' · ' + identifier : name
}

export function journalIndexes(entry: EntryListItem) {
  return entry.index_types?.join(' · ') || entry.sci_type || ''
}
