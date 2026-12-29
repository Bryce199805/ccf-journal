import { entryRef, type EntryRef } from '@/lib/entry-ref'
import { JournalCard } from './JournalCard'
import type { EntryListItem } from '@/api/types'

interface JournalCardGridProps {
  entries: EntryListItem[]
  deviceId: string
  onSelect: (id: EntryRef) => void
}

export function JournalCardGrid({ entries, deviceId, onSelect }: JournalCardGridProps) {
  return (
    <div className="journal-grid grid grid-cols-1 gap-4 lg:grid-cols-2">
      {entries.map(e => (
        <JournalCard key={e.id} entry={e} deviceId={deviceId} onClick={() => onSelect(entryRef(e))} />
      ))}
    </div>
  )
}
