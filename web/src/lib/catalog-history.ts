import { entryRef, isEntryRef, type EntryRef } from '@/lib/entry-ref'
import type { EntryListItem } from '@/api/types'

export type ComparisonChoice = { id: EntryRef; name: string; title: string }
export interface SavedComparison {
  name: string
  choices: ComparisonChoice[]
  subject?: string
  casSubject?: string
  onlyDifferences: boolean
}

export function readChoices(value: unknown): ComparisonChoice[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<EntryRef>()
  const choices: ComparisonChoice[] = []
  for (const item of value) {
    if (!isEntryRef(item?.id) || typeof item.name !== 'string' || typeof item.title !== 'string') continue
    const id = typeof item.id === 'number' ? item.id : `issn-${item.id.slice(5).toUpperCase()}` as const
    if (seen.has(id)) continue
    seen.add(id)
    choices.push({ id, name: item.name, title: item.title })
    if (choices.length === 4) break
  }
  return choices
}

function readComparisons(value: unknown): SavedComparison[] {
  if (!Array.isArray(value)) return []
  const items: SavedComparison[] = []
  const names = new Set<string>()
  for (const row of value) {
    if (typeof row?.name !== 'string' || !row.name.trim() || names.has(row.name) || !Array.isArray(row.choices)) continue
    const choices = readChoices(row.choices)
    // Don't present a partial comparison as the one originally saved.
    if (choices.length < 2 || choices.length !== row.choices.length) continue
    names.add(row.name)
    items.push({ name: row.name, choices, subject: typeof row.subject === 'string' ? row.subject : undefined,
      casSubject: typeof row.casSubject === 'string' ? row.casSubject : undefined,
      onlyDifferences: row.onlyDifferences === true })
  }
  return items
}

export interface CatalogHistory {
  presets: { name: string; search: string }[]
  comparisons: SavedComparison[]
  searches: string[]
  viewed: { id: EntryRef; title: string }[]
  paused: boolean
}

export function readHistory(key: string): CatalogHistory {
  const empty: CatalogHistory = { presets: [], comparisons: [], searches: [], viewed: [], paused: false }
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}')
    return {
      presets: Array.isArray(value.presets) ? value.presets.filter((row: CatalogHistory['presets'][number]) => typeof row?.name === 'string' && typeof row?.search === 'string') : [],
      comparisons: readComparisons(value.comparisons),
      searches: Array.isArray(value.searches) ? value.searches.filter((s: unknown) => typeof s === 'string') : [],
      viewed: Array.isArray(value.viewed) ? value.viewed.filter((row: CatalogHistory['viewed'][number]) => isEntryRef(row?.id) && typeof row?.title === 'string') : [],
      paused: value.paused === true,
    }
  } catch { return empty }
}

export function writeHistory(key: string, data: CatalogHistory) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
    return true
  } catch { return false }
}

export function recordSearch(key: string, term: string) {
  const data = readHistory(key)
  if (data.paused || !term) return
  data.searches = [term, ...data.searches.filter(s => s !== term)].slice(0, 10)
  writeHistory(key, data)
}

export function recordJournal(key: string, entry: EntryListItem) {
  const data = readHistory(key)
  if (data.paused || entry.type !== 'journal') return
  const title = [entry.journal_abbr || entry.ccf_abbr, entry.ccf_full || entry.name].filter(Boolean).join(' · ')
  const id = entryRef(entry)
  data.viewed = [{ id, title }, ...data.viewed.filter(row => row.id !== id && row.id !== entry.id)].slice(0, 10)
  writeHistory(key, data)
}
