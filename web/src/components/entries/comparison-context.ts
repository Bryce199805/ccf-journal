import { createContext, useContext } from 'react'

export type CompareChoice = { id: number; name: string; title: string }

export const ComparisonContext = createContext<{
  selected: CompareChoice[]
  toggle: (choice: CompareChoice) => void
} | null>(null)

export function useIsComparing(entryId: number): boolean {
  const context = useContext(ComparisonContext)
  return Boolean(context?.selected.some(item => item.id === entryId))
}
