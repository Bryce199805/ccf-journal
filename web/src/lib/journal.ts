import type { CASPartition, Entry, EntryListItem, JIFRanking } from '@/api/types'

export function parseCAS(json: string | null): CASPartition | null {
  if (!json) return null
  try {
    const parsed = JSON.parse(json)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch { return null }
}

export function subcategories(data: CASPartition) {
  if (Array.isArray(data.smallCategories) && data.smallCategories.length) return data.smallCategories
  const names = data.smallCategory?.trim().split(/\s{3,}/).filter(Boolean) ?? []
  // Old snapshots retain only one zone even when they contain several subjects.
  return names.map(category => ({ category, zone: names.length === 1 ? data.smallZone : '' }))
}

export function oaLabel(value: string | null) {
  if (!value) return ''
  if (/\bHybrid\b/i.test(value)) return 'Hybrid（可选 OA）'
  if (/^No\b/i.test(value)) return '非 OA'
  if (/^Yes\b/i.test(value)) return 'OA'
  return ''
}

export function acceptance(value: string | null) {
  const [feedback, source, official] = (value || '').trim().split(/\s*来源\s*(.+?官网)\s*[：:]\s*/, 3)
  const percentage = (s: string) => {
    const n = s?.match(/^[约~≈]?\s*(\d+(?:\.\d+)?)\s*%$/)
    return n && Number(n[1]) <= 100 ? s : ''
  }
  return {
    difficulty: feedback && !feedback.includes('%') ? feedback : '',
    estimated: percentage(feedback),
    official: percentage(official) ? `${official}（${source}）` : '',
  }
}

export function parseRows<T>(json: string | null): T[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json)
    return Array.isArray(parsed) ? parsed.filter(item => item && typeof item === 'object') : []
  } catch { return [] }
}

export function subjectQuartiles(entry: Entry, subject?: string) {
  if (!subject) return ''
  const rows = parseRows<JIFRanking>(entry.jif)
  return [...new Set(rows.filter(row => typeof row.subject === 'string' && row.subject.toUpperCase() === subject.trim().toUpperCase())
    .map(row => row.quartile).filter(zone => /^Q[1-4]$/.test(zone)))].join('、')
}

export function journalLabel(entry: EntryListItem, disambiguate = entry.ambiguous_abbr) {
  const name = entry.journal_abbr || entry.ccf_abbr || entry.ccf_full || entry.name || '未命名期刊'
  const identifier = entry.issn || entry.eissn || entry.ccf_full || entry.name || '#' + entry.id
  return disambiguate && name !== identifier ? name + ' · ' + identifier : name
}

export function journalIndexes(entry: EntryListItem) {
  return entry.index_types?.join(' · ') || entry.sci_type || ''
}
