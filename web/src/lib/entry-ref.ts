import type { EntryListItem } from '@/api/types'

export type EntryRef = number | `issn-${string}`

export function isEntryRef(value: unknown): value is EntryRef {
  return typeof value === 'number'
    ? Number.isSafeInteger(value) && value > 0
    : typeof value === 'string' && /^issn-\d{4}-\d{3}[\dXx]$/.test(value)
}

export function entryRef(entry: EntryListItem): EntryRef {
  if (entry.type === 'journal') {
    for (const serial of [entry.issn, entry.eissn]) {
      const ref = 'issn-' + serial?.toUpperCase()
      if (isEntryRef(ref)) return ref
    }
  }
  return entry.id
}
