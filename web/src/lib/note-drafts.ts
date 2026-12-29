import { createContext } from 'react'
import type { EntryListItem } from '@/api/types'

export const NoteScope = createContext('')
export interface Draft { base: string; content: string }

export function noteKey(scope: string, entry: EntryListItem) {
  const identity = entry.journalid || entry.issn || entry.eissn || entry.ccf_full || entry.name || entry.id
  return `ccf:draft:${scope}:${entry.type}:${identity}`
}

// In restricted storage environments still keep the draft across route changes.
const temporary = new Map<string, Draft | null>()

export function readDraft(key: string): Draft | null {
  if (temporary.has(key)) return temporary.get(key) ?? null
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (typeof draft?.base === 'string' && typeof draft?.content === 'string') return draft
  } catch { /* Ignore invalid or unavailable session storage. */ }
  return null
}

export function writeDraft(key: string, draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem(key, JSON.stringify(draft))
    else sessionStorage.removeItem(key)
    temporary.delete(key)
    return true
  } catch {
    temporary.set(key, draft)
    return false
  }
}

// A slow save can finish after the editor was reopened in a different layout.
export function clearSavedDraft(key: string, draft: Draft) {
  const current = readDraft(key)
  if (current?.content === draft.content && current.base === draft.base) writeDraft(key, null)
}
