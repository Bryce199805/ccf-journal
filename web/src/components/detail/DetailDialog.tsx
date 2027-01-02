import { entryRef, type EntryRef } from '@/lib/entry-ref'
import { ApiError } from '@/api/client'
import { recordJournal } from '@/lib/catalog-history'
import { useEffect, useRef, type ReactNode } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { RequestError } from '@/components/shared/RequestError'
import { DetailSkeleton } from '@/components/shared/Skeletons'
import { LevelBadge, ZoneBadge, TopBadge } from '@/components/shared/ZoneBadge'
import { AbbreviationNotes, CCFGrade, CCFRelations } from '@/components/shared/CCFRelations'
import { CompareButton } from '@/components/entries/Comparison'
import { FavoriteStar } from '@/components/entries/FavoriteStar'
import { catalogLabel, isHistorical } from '@/lib/ccf'
import { getAbbreviationSourceLabel } from '@/lib/advanced'
import { ShareLink } from './ShareLink'
import { ActionButtons } from './ActionButtons'
import { BookOpen, CalendarDays, ChevronDown, ExternalLink, Info, X } from 'lucide-react'
import { useEntryDetail } from '@/hooks/use-entries'
import { fmt } from '@/lib/utils'
import { wosExplanation, wosStatusLabel } from '@/lib/wos'
import { useLocale } from '@/lib/locale-context'
import {
  formatCASCategory, formatCiteScoreCategory, formatCountry, formatDomain,
  formatFormerName, formatPublisher, formatResearchArea, formatReviewSpeed,
} from '@/lib/i18n-data'
import type { Entry, CASPartition, JIFRanking, CiteScoreRanking } from '@/api/types'
import {
  acceptance, casYear, formatDataDate, historicalCAS, impactReview,
  journalIndexes, latestCAS, oaLabel, parseCAS, parseRows, subcategories, validSourceURL,
} from '@/lib/journal'

interface DetailDialogProps {
  historyKey: string
  entryId: EntryRef | null
  deviceId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DetailDialog({ historyKey, entryId, deviceId, open, onOpenChange }: DetailDialogProps) {
  const { t } = useLocale()
  const previousFocus = useRef<HTMLElement | null>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const { data, isLoading, isError, error, isFetching, refetch } = useEntryDetail(entryId, deviceId)
  const entry = data?.entry
  const isFavorite = data?.is_favorite ?? entry?.is_favorite ?? false
  const missing = error instanceof ApiError && error.status === 404
  useEffect(() => {
    if (entry && !isError) recordJournal(historyKey, entry)
  }, [entry, historyKey, isError])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="detail-shell flex w-full max-w-none h-dvh max-h-dvh sm:h-auto flex-col gap-0 overflow-hidden rounded-none sm:rounded-2xl p-0 sm:w-[calc(100%-2rem)] sm:max-w-[82rem] sm:max-h-[94dvh]"
        onOpenAutoFocus={event => {
          previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
          event.preventDefault()
          scrollArea.current?.focus({ preventScroll: true })
        }}
        onCloseAutoFocus={event => {
          if (previousFocus.current?.isConnected) { event.preventDefault(); previousFocus.current.focus({ preventScroll: true }) }
        }}
        showCloseButton={false}
        aria-describedby={undefined}
      >
        <div className="flex shrink-0 items-center justify-between gap-1.5 border-b px-3 py-1 sm:gap-2 sm:px-6">
          <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground">
            <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{entry?.type === 'conference' ? t('detail.conferenceTitle') : t('detail.journalTitle')}</span>
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            {entry && !isError && entry.type === 'journal' && <ShareLink key={entry.id} entryId={entryRef(entry)} />}
            {entry && !isError && entry.type === 'journal' && <CompareButton entry={entry} compact />}
            {entry && !isError && <FavoriteStar entry={{ ...entry, is_favorite: isFavorite }} deviceId={deviceId} className="m-0 size-11 sm:size-9 p-0 [&_svg]:size-4" />}
            <DialogClose asChild>
              <Button variant="ghost" size="icon" className="size-11 sm:size-9 rounded-full" aria-label={t('detail.closeAria')}>
                <X className="h-4 w-4" />
              </Button>
            </DialogClose>
          </div>
        </div>
        <div ref={scrollArea} data-detail-scroll tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain outline-none">
          {isError ? (
            <div className="p-5">
              <DialogTitle className="mb-3">{missing ? t('detail.notFoundTitle') : t('detail.loadErrorTitle')}</DialogTitle>
              <RequestError message={missing ? t('detail.notFoundMsg') : t('detail.loadErrorMsg')} onRetry={() => void refetch()} pending={isFetching} />
            </div>
          ) : isLoading || !entry ? (
            <div className="min-w-0">
              <DialogTitle className="sr-only">{t('detail.loading')}</DialogTitle>
              <DetailSkeleton label={t('detail.loading')} />
            </div>
          ) : (
            <div key={entry.id} className="min-w-0 [overflow-wrap:anywhere]">
              <EntryIdentity entry={entry} aside={entry.type === 'journal' ? <JournalMetrics entry={entry} /> : null} />
              {entry.type === 'conference' ? <ConferenceDetail entry={entry} /> : <JournalDetail entry={entry} />}
            </div>
          )}
        </div>
        {entry && !isError && (
          <ActionButtons
            letpubUrl={entry.letpub_url}
            officialUrl={entry.official_url}
            submissionUrl={entry.submission_url}
            ccfUrl={entry.ccf_url}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function AbbreviationSource({ entry }: { entry: Entry }) {
  const { locale, t } = useLocale()
  const source = entry.journal_abbr_source
  if (!source) return null
  const label = getAbbreviationSourceLabel(source, locale)
  if (!label) return null
  const url = entry.journal_abbr_source_url
  const text = t('detail.abbrSource', { source: label })
  const link = validSourceURL(url) && (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-8 items-center gap-1 text-xs text-primary underline-offset-4 hover:underline"
    >
      {source === 'generated' ? t('detail.titleRef') : text}
      <ExternalLink aria-hidden="true" className="size-3" />
    </a>
  )
  if (link && source !== 'generated') return link
  return (
    <>
      <span className="text-xs text-muted-foreground">{text}</span>
      {link}
    </>
  )
}

function EntryIdentity({ entry, aside }: { entry: Entry; aside?: ReactNode }) {
  const { locale, t } = useLocale()
  const sep = locale === 'en' ? ', ' : '、'
  const rawTitle = entry.ccf_full || entry.name || entry.ccf_abbr || ''
  const title = rawTitle ? formatFormerName(rawTitle, locale) : t('common.unnamedEntry')
  const abbreviation = formatFormerName(entry.journal_abbr || entry.ccf_abbr || '', locale)
  const publisher = formatPublisher(entry.ccf_publisher || entry.publisher || '', locale)
  const indexes = journalIndexes(entry)
  return (
    <header className="detail-identity grid gap-4 px-4 pb-3 pt-3 sm:px-7 sm:pb-3 sm:pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-center lg:gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,41rem)]">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {entry.type === 'conference' ? (
            <LevelBadge level={entry.ccf_level} label={`CCF ${entry.ccf_level}`} />
          ) : entry.is_ccf ? (
            <CCFGrade entry={entry} />
          ) : (
            <Badge variant="outline" className="rounded-md text-xs">{catalogLabel(entry, locale)}</Badge>
          )}
          {entry.type === 'journal' && latestCAS(entry)?.isTop && <TopBadge />}
          {indexes && <Badge variant="secondary" className="rounded-md text-xs">{indexes}</Badge>}
          {abbreviation && abbreviation !== title && (
            <span className="min-w-0 text-sm font-semibold text-muted-foreground [overflow-wrap:anywhere]">{abbreviation}</span>
          )}
          <AbbreviationNotes entry={entry} />
          {entry.journal_abbr && <AbbreviationSource entry={entry} />}
        </div>
        <DialogTitle className="max-w-4xl text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{title}</DialogTitle>
        {entry.type === 'journal' && !!entry.journal_abbr_aliases?.length && (
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            {t('detail.searchAliases', { aliases: entry.journal_abbr_aliases.join(sep) })}
          </p>
        )}
        {publisher && entry.type === 'conference' && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{publisher}</p>}
        {isHistorical(entry) && entry.inclusion_reason && (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{entry.inclusion_reason}</p>
        )}
        {entry.is_ccf && <div className="mt-2"><CCFRelations entry={entry} /></div>}
        {entry.is_ccf && entry.type === 'journal' && !entry.journalid && (
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t('detail.metricsPending')}</p>
        )}
      </div>
      {aside}
    </header>
  )
}

function ConferenceDetail({ entry }: { entry: Entry }) {
  const { locale, t } = useLocale()
  return (
    <section className="border-t px-4 py-5 sm:px-7">
      <SectionHeading>{t('detail.confInfoHeading')}</SectionHeading>
      <dl className="detail-info mt-3">
        <InfoField label={t('table.domain')} value={formatDomain(entry.ccf_domain, locale)} />
        <InfoField label={t('table.publisher')} value={formatPublisher(entry.ccf_publisher, locale)} />
      </dl>
    </section>
  )
}

function JournalDetail({ entry }: { entry: Entry }) {
  const { locale, t } = useLocale()
  const cas = latestCAS(entry)
  const history = historicalCAS(entry)
  const checked = formatDataDate(entry.partition_checked_at || null)
  const xinrui = parseCAS(entry.xinrui)
  const jif = parseRows<JIFRanking>(entry.jif)
  const jci = parseRows<JIFRanking>(entry.jci_json)
  const citeScore = parseRows<CiteScoreRanking>(entry.citescore_rankings)
  const rates = acceptance(entry.acceptance_rate, locale)
  const reason = wosExplanation(entry, locale)
  const sep = locale === 'en' ? ', ' : '、'
  const gaps = [
    entry.impact_factor == null && t('detail.missingIF'),
    !cas?.bigZone && t('detail.missingCAS'),
    !xinrui?.bigZone && t('detail.missingXinrui'),
    !entry.wos_zone && t('detail.missingJCR'),
    !entry.submission_url && t('detail.missingSubmit'),
  ].filter(Boolean) as string[]
  const hasBasics = [entry.issn, entry.eissn, entry.publisher, entry.ccf_publisher, entry.country, entry.language, entry.periodicity, entry.is_oa, entry.gold_oa_ratio, entry.self_citation_rate].some(Boolean)
  const hasRankings = citeScore.length > 0 || jif.length > 0 || jci.length > 0
  const researchArea = formatResearchArea(entry.research_area, locale)

  return (
    <div className="detail-body min-w-0 space-y-3 border-t px-4 py-3 sm:px-7 sm:py-3.5">
      {gaps.length > 0 && <p className="text-xs leading-relaxed text-muted-foreground">{t('detail.missingPrefix', { items: gaps.join(sep) })}</p>}
      <details className="detail-disclosure" aria-label={t('detail.journalInfoAria')}>
        <summary>
          <span className="flex items-center gap-2">
            <Info aria-hidden="true" className="!h-4 !w-4 text-primary" />
            <span>{t('detail.journalInfo')}</span>
            <span className="text-xs font-normal text-muted-foreground">{t('detail.journalInfoSummary')}</span>
          </span>
          <ChevronDown aria-hidden="true" />
        </summary>
        <div className="border-t px-3.5 pb-3 pt-1">
          <dl className="detail-info grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <InfoField label="ISSN" value={entry.issn} />
            <InfoField label="eISSN" value={entry.eissn} />
            {entry.previous_issns?.length ? <InfoField label={t('detail.formerISSN')} value={entry.previous_issns.join(sep)} /> : null}
            <InfoField label={t('advanced.publisher')} value={formatPublisher(entry.publisher || entry.ccf_publisher, locale)} />
            <InfoField label={t('detail.country')} value={locale === 'en' ? formatCountry(entry.country) : entry.country} />
            <InfoField label={t('detail.language')} value={entry.language} />
            <InfoField label={t('detail.periodicity')} value={entry.periodicity} />
            <InfoField label={t('detail.oa')} value={oaLabel(entry.is_oa, locale)} />
            <InfoField label={t('detail.goldOA')} value={entry.gold_oa_ratio} />
            <InfoField label={t('detail.selfCite')} value={entry.self_citation_rate} />
            <InfoField label={t('detail.reviewSpeed')} value={formatReviewSpeed(entry.review_speed, locale)} />
            <InfoField label={t('detail.difficulty')} value={rates.difficulty} />
            <InfoField label={t('detail.estimatedRate')} value={rates.estimated} />
            <InfoField label={t('detail.officialRate')} value={rates.official} />
          </dl>
          {researchArea && (
            <div className="mt-2 border-t border-border/60 pt-3">
              <h4 className="text-xs text-muted-foreground">{t('detail.researchArea')}</h4>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{researchArea}</p>
            </div>
          )}
          {!hasBasics && !entry.review_speed && !entry.acceptance_rate && !entry.research_area && (
            <p className="mt-2 text-sm text-muted-foreground">{t('detail.basicsPending')}</p>
          )}
        </div>
      </details>
      <section aria-label={t('detail.partitions')} className="min-w-0 space-y-2">
        <SectionHeading>{t('detail.partitions')}</SectionHeading>
        {checked && <p className="text-xs text-muted-foreground">{t('detail.casCheckedAt', { date: checked })}</p>}
        <div className={`grid gap-3 ${history.length ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          <Partition label={t('table.cas')} year={casYear(entry)} data={cas} variant="cas" />
          <Partition label={t('table.xinrui')} year={xinrui?.year || ''} data={xinrui} variant="xinrui" />
          {history.map(([year, data]) => <Partition key={year} label={t('table.cas')} year={year} data={data} variant="cas" historical />)}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border bg-card px-3.5 py-2 text-sm">
          <span className="font-semibold">{t('detail.jcrSection')}</span>
          {entry.wos_zone ? (
            <ZoneBadge zone={entry.wos_zone} label={`Q${entry.wos_zone.replace(/^[Qq]/, '').replace('区', '')}`} variant="jcr" />
          ) : (
            <span className="text-xs text-muted-foreground">{wosStatusLabel(entry.wos_status, locale) || t('detail.noData')}</span>
          )}
          {reason && <p className="min-w-0 basis-full text-xs leading-relaxed text-muted-foreground sm:basis-0 sm:flex-1">{reason}</p>}
        </div>
      </section>
      <section aria-label={t('detail.rankings')} className="min-w-0 space-y-2">
        <SectionHeading>{t('detail.rankings')}</SectionHeading>
        {hasRankings ? (
          <div className="min-w-0 space-y-3">
            {citeScore.length > 0 && (
              <RankingTable
                wide
                title="CiteScore"
                tone="emerald"
                headers={[t('detail.quartileCol'), t('detail.rankCol'), t('detail.percentileCol')]}
                percentileColIndex={2}
                rows={citeScore.map(r => ({
                  subject: r.category ? formatCiteScoreCategory(r.category, locale) : (r.subject || t('detail.unlabeledSubject')),
                  values: [r.zone || '—', r.rank || '—', r.percentile || '—'],
                }))}
              />
            )}
            {(jif.length > 0 || jci.length > 0) && (
              <div className={`grid min-w-0 items-start gap-3 ${jif.length > 0 && jci.length > 0 ? 'md:grid-cols-2' : ''}`}>
                {jif.length > 0 && (
                  <RankingTable
                    title="JIF"
                    tone="blue"
                    headers={[t('detail.quartileCol'), t('detail.rankCol')]}
                    rows={jif.map(r => ({
                      subject: [r.subject || t('detail.unlabeledSubject'), r.subset].filter(Boolean).join(' · '),
                      values: [r.quartile || '—', r.rank || '—'],
                    }))}
                  />
                )}
                {jci.length > 0 && (
                  <RankingTable
                    title="JCI"
                    tone="pink"
                    headers={[t('detail.quartileCol'), t('detail.rankCol')]}
                    rows={jci.map(r => ({
                      subject: r.subject || t('detail.unlabeledSubject'),
                      values: [r.quartile || '—', r.rank || '—'],
                    }))}
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed bg-card px-4 py-5 text-sm text-muted-foreground">{t('detail.noRankings')}</p>
        )}
      </section>
    </div>
  )
}

function JournalMetrics({ entry }: { entry: Entry }) {
  const { t } = useLocale()
  const updated = formatDataDate(entry.last_scraped_at)
  const review = impactReview(entry)
  const primary = [
    { key: 'if', label: t('detail.metricIF'), value: entry.impact_factor, tone: 'blue', int: false },
    { key: 'cs', label: 'CiteScore', value: entry.cite_score, tone: 'emerald', int: false },
    { key: 'h', label: 'H-index', value: entry.h_index, tone: 'violet', int: true },
    { key: 'articles', label: t('card.articles'), value: entry.article_count, tone: 'orange', int: true },
  ]
  const extra = [
    { key: 'fiveYear', label: t('detail.metricFiveYearIF'), value: entry.five_year_if, tone: 'indigo', digits: 2 },
    { key: 'realtime', label: t('detail.metricRealtimeIF'), value: entry.realtime_if, tone: 'cyan', digits: 2 },
    { key: 'jci', label: 'JCI', value: entry.jci_value, tone: 'pink', digits: 2 },
    { key: 'letpub', label: t('detail.metricLetPub'), value: entry.letpub_score, tone: 'amber', digits: 1 },
    { key: 'sjr', label: 'SJR', value: entry.sjr, tone: 'blue', digits: 2 },
    { key: 'snip', label: 'SNIP', value: entry.snip, tone: 'emerald', digits: 2 },
  ].filter(metric => metric.value != null)
  const hasMetrics = primary.some(metric => metric.value != null) || extra.length > 0
  if (!hasMetrics) {
    return (
      <section aria-label={t('detail.metricsAria')}>
        <h3 className="sr-only">{t('detail.metricsAria')}</h3>
        <p className="rounded-xl border border-dashed bg-card px-4 py-5 text-sm text-muted-foreground">{t('detail.noMetrics')}</p>
      </section>
    )
  }
  return (
    <section aria-label={t('detail.metricsAria')} className="min-w-0 space-y-2">
      <h3 className="sr-only">{t('detail.metricsAria')}</h3>
      <div className="min-w-0">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {primary.map(({ key, label, value, tone, int }) => (
            <div key={key} data-tone={tone} data-empty={value == null} className="detail-metric min-w-0 rounded-xl border px-3 py-2">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="detail-metric-dot" aria-hidden="true" />{label}
              </dt>
              <dd className="mt-1.5 text-2xl font-semibold leading-none tabular-nums">
                {value == null ? '—' : int ? String(value) : fmt(value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {review && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
          <a
            className="inline-flex min-h-7 items-center gap-1 text-primary underline-offset-4 hover:underline"
            href={review.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('detail.ifSource', { edition: review.edition })}
            <ExternalLink aria-hidden="true" className="size-3" />
          </a>
          {review.previous != null && <span>{t('detail.prevIF', { edition: review.edition - 1, value: fmt(review.previous) })}</span>}
          <span>{t('detail.ifCheckedAt', { date: formatDataDate(review.checkedAt) })}</span>
        </div>
      )}
      {extra.length > 0 && (
        <dl className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
          {extra.map(({ key, label, value, tone, digits }) => (
            <div key={key} data-tone={tone} className="detail-metric-sm min-w-0 rounded-lg border px-3 py-1.5">
              <dt className="whitespace-nowrap text-xs text-muted-foreground">{label}</dt>
              <dd className="metric-value mt-0.5 whitespace-nowrap text-sm font-semibold leading-tight tabular-nums">{fmt(value!, digits)}</dd>
            </div>
          ))}
        </dl>
      )}
      {(updated || (entry.impact_factor != null && !review)) && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {updated && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              {t('detail.scrapedAt', { date: updated })}
            </span>
          )}
          {entry.impact_factor != null && !review && <span>{t('detail.ifEditionPending')}</span>}
        </div>
      )}
    </section>
  )
}

function SectionHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold tracking-wide">{children}</h3>
}

function Partition({ label, year, data, variant, historical }: { label: string; year: string; data: CASPartition | null; variant: 'cas' | 'xinrui'; historical?: boolean }) {
  const { locale, t } = useLocale()
  const rows = [
    { name: t('detail.majorCategory'), category: data?.bigCategory, zone: data?.bigZone },
    ...(data ? subcategories(data).map(row => ({ name: t('detail.subCategory'), ...row })) : []),
  ]
  return (
    <section className="detail-partition min-w-0 rounded-xl border bg-card px-3.5 py-2.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">
          {label}
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            {year}{historical ? ` · ${t('detail.historical')}` : ''}
          </span>
        </h4>
        {data?.isTop && <TopBadge />}
      </div>
      {data ? (
        <dl className="divide-y divide-border/60 text-sm">
          {rows.map((row, i) => (
            <div key={i} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-2 py-1.5 first:pt-0 last:pb-0">
              <dt className="pt-0.5 text-xs text-muted-foreground">{row.name}</dt>
              <dd className="min-w-0 leading-relaxed">{formatCASCategory(row.category, locale) || t('detail.noSubject')}</dd>
              <dd>{row.zone ? <ZoneBadge zone={row.zone} variant={variant} /> : <span className="text-xs text-muted-foreground">{t('detail.pendingVerify')}</span>}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="py-1 text-sm text-muted-foreground">{t('detail.noPartitionData')}</p>
      )}
    </section>
  )
}

function InfoField({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return (
    <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-3 border-b border-border/60 py-1.5 text-sm leading-relaxed last:border-0 sm:text-xs">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{value}</dd>
    </div>
  )
}

function parsePercentileNum(value: string): number | null {
  const m = value.match(/(\d+(?:\.\d+)?)\s*%/)
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null
}

function RankingTable({
  title,
  tone,
  headers,
  rows,
  wide,
  percentileColIndex,
}: {
  title: string
  tone: string
  headers: string[]
  rows: { subject: string; values: string[] }[]
  wide?: boolean
  percentileColIndex?: number
}) {
  const { locale, t } = useLocale()
  const columnWidth = wide ? 'w-[4.5rem] md:w-[9rem]' : 'w-[4.5rem] xl:w-[7rem]'
  return (
    <div data-tone={tone} className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <h4 className="flex items-center gap-2 border-b bg-muted/50 px-3.5 py-2 text-sm font-semibold">
        <span className="detail-metric-dot" aria-hidden="true" />
        {t('detail.rankingTitle', { title })}
        <span className="ml-auto text-xs font-normal text-muted-foreground">
          {locale === 'en' && rows.length === 1 ? '1 subject' : t('detail.subjectCount', { count: rows.length })}
        </span>
      </h4>
      <table className="w-full table-fixed text-left text-xs">
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="px-3.5 py-1.5 font-normal">{t('detail.subjectCol')}</th>
            {headers.map(header => (
              <th key={header} scope="col" className={`${columnWidth} px-2 py-1.5 font-normal last:pr-3.5`}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((row, index) => (
            <tr key={index} className="align-top">
              <th scope="row" className="px-3.5 py-1.5 text-sm font-medium leading-relaxed">{row.subject}</th>
              {row.values.map((value, i) => {
                const pct = percentileColIndex === i ? parsePercentileNum(value) : null
                const barStyle = pct !== null ? {
                  backgroundImage: `linear-gradient(90deg, var(--tone-accent) 0%, var(--tone-accent) ${pct}%, var(--border) ${pct}%, var(--border) 100%)`,
                  backgroundSize: 'calc(100% - 1.25rem) 3px',
                  backgroundPosition: '0.5rem calc(100% - 4px)',
                  backgroundRepeat: 'no-repeat',
                } : undefined
                return (
                  <td
                    key={headers[i]}
                    style={barStyle}
                    className={`metric-value px-2 py-1.5 text-sm font-semibold tabular-nums last:pr-3.5 md:whitespace-nowrap ${pct !== null ? 'pb-2.5' : ''}`}
                  >
                    {value}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
