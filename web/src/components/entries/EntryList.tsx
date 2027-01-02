import { type EntryRef } from '@/lib/entry-ref'
import { JournalCardGrid } from './JournalCardGrid'
import { JournalTable } from './JournalTable'
import { ConferenceList } from './ConferenceList'
import { Pagination } from '@/components/shared/Pagination'
import { EmptyState } from '@/components/shared/EmptyState'
import { RequestError } from '@/components/shared/RequestError'
import { EntryListSkeleton } from '@/components/shared/Skeletons'
import { useMutation } from '@tanstack/react-query'
import { downloadResults } from '@/api/entries'
import { useLocale } from '@/lib/locale-context'
import { Download, Loader2 } from 'lucide-react'
import type { EntryListItem, FilterState } from '@/api/types'

interface EntryListProps {
  entries: EntryListItem[]
  total: number
  page: number
  totalPages: number
  filter: FilterState
  deviceId: string
  isLoading: boolean
  isFetching: boolean
  isError: boolean
  onRetry: () => void
  onBroadenSearch: () => void
  onReset: () => void
  onBrowse: () => void
  onSelect: (id: EntryRef) => void
  onSort?: (sort: string, order: 'asc' | 'desc') => void
  onPageChange: (p: number) => void
}

export function EntryList({
  entries, total, page, totalPages, filter, deviceId, isLoading, isFetching, isError, onRetry, onBroadenSearch, onReset, onBrowse, onSelect, onSort, onPageChange
}: EntryListProps) {
  const { locale, t } = useLocale()
  const download = useMutation({ mutationFn: () => downloadResults(filter, deviceId, locale) })

  if (isLoading) {
    return (
      <EntryListSkeleton
        layout={filter.layout}
        type={filter.type}
        label={t('list.loading')}
      />
    )
  }

  const filtered = Boolean(filter.query || filter.catalog !== 'all' || filter.domains.length || filter.levels.length || filter.casZones.length || filter.wosZones.length || filter.topOnly || filter.status || filter.hasNote || filter.tag || Object.keys(filter.advanced).length)
  if (entries.length === 0) {
    if (isError) return <RequestError onRetry={onRetry} pending={isFetching} />
    if (isFetching || total > 0) return <div role="status" className="py-12 text-center text-sm text-muted-foreground">{t('list.updating')}</div>
    return (
      <EmptyState
        favorites={filter.favOnly}
        filtered={filtered}
        onReset={onReset}
        onBrowse={onBrowse}
        onBroadenSearch={filter.abbrOnly ? onBroadenSearch : undefined}
      />
    )
  }

  const isJournal = filter.type === 'journal'

  return (
    <>
      {isError && <RequestError message={t('list.updateFailed')} onRetry={onRetry} pending={isFetching} />}
      <div role="status" aria-live="polite" className="sr-only">
        {isFetching
          ? <span className="inline-flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" />{t('list.updating')}</span>
          : t(filter.favOnly ? 'list.foundFav' : 'list.found', { total })}
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {isJournal ? t('list.journalsHeading') : t('list.conferencesHeading')}
          <span className="rounded-full border border-primary/15 bg-primary/10 px-2.5 py-0.5 text-xs font-medium tabular-nums text-primary">{total}</span>
          {isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <span className="text-xs tabular-nums text-muted-foreground">{t('list.pageOf', { page, totalPages })}</span>
          <button
            type="button"
            disabled={isFetching || isError || download.isPending}
            className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50 sm:min-h-9"
            title={t('list.exportResultsTitle', { total })}
            onClick={() => download.mutate()}
          >
            <Download className="size-3.5" aria-hidden="true" />
            {download.isPending ? t('filter.exporting') : t('list.exportResults')}
          </button>
        </div>
      </div>
      {download.isError && <p role="alert" className="mb-2 text-right text-xs text-destructive">{t('filter.exportFailed')}</p>}
      {isJournal ? (
        filter.layout === 'card' ? (
          <JournalCardGrid entries={entries} deviceId={deviceId} onSelect={onSelect} />
        ) : (
          <JournalTable entries={entries} deviceId={deviceId} onSelect={onSelect} sort={filter.sort} order={filter.order} onSort={onSort} />
        )
      ) : (
        <ConferenceList entries={entries} deviceId={deviceId} />
      )}
      <Pagination page={page} totalPages={totalPages} total={total} onPageChange={onPageChange} pending={isFetching} />
    </>
  )
}
