import { Button } from '@/components/ui/button'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLocale } from '@/lib/locale-context'

interface PaginationProps {
  page: number
  totalPages: number
  total: number
  onPageChange: (p: number) => void
  pending?: boolean
}

export function Pagination({ page, totalPages, total, onPageChange, pending }: PaginationProps) {
  const { t } = useLocale()
  if (totalPages <= 1) {
    return <div className="text-center text-xs text-muted-foreground py-3">{t('pagination.total', { total })}</div>
  }

  const pages: (number | '...')[] = [1]
  for (let i = Math.max(2, page - 2); i <= Math.min(totalPages - 1, page + 2); i++) {
    pages.push(i)
  }
  if (totalPages > 1) pages.push(totalPages)

  // Insert ellipsis
  const result: (number | '...')[] = []
  let last = 0
  for (const p of pages) {
    if (p !== '...' && p - last > 1) result.push('...')
    result.push(p)
    last = p as number
  }

  return (
    <div className="flex flex-wrap justify-center items-center gap-2 py-5">
      <Button
        variant="outline"
        size="icon"
        className="h-11 min-w-11 w-auto px-2 sm:h-8 sm:min-w-8"
        disabled={pending || page <= 1}
        aria-label={t('pagination.prev')}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </Button>
      <span className="text-sm tabular-nums sm:hidden">{page} / {totalPages}</span>
      {result.map((p, i) =>
        p === '...' ? (
          <span key={`e${i}`} className="hidden text-xs text-muted-foreground px-1 sm:inline">…</span>
        ) : (
          <Button
            key={p}
            variant={p === page ? 'default' : 'outline'}
            size="icon"
            className="hidden h-8 min-w-8 w-auto px-2 text-xs sm:inline-flex"
            disabled={pending}
            aria-label={t('pagination.pageAria', { page: p })}
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onPageChange(p as number)}
          >
            {p}
          </Button>
        )
      )}
      <Button
        variant="outline"
        size="icon"
        className="h-11 min-w-11 w-auto px-2 sm:h-8 sm:min-w-8"
        disabled={pending || page >= totalPages}
        aria-label={t('pagination.next')}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </Button>
      <form key={page} className="flex w-full items-center justify-center gap-2 text-xs sm:w-auto" onSubmit={event => {
        event.preventDefault()
        if (pending) return
        const value = Number(new FormData(event.currentTarget).get('page'))
        if (Number.isSafeInteger(value) && value >= 1 && value <= totalPages && value !== page) onPageChange(value)
      }}>
        <label htmlFor="page-jump" className="text-muted-foreground">{t('pagination.jumpLabel')}</label>
        <input id="page-jump" name="page" type="number" inputMode="numeric" min={1} max={totalPages} required defaultValue={page} disabled={pending} className="h-11 w-16 rounded-md border bg-background px-2 text-base tabular-nums sm:h-8 sm:text-sm" />
        <Button type="submit" variant="outline" size="sm" disabled={pending} className="h-11 sm:h-8">{t('pagination.jumpAction')}</Button>
      </form>
      <span className="w-full text-center text-xs text-muted-foreground sm:ml-1 sm:w-auto">{t('pagination.total', { total })}</span>
    </div>
  )
}
