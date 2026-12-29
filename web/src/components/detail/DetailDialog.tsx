import { recordJournal } from '@/lib/catalog-history'
import { useEffect, useRef, type ReactNode } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { RequestError } from '@/components/shared/RequestError'
import { DetailSkeleton } from '@/components/shared/Skeletons'
import { LevelBadge, ZoneBadge, TopBadge } from '@/components/shared/ZoneBadge'
import { CCFGrade, CCFRelations } from '@/components/shared/CCFRelations'
import { ShareLink } from './ShareLink'
import { ActionButtons } from './ActionButtons'
import { CompareButton } from '@/components/entries/Comparison'
import { FavoriteStar } from '@/components/entries/FavoriteStar'
import { BookOpen, CalendarDays, ChevronDown, Info, X } from 'lucide-react'
import { useEntryDetail } from '@/hooks/use-entries'
import { fmt, formatDataDate } from '@/lib/utils'
import { wosExplanation, wosStatusLabel } from '@/lib/wos'
import { useLocale } from '@/lib/locale-context'
import { formatCASCategory, formatCiteScoreCategory, formatCountry, formatDomain, formatFormerName, formatPublisher, formatResearchArea, formatReviewSpeed } from '@/lib/i18n-data'
import type { Entry, CASPartition, JIFRanking, CiteScoreRanking } from '@/api/types'

import { acceptance, oaLabel, parseCAS, parseRows, subcategories } from '@/lib/journal'

interface DetailDialogProps {
  historyKey: string
  entryId: number | null
  deviceId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DetailDialog({ historyKey, entryId, deviceId, open, onOpenChange }: DetailDialogProps) {
  const { t } = useLocale()
  const previousFocus = useRef<HTMLElement | null>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const { data, isLoading, isError, isFetching, refetch } = useEntryDetail(entryId, deviceId)
  const entry = data?.entry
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
            {entry && !isError && entry.type === 'journal' && <ShareLink key={entry.id} entryId={entry.id} />}
            {entry && !isError && entry.type === 'journal' && <CompareButton entry={entry} compact />}
            {entry && !isError && <FavoriteStar entry={entry} deviceId={deviceId} className="m-0 size-11 sm:size-9 p-0 [&_svg]:size-4" />}
            <DialogClose asChild><Button variant="ghost" size="icon" className="size-11 sm:size-9 rounded-full" aria-label={t('detail.closeAria')}><X className="h-4 w-4" /></Button></DialogClose>
          </div>
        </div>
        <div ref={scrollArea} data-detail-scroll tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain outline-none">
          {isError ? <div className="p-5"><DialogTitle className="mb-3">{t('detail.loadErrorTitle')}</DialogTitle><RequestError message={t('detail.loadErrorMsg')} onRetry={() => void refetch()} pending={isFetching} /></div> : isLoading || !entry ? (
            <div><DialogTitle className="sr-only">{t('detail.loading')}</DialogTitle><DetailSkeleton label={t('detail.loading')} /></div>
          ) : (
            <div key={entry.id} className="min-w-0 [overflow-wrap:anywhere]">
              <EntryIdentity entry={entry} aside={entry.type === 'journal' ? <JournalMetrics entry={entry} /> : null} />
              {entry.type === 'conference' ? <ConferenceDetail entry={entry} /> : <JournalDetail entry={entry} />}
            </div>
          )}
        </div>
        {entry && !isError && <ActionButtons letpubUrl={entry.letpub_url} officialUrl={entry.official_url} submissionUrl={entry.submission_url} ccfUrl={entry.ccf_url} />}
      </DialogContent>
    </Dialog>
  )
}

function EntryIdentity({ entry, aside }: { entry: Entry; aside?: ReactNode }) {
  const { locale, t } = useLocale()
  const title = formatFormerName(entry.ccf_full || entry.name || entry.ccf_abbr || t('common.unnamedEntry'), locale)
  const abbreviation = formatFormerName(entry.journal_abbr || entry.ccf_abbr || '', locale)
  const publisher = formatPublisher(entry.ccf_publisher || entry.publisher || '', locale)
  return (
    <header className="detail-identity grid gap-4 px-4 pb-3 pt-3 sm:px-7 sm:pb-3 sm:pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-center lg:gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,41rem)]">
      <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {entry.type === 'conference' ? <LevelBadge level={entry.ccf_level} label={`CCF ${entry.ccf_level}`} /> : entry.is_ccf ? <CCFGrade entry={entry} /> : <Badge variant="outline" className="text-xs">{entry.catalog_source === 'historical_ccf' ? t('common.historicalCCF') : t('common.nonCCF')}</Badge>}
        {entry.type === 'journal' && parseCAS(entry.cas2025)?.isTop && <TopBadge />}
        {entry.sci_type && <Badge variant="secondary" className="text-xs">{entry.sci_type}</Badge>}
        {abbreviation && abbreviation !== title && <span className="min-w-0 text-sm font-semibold text-muted-foreground [overflow-wrap:anywhere]">{abbreviation}</span>}
      </div>
      <DialogTitle className="max-w-4xl text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{title}</DialogTitle>
      {publisher && entry.type === 'conference' && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{publisher}</p>}
      {entry.is_ccf && <div className="mt-2"><CCFRelations entry={entry} /></div>}
      {entry.is_ccf && entry.type === 'journal' && !entry.journalid && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t('detail.metricsPending')}</p>}
      </div>
      {aside}
    </header>
  )
}

function ConferenceDetail({ entry }: { entry: Entry }) {
  const { locale, t } = useLocale()
  return <section className="border-t px-4 py-5 sm:px-7"><SectionHeading>{t('detail.confInfoHeading')}</SectionHeading><dl className="detail-info mt-3"><InfoField label={t('table.domain')} value={formatDomain(entry.ccf_domain, locale)} /><InfoField label={t('table.publisher')} value={formatPublisher(entry.ccf_publisher, locale)} /></dl></section>
}

function JournalDetail({ entry }: { entry: Entry }) {
  const { locale, t } = useLocale()
  const cas2025 = parseCAS(entry.cas2025)
  const cas2023 = parseCAS(entry.cas2023)
  const xinrui = parseCAS(entry.xinrui)
  const jif = parseRows<JIFRanking>(entry.jif)
  const jci = parseRows<JIFRanking>(entry.jci_json)
  const citeScore = parseRows<CiteScoreRanking>(entry.citescore_rankings)
  const updated = formatDataDate(entry.last_scraped_at)
  const rates = acceptance(entry.acceptance_rate, locale)
  const reason = wosExplanation(entry, locale)
  const reviewSpeed = formatReviewSpeed(entry.review_speed, locale)
  const researchArea = formatResearchArea(entry.research_area, locale)
  const gaps = [
    entry.impact_factor == null && t('detail.missingIF'), !cas2025?.bigZone && t('detail.missingCAS'),
    !xinrui?.bigZone && t('detail.missingXinrui'), !entry.wos_zone && t('detail.missingJCR'), !entry.submission_url && t('detail.missingSubmit'),
  ].filter(Boolean) as string[]
  const hasBasics = [entry.issn, entry.eissn, entry.publisher, entry.ccf_publisher, entry.country, entry.language, entry.periodicity, entry.is_oa, entry.gold_oa_ratio, entry.self_citation_rate].some(Boolean)
  const hasRankings = citeScore.length > 0 || jif.length > 0 || jci.length > 0
  return (
    <div className="detail-body min-w-0 space-y-3 border-t px-4 py-3 sm:px-7 sm:py-3.5">
      {gaps.length > 0 && <p className="text-xs leading-relaxed text-muted-foreground">{t('detail.missingPrefix', { items: gaps.join(locale === 'en' ? ', ' : '、') })}</p>}
      <details className="detail-disclosure" aria-label={t('detail.journalInfoAria')}>
        <summary><span className="flex items-center gap-2"><Info aria-hidden="true" className="!h-4 !w-4 text-primary" /><span>{t('detail.journalInfo')}</span><span className="text-xs font-normal text-muted-foreground">{t('detail.journalInfoSummary')}</span></span><span className="flex items-center gap-3">{updated && <span className="hidden items-center gap-1.5 text-xs font-normal text-muted-foreground sm:flex"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{t('detail.updatedAt', { date: updated })}</span>}<ChevronDown aria-hidden="true" /></span></summary>
        <div className="border-t px-3.5 pb-3 pt-1">
          <dl className="detail-info grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <InfoField label="ISSN" value={entry.issn} />
            <InfoField label="eISSN" value={entry.eissn} />
            <InfoField label={t('compare.rowPublisher')} value={formatPublisher(entry.publisher || entry.ccf_publisher, locale)} />
            <InfoField label={t('detail.country')} value={formatCountry(entry.country)} />
            <InfoField label={t('detail.language')} value={entry.language} />
            <InfoField label={t('detail.periodicity')} value={entry.periodicity} />
            <InfoField label={t('detail.oa')} value={oaLabel(entry.is_oa, locale)} />
            <InfoField label={t('detail.goldOA')} value={entry.gold_oa_ratio} />
            <InfoField label={t('detail.selfCite')} value={entry.self_citation_rate} />
            <InfoField label={t('detail.reviewSpeed')} value={reviewSpeed} />
            <InfoField label={t('detail.difficulty')} value={rates.difficulty} />
            <InfoField label={t('detail.estimatedRate')} value={rates.estimated} />
            <InfoField label={t('detail.officialRate')} value={rates.official} />
          </dl>
          {researchArea && <div className="mt-2 border-t border-border/60 pt-3"><h4 className="text-xs text-muted-foreground">{t('detail.researchArea')}</h4><p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{researchArea}</p></div>}
          {!hasBasics && !entry.review_speed && !entry.acceptance_rate && !researchArea && <p className="mt-2 text-sm text-muted-foreground">{t('detail.basicsPending')}</p>}
        </div>
      </details>
      <section aria-label={t('detail.partitions')} className="min-w-0 space-y-2">
        <SectionHeading>{t('detail.partitions')}</SectionHeading>
        <div className="grid gap-3 md:grid-cols-3">
          <Partition label={t('table.cas')} year="2025" data={cas2025} variant="cas" />
          <Partition label={t('table.xinrui')} year="2026" data={xinrui} variant="xinrui" />
          <Partition label={t('table.cas')} year="2023" data={cas2023} variant="cas" historical />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border bg-card px-3.5 py-2 text-sm">
          <span className="font-semibold">{t('detail.jcrSection')}</span>
          {entry.wos_zone ? <ZoneBadge zone={entry.wos_zone} label={`Q${entry.wos_zone.replace(/^[Qq]/, '').replace('区', '')}`} variant="jcr" /> : <span className="text-xs text-muted-foreground">{wosStatusLabel(entry.wos_status, locale) || t('detail.noData')}</span>}
          {reason && <p className="min-w-0 basis-full text-xs leading-relaxed text-muted-foreground sm:basis-0 sm:flex-1">{reason}</p>}
        </div>
      </section>
      <section aria-label={t('detail.rankings')} className="min-w-0 space-y-2">
        <SectionHeading>{t('detail.rankings')}</SectionHeading>
        {hasRankings ? <div className="min-w-0 space-y-3">
          {citeScore.length > 0 && <RankingTable wide title="CiteScore" tone="emerald" headers={[t('detail.quartileCol'), t('detail.rankCol'), t('detail.percentileCol')]} rows={citeScore.map(r => ({ subject: formatCiteScoreCategory(r.category || r.subject || t('detail.unlabeledSubject'), locale), values: [r.zone || '—', r.rank || '—', r.percentile || '—'] }))} />}
          {(jif.length > 0 || jci.length > 0) && <div className={`grid min-w-0 items-start gap-3 ${jif.length > 0 && jci.length > 0 ? 'md:grid-cols-2' : ''}`}>
            {jif.length > 0 && <RankingTable title="JIF" tone="blue" headers={[t('detail.quartileCol'), t('detail.rankCol')]} rows={jif.map(r => ({ subject: r.subject || t('detail.unlabeledSubject'), values: [r.quartile || '—', r.rank || '—'] }))} />}
            {jci.length > 0 && <RankingTable title="JCI" tone="pink" headers={[t('detail.quartileCol'), t('detail.rankCol')]} rows={jci.map(r => ({ subject: r.subject || t('detail.unlabeledSubject'), values: [r.quartile || '—', r.rank || '—'] }))} />}
          </div>}
        </div> : <p className="rounded-xl border border-dashed bg-card px-4 py-5 text-sm text-muted-foreground">{t('detail.noRankings')}</p>}
      </section>
    </div>
  )
}

function JournalMetrics({ entry }: { entry: Entry }) {
  const { t } = useLocale()
  const primary = [
    { key: 'if', label: t('detail.metricIF'), value: entry.impact_factor, tone: 'blue', integer: false },
    { key: 'cs', label: 'CiteScore', value: entry.cite_score, tone: 'emerald', integer: false },
    { key: 'h', label: 'H-index', value: entry.h_index, tone: 'violet', integer: true },
    { key: 'articles', label: t('card.articles'), value: entry.article_count, tone: 'orange', integer: true },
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
  if (!hasMetrics) return <section aria-label={t('detail.metricsAria')}><h3 className="sr-only">{t('detail.metricsAria')}</h3><p className="rounded-xl border border-dashed bg-card px-4 py-5 text-sm text-muted-foreground">{t('detail.noMetrics')}</p></section>
  return <section aria-label={t('detail.metricsAria')} className="min-w-0 space-y-2">
    <h3 className="sr-only">{t('detail.metricsAria')}</h3>
    <div className="min-w-0">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {primary.map(({ key, label, value, tone, integer }) => <div key={key} data-tone={tone} data-empty={value == null} className="detail-metric min-w-0 rounded-xl border px-3 py-2">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="detail-metric-dot" aria-hidden="true" />{label}</dt>
          <dd className="mt-1.5 text-2xl font-semibold leading-none tabular-nums">{value == null ? '—' : integer ? String(value) : fmt(value)}</dd>
        </div>)}
      </dl>
    </div>
    {extra.length > 0 && <dl className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
      {extra.map(({ key, label, value, tone, digits }) => <div key={key} data-tone={tone} className="detail-metric-sm min-w-0 rounded-lg border px-3 py-1.5">
        <dt className="whitespace-nowrap text-xs text-muted-foreground">{label}</dt>
        <dd className="metric-value mt-0.5 whitespace-nowrap text-sm font-semibold leading-tight tabular-nums">{fmt(value!, digits)}</dd>
      </div>)}
    </dl>}
  </section>
}

function SectionHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold tracking-wide">{children}</h3>
}

function Partition({ label, year, data, variant, historical }: { label: string; year: string; data: CASPartition | null; variant: 'cas' | 'xinrui'; historical?: boolean }) {
  const { locale, t } = useLocale()
  const rows = [
    { name: t('detail.majorCategory'), category: formatCASCategory(data?.bigCategory, locale), zone: data?.bigZone },
    ...(data ? subcategories(data).map(row => ({ name: t('detail.subCategory'), category: formatCASCategory(row.category, locale), zone: row.zone })) : []),
  ]
  return <section className="detail-partition min-w-0 rounded-xl border bg-card px-3.5 py-2.5">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">{label}<span className="ml-2 text-xs font-normal text-muted-foreground">{year}{historical ? ` · ${t('detail.historical')}` : ''}</span></h4>{data?.isTop && <TopBadge />}</div>
    {data ? <dl className="divide-y divide-border/60 text-sm">
      {rows.map((row, i) => <div key={i} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-2 py-1.5 first:pt-0 last:pb-0">
        <dt className="pt-0.5 text-xs text-muted-foreground">{row.name}</dt>
        <dd className="min-w-0 leading-relaxed">{row.category || t('detail.noSubject')}</dd>
        <dd>{row.zone ? <ZoneBadge zone={row.zone} variant={variant} /> : <span className="text-xs text-muted-foreground">{t('detail.pendingVerify')}</span>}</dd>
      </div>)}
    </dl> : <p className="py-1 text-sm text-muted-foreground">{t('detail.noPartitionData')}</p>}
  </section>
}

function InfoField({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-3 border-b border-border/60 py-1.5 text-sm leading-relaxed last:border-0 sm:text-xs"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{value}</dd></div>
}

function RankingTable({ title, tone, headers, rows, wide }: { title: string; tone: string; headers: string[]; rows: { subject: string; values: string[] }[]; wide?: boolean }) {
  const { locale, t } = useLocale()
  const columnWidth = wide ? 'w-[4.5rem] md:w-[9rem]' : 'w-[4.5rem] xl:w-[7rem]'
  const countLabel = locale === 'en' && rows.length === 1 ? '1 subject' : t('detail.subjectCount', { count: rows.length })
  return <div data-tone={tone} className="min-w-0 overflow-hidden rounded-xl border bg-card">
    <h4 className="flex items-center gap-2 border-b bg-muted/50 px-3.5 py-2 text-sm font-semibold"><span className="detail-metric-dot" aria-hidden="true" />{t('detail.rankingTitle', { title })}<span className="ml-auto text-xs font-normal text-muted-foreground">{countLabel}</span></h4>
    <table className="w-full table-fixed text-left text-xs">
      <thead className="text-muted-foreground"><tr><th scope="col" className="px-3.5 py-1.5 font-normal">{t('detail.subjectCol')}</th>{headers.map(header => <th key={header} scope="col" className={`${columnWidth} px-2 py-1.5 font-normal last:pr-3.5`}>{header}</th>)}</tr></thead>
      <tbody className="divide-y divide-border/60">{rows.map((row, index) => <tr key={index} className="align-top"><th scope="row" className="px-3.5 py-1.5 text-sm font-medium leading-relaxed">{row.subject}</th>{row.values.map((value, i) => {
        const pctMatch = wide && i === 2 ? value.match(/^(\d+(?:\.\d+)?)%$/) : null
        const pct = pctMatch ? Math.min(100, Math.max(0, Number(pctMatch[1]))) : null
        const style = pct != null ? {
          backgroundImage: `linear-gradient(90deg, color-mix(in srgb, var(--tone) 15%, transparent) ${pct}%, transparent ${pct}%)`,
        } : undefined
        return <td key={headers[i]} style={style} className="metric-value px-2 py-1.5 text-sm font-semibold tabular-nums last:pr-3.5 md:whitespace-nowrap">{value}</td>
      })}</tr>)}</tbody>
    </table>
  </div>
}
