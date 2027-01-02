import type { StatsResponse } from '@/api/types'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDataDate } from '@/lib/journal'
import { useLocale } from '@/lib/locale-context'
import { formatCatalogEdition } from '@/lib/i18n-data'
import { ExternalLink } from 'lucide-react'
import { useRef } from 'react'

export default function CatalogInfo({ stats, onClose }: { stats: StatsResponse; onClose: () => void }) {
  const { locale, t } = useLocale()
  const previousFocus = useRef<HTMLElement | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const { coverage, journal_catalog: catalog, total_journals: total } = stats
  if (!coverage) return null
  const dates = [formatDataDate(coverage.first_scraped_at), formatDataDate(stats.data_updated_at)]
  const period = [...new Set(dates.filter(Boolean))].join(t('catalogInfo.dateRangeSep'))
  const checkedIF = formatDataDate(coverage.last_if_check)
  const checkedCAS = formatDataDate(coverage.last_cas_check)
  const rows = [
    {
      label: t('catalogInfo.ifLabel'),
      count: coverage.impact_factors,
      detail: [
        t('catalogInfo.ifReviewed', { reviewed: coverage.if_reviewed, previous: coverage.previous_if }),
        t('catalogInfo.ifPending', { pending: coverage.impact_factors - coverage.if_reviewed, missing: total - coverage.impact_factors }),
        checkedIF && t('catalogInfo.lastChecked', { date: checkedIF }),
      ],
    },
    {
      label: t('catalogInfo.casLabel'),
      count: coverage.cas_zones,
      detail: [
        t('catalogInfo.casDetail', { reviewed: coverage.cas_reviewed }),
        checkedCAS && t('catalogInfo.lastChecked', { date: checkedCAS }),
      ],
    },
    {
      label: t('catalogInfo.jcrLabel'),
      count: coverage.jcr_zones,
      detail: [t('catalogInfo.jcrDetail')],
    },
  ]
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent
        className="min-w-0 grid-cols-1 gap-4 p-4 sm:p-6"
        onOpenAutoFocus={event => {
          previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
          event.preventDefault()
          title.current?.focus({ preventScroll: true })
        }}
        onCloseAutoFocus={event => {
          if (!previousFocus.current?.isConnected) return
          event.preventDefault()
          previousFocus.current.focus({ preventScroll: true })
        }}
      >
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1} className="outline-none">{t('catalogInfo.title')}</DialogTitle>
          <DialogDescription>
            {t('catalogInfo.desc', { total, ccf: stats.ccf_journals, nonCcf: stats.non_ccf_journals })}
          </DialogDescription>
        </DialogHeader>
        {catalog && /^https?:\/\//i.test(catalog.officialAnnouncement) && (
          <a
            className="inline-flex min-h-7 w-fit flex-wrap items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
            href={catalog.officialAnnouncement}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('catalogInfo.announcement', {
              edition: formatCatalogEdition(catalog.edition, locale),
              publishedAt: catalog.publishedAt,
            })}
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        )}
        <dl className="divide-y border-y">
          {rows.map(({ label, count, detail }) => (
            <div key={label} className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 py-3">
              <dt className="text-sm font-medium">{label}</dt>
              <dd className="text-sm tabular-nums">
                <strong className="text-primary">{count}</strong> / {t('catalogInfo.countOf', { total })}
              </dd>
              <dd className="col-span-full space-y-0.5 text-xs leading-relaxed text-muted-foreground">
                {detail.map(text => text && <p key={text}>{text}</p>)}
              </dd>
            </div>
          ))}
        </dl>
        <div className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
          <p className="flex flex-wrap gap-x-2 text-sm font-medium text-foreground">
            {t('catalogInfo.scrapedDates')}
            {period && <span className="whitespace-nowrap tabular-nums">{period}</span>}
          </p>
          <p>{t('catalogInfo.freshness', { older: coverage.older_than_90_days, missing: total - coverage.scraped })}</p>
          <p>{t('catalogInfo.footnote', { conferences: stats.total_conferences })}</p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
