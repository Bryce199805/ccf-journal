import { entryRef, isEntryRef, type EntryRef } from '@/lib/entry-ref'
import type { EntryListItem } from '@/api/types'

export interface CatalogHistory {
  presets: { name: string; search: string }[]
  searches: string[]
  viewed: { id: EntryRef; title: string }[]
  paused: boolean
}

export function readHistory(key: string): CatalogHistory {
  const empty: CatalogHistory = { presets: [], searches: [], viewed: [], paused: false }
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}')
    return {
      presets: value.presets?.filter((row: CatalogHistory['presets'][number]) => typeof row?.name === 'string' && typeof row?.search === 'string') || [],
      searches: value.searches?.filter((s: unknown) => typeof s === 'string') || [],
      viewed: value.viewed?.filter((row: CatalogHistory['viewed'][number]) => isEntryRef(row?.id) && typeof row?.title === 'string') || [],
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
