import { createContext, useContext } from 'react'
import { entryRef } from '@/lib/entry-ref'
import type { ComparisonChoice } from '@/lib/catalog-history'
import type { EntryListItem } from '@/api/types'

export type CompareChoice = ComparisonChoice

export const ComparisonContext = createContext<{
  selected: CompareChoice[]
  toggle: (choice: CompareChoice) => void
} | null>(null)

export function useIsComparing(entry: EntryListItem | number): boolean {
  const context = useContext(ComparisonContext)
  if (!context) return false
  if (typeof entry === 'number') {
    return context.selected.some(item => item.id === entry)
  }
  const ref = entryRef(entry)
  return context.selected.some(item => item.id === ref || item.id === entry.id)
}
