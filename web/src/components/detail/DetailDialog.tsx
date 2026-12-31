import { entryRef, type EntryRef } from '@/lib/entry-ref'
import { ApiError } from '@/api/client'
import { recordJournal } from '@/lib/catalog-history'
import { useEffect, useRef, type ReactNode } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { RequestError } from '@/components/shared/RequestError'
import { LevelBadge, ZoneBadge, TopBadge } from '@/components/shared/ZoneBadge'
import { AbbreviationNotes, CCFGrade, CCFRelations } from '@/components/shared/CCFRelations'
import { ABBREVIATION_SOURCES } from '@/lib/constants'
import { catalogLabel, isHistorical } from '@/lib/ccf'
import { ShareLink } from './ShareLink'
import { ActionButtons } from './ActionButtons'
import { BookOpen, CalendarDays, ChevronDown, ExternalLink, Info, Loader2, X } from 'lucide-react'
import { useEntryDetail } from '@/hooks/use-entries'
import { fmt } from '@/lib/utils'
import { wosExplanation, wosStatusLabel } from '@/lib/wos'
import type { Entry, CASPartition, JIFRanking, CiteScoreRanking } from '@/api/types'

import { acceptance, casYear, formatDataDate, historicalCAS, impactReview, journalIndexes, latestCAS, oaLabel, parseCAS, parseRows, subcategories, validSourceURL } from '@/lib/journal'

interface DetailDialogProps {
  historyKey: string
  entryId: EntryRef | null
  deviceId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DetailDialog({ historyKey, entryId, deviceId, open, onOpenChange }: DetailDialogProps) {
  const previousFocus = useRef<HTMLElement | null>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const { data, isLoading, isError, error, isFetching, refetch } = useEntryDetail(entryId, deviceId)
  const entry = data?.entry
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
        <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-1 sm:px-6">
          <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><BookOpen className="h-4 w-4 text-primary" />{entry?.type === 'conference' ? '会议详情' : '期刊详情'}</span>
          {entry?.type === 'journal' && <ShareLink key={entry.id} entryId={entryRef(entry)} />}
          <DialogClose asChild><Button variant="ghost" size="icon" className="size-11 sm:size-9 rounded-full" aria-label="关闭详情"><X className="h-4 w-4" /></Button></DialogClose>
        </div>
        <div ref={scrollArea} data-detail-scroll tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain outline-none">
          {isError ? <div className="p-5"><DialogTitle className="mb-3">{missing ? '未找到该条目' : '详情暂时无法加载'}</DialogTitle><RequestError message={missing ? '请核对链接，或关闭详情后按刊名或 ISSN 搜索。' : '详情加载失败，请重试。'} onRetry={() => void refetch()} pending={isFetching} /></div> : isLoading || !entry ? (
            <div className="px-5 py-16 text-center"><DialogTitle className="sr-only">正在加载详情</DialogTitle><p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />正在加载详情…</p></div>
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

function AbbreviationSource({ entry }: { entry: Entry }) {
  const source = entry.journal_abbr_source
  if (!source) return null
  const label = ABBREVIATION_SOURCES[source]
  if (!label) return null
  const url = entry.journal_abbr_source_url
  const text = `简称来源 · ${label}`
  const link = validSourceURL(url) && (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 text-xs text-primary underline-offset-4 hover:underline">
      {source === 'generated' ? '主刊名参考' : text}<ExternalLink aria-hidden="true" className="size-3" />
    </a>
  )
  if (link && source !== 'generated') return link
  return <><span className="text-xs text-muted-foreground">{text}</span>{link}</>
}

function EntryIdentity({ entry, aside }: { entry: Entry; aside?: ReactNode }) {
  const title = entry.ccf_full || entry.name || entry.ccf_abbr || '未命名条目'
  const abbreviation = entry.journal_abbr || entry.ccf_abbr
  const publisher = entry.ccf_publisher || entry.publisher
  return (
    <header className="detail-identity grid gap-4 px-4 pb-3 pt-3 sm:px-7 sm:pb-3 sm:pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-center lg:gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,41rem)]">
      <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {entry.type === 'conference' ? <LevelBadge level={entry.ccf_level} label={`CCF ${entry.ccf_level}`} /> : entry.is_ccf ? <CCFGrade entry={entry} /> : <Badge variant="outline" className="text-xs">{catalogLabel(entry)}</Badge>}
        {entry.type === 'journal' && latestCAS(entry)?.isTop && <TopBadge />}
        {journalIndexes(entry) && <Badge variant="secondary" className="text-xs">{journalIndexes(entry)}</Badge>}
        {abbreviation && abbreviation !== title && <span className="min-w-0 text-sm font-semibold text-muted-foreground [overflow-wrap:anywhere]">{abbreviation}</span>}
        <AbbreviationNotes entry={entry} />
        {entry.journal_abbr && <AbbreviationSource entry={entry} />}
      </div>
      <DialogTitle className="max-w-4xl text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{title}</DialogTitle>
      {entry.type === 'journal' && !!entry.journal_abbr_aliases?.length &&
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">检索别名 · {entry.journal_abbr_aliases.join('、')}</p>}
      {publisher && entry.type === 'conference' && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{publisher}</p>}
      {isHistorical(entry) && entry.inclusion_reason &&
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{entry.inclusion_reason}</p>}
      {entry.is_ccf && <div className="mt-2"><CCFRelations entry={entry} /></div>}
      {entry.is_ccf && entry.type === 'journal' && !entry.journalid && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">已收录 CCF 目录，期刊指标待补充。</p>}
      </div>
      {aside}
    </header>
  )
}

function ConferenceDetail({ entry }: { entry: Entry }) {
  return <section className="border-t px-4 py-5 sm:px-7"><SectionHeading>会议信息</SectionHeading><dl className="detail-info mt-3"><InfoField label="领域" value={entry.ccf_domain} /><InfoField label="出版社" value={entry.ccf_publisher} /></dl></section>
}

function JournalDetail({ entry }: { entry: Entry }) {
  const cas = latestCAS(entry)
  const history = historicalCAS(entry)
  const checked = formatDataDate(entry.partition_checked_at || null)
  const xinrui = parseCAS(entry.xinrui)
  const jif = parseRows<JIFRanking>(entry.jif)
  const jci = parseRows<JIFRanking>(entry.jci_json)
  const citeScore = parseRows<CiteScoreRanking>(entry.citescore_rankings)
  const rates = acceptance(entry.acceptance_rate)
  const reason = wosExplanation(entry)
  const gaps = [
    entry.impact_factor == null && '影响因子', !cas?.bigZone && '中科院分区',
    !xinrui?.bigZone && '新锐分区', !entry.wos_zone && 'JCR 分区', !entry.submission_url && '投稿链接',
  ].filter(Boolean)
  const hasBasics = [entry.issn, entry.eissn, entry.publisher, entry.ccf_publisher, entry.country, entry.language, entry.periodicity, entry.is_oa, entry.gold_oa_ratio, entry.self_citation_rate].some(Boolean)
  const hasRankings = citeScore.length > 0 || jif.length > 0 || jci.length > 0
  return (
    <div className="detail-body min-w-0 space-y-3 border-t px-4 py-3 sm:px-7 sm:py-3.5">
      {gaps.length > 0 && <p className="text-xs leading-relaxed text-muted-foreground">暂缺{gaps.join('、')}</p>}
      <details className="detail-disclosure" aria-label="期刊资料">
        <summary><span className="flex items-center gap-2"><Info aria-hidden="true" className="!h-4 !w-4 text-primary" /><span>期刊信息</span><span className="text-xs font-normal text-muted-foreground">ISSN、出版商、投稿参考、研究方向</span></span><ChevronDown aria-hidden="true" /></summary>
        <div className="border-t px-3.5 pb-3 pt-1">
          <dl className="detail-info grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <InfoField label="ISSN" value={entry.issn} />
            <InfoField label="eISSN" value={entry.eissn} />
            {entry.previous_issns?.length ? <InfoField label="曾用刊号" value={entry.previous_issns.join('、')} /> : null}
            <InfoField label="出版商" value={entry.publisher || entry.ccf_publisher} />
            <InfoField label="国家/地区" value={entry.country} />
            <InfoField label="语言" value={entry.language} />
            <InfoField label="出版周期" value={entry.periodicity} />
            <InfoField label="开放获取" value={oaLabel(entry.is_oa)} />
            <InfoField label="Gold OA" value={entry.gold_oa_ratio} />
            <InfoField label="自引率" value={entry.self_citation_rate} />
            <InfoField label="审稿速度" value={entry.review_speed} />
            <InfoField label="投稿难度" value={rates.difficulty} />
            <InfoField label="经验录取率" value={rates.estimated} />
            <InfoField label="出版方录取率" value={rates.official} />
          </dl>
          {entry.research_area && <div className="mt-2 border-t border-border/60 pt-3"><h4 className="text-xs text-muted-foreground">研究方向</h4><p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{entry.research_area}</p></div>}
          {!hasBasics && !entry.review_speed && !entry.acceptance_rate && !entry.research_area && <p className="mt-2 text-sm text-muted-foreground">基础资料待补充。</p>}
        </div>
      </details>
      <section aria-label="分区对比" className="min-w-0 space-y-2">
        <SectionHeading>分区对比</SectionHeading>
        {checked && <p className="text-xs text-muted-foreground">中科院小类核对日期 {checked}</p>}
        <div className={`grid gap-3 ${history.length ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          <Partition label="中科院" year={casYear(entry)} data={cas} variant="cas" />
          <Partition label="新锐" year={xinrui?.year || ''} data={xinrui} variant="xinrui" />
          {history.map(([year, data]) => <Partition key={year} label="中科院" year={year} data={data} variant="cas" historical />)}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border bg-card px-3.5 py-2 text-sm">
          <span className="font-semibold">JCR 分区</span>
          {entry.wos_zone ? <ZoneBadge zone={entry.wos_zone} variant="jcr" /> : <span className="text-xs text-muted-foreground">{wosStatusLabel(entry.wos_status) || '暂无数据'}</span>}
          {reason && <p className="min-w-0 basis-full text-xs leading-relaxed text-muted-foreground sm:basis-0 sm:flex-1">{reason}</p>}
        </div>
      </section>
      <section aria-label="学科排名" className="min-w-0 space-y-2">
        <SectionHeading>学科排名</SectionHeading>
        {hasRankings ? <div className="min-w-0 space-y-3">
          {citeScore.length > 0 && <RankingTable wide title="CiteScore" tone="emerald" headers={['分区', '排名', '百分位']} rows={citeScore.map(r => ({ subject: r.category || r.subject || '未标注学科', values: [r.zone || '—', r.rank || '—', r.percentile || '—'] }))} />}
          {(jif.length > 0 || jci.length > 0) && <div className={`grid min-w-0 items-start gap-3 ${jif.length > 0 && jci.length > 0 ? 'md:grid-cols-2' : ''}`}>
            {jif.length > 0 && <RankingTable title="JIF" tone="blue" headers={['分区', '排名']} rows={jif.map(r => ({ subject: [r.subject || '未标注学科', r.subset].filter(Boolean).join(' · '), values: [r.quartile || '—', r.rank || '—'] }))} />}
            {jci.length > 0 && <RankingTable title="JCI" tone="pink" headers={['分区', '排名']} rows={jci.map(r => ({ subject: r.subject || '未标注学科', values: [r.quartile || '—', r.rank || '—'] }))} />}
          </div>}
        </div> : <p className="rounded-xl border border-dashed bg-card px-4 py-5 text-sm text-muted-foreground">暂无学科排名数据。</p>}
      </section>
    </div>
  )
}

function JournalMetrics({ entry }: { entry: Entry }) {
  const updated = formatDataDate(entry.last_scraped_at)
  const review = impactReview(entry)
  const primary = [
    { label: '影响因子 IF', value: entry.impact_factor, tone: 'blue' },
    { label: 'CiteScore', value: entry.cite_score, tone: 'emerald' },
    { label: 'H-index', value: entry.h_index, tone: 'violet' },
    { label: '文章数', value: entry.article_count, tone: 'orange' },
  ]
  const extra = [
    { label: '5 年影响因子', value: entry.five_year_if, tone: 'indigo' },
    { label: '实时 IF 快照', value: entry.realtime_if, tone: 'cyan' },
    { label: 'JCI', value: entry.jci_value, tone: 'pink' },
    { label: 'LetPub 评分', value: entry.letpub_score, tone: 'amber' },
    { label: 'SJR', value: entry.sjr, tone: 'blue' },
    { label: 'SNIP', value: entry.snip, tone: 'emerald' },
  ].filter(metric => metric.value != null)
  const hasMetrics = primary.some(metric => metric.value != null) || extra.length > 0
  if (!hasMetrics) return <section aria-label="期刊指标"><h3 className="sr-only">期刊指标</h3><p className="rounded-xl border border-dashed bg-card px-4 py-5 text-sm text-muted-foreground">暂无期刊指标，待数据补充后展示。</p></section>
  return <section aria-label="期刊指标" className="min-w-0 space-y-2">
    <h3 className="sr-only">期刊指标</h3>
    <div className="min-w-0">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {primary.map(({ label, value, tone }) => <div key={label} data-tone={tone} data-empty={value == null} className="detail-metric min-w-0 rounded-xl border px-3 py-2">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="detail-metric-dot" aria-hidden="true" />{label}</dt>
          <dd className="mt-1.5 text-2xl font-semibold leading-none tabular-nums">{value == null ? '—' : label === 'H-index' || label === '文章数' ? String(value) : fmt(value)}</dd>
        </div>)}
      </dl>
    </div>
    {review && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
      <a className="inline-flex min-h-7 items-center gap-1 text-primary underline-offset-4 hover:underline"
        href={review.sourceUrl} target="_blank" rel="noopener noreferrer">
        IF 来源 · JCR {review.edition} 版<ExternalLink aria-hidden="true" className="size-3" />
      </a>
      {review.previous != null && <span>JCR {review.edition - 1} 版 IF {fmt(review.previous)}</span>}
      <span>IF 核对日期 {formatDataDate(review.checkedAt)}</span>
    </div>}
    {extra.length > 0 && <dl className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
      {extra.map(({ label, value, tone }) => <div key={label} data-tone={tone} className="detail-metric-sm min-w-0 rounded-lg border px-3 py-1.5">
        <dt className="whitespace-nowrap text-xs text-muted-foreground">{label}</dt>
        <dd className="metric-value mt-0.5 whitespace-nowrap text-sm font-semibold leading-tight tabular-nums">{fmt(value!, label === 'LetPub 评分' ? 1 : 2)}</dd>
      </div>)}
    </dl>}
    {(updated || (entry.impact_factor != null && !review)) && <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {updated && <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden="true" className="size-3.5" />指标采集日期 {updated}</span>}
      {entry.impact_factor != null && !review && <span>IF 发布版待核对</span>}
    </div>}
  </section>
}

function SectionHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold tracking-wide">{children}</h3>
}

function Partition({ label, year, data, variant, historical }: { label: string; year: string; data: CASPartition | null; variant: 'cas' | 'xinrui'; historical?: boolean }) {
  const rows = [
    { name: '大类', category: data?.bigCategory, zone: data?.bigZone },
    ...(data ? subcategories(data).map(row => ({ name: '小类', ...row })) : []),
  ]
  return <section className="detail-partition min-w-0 rounded-xl border bg-card px-3.5 py-2.5">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">{label}<span className="ml-2 text-xs font-normal text-muted-foreground">{year}{historical ? ' · 历史' : ''}</span></h4>{data?.isTop && <TopBadge />}</div>
    {data ? <dl className="divide-y divide-border/60 text-sm">
      {rows.map((row, i) => <div key={i} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-2 py-1.5 first:pt-0 last:pb-0">
        <dt className="pt-0.5 text-xs text-muted-foreground">{row.name}</dt>
        <dd className="min-w-0 leading-relaxed">{row.category || '暂无学科'}</dd>
        <dd>{row.zone ? <ZoneBadge zone={row.zone} variant={variant} /> : <span className="text-xs text-muted-foreground">待核对</span>}</dd>
      </div>)}
    </dl> : <p className="py-1 text-sm text-muted-foreground">暂无分区数据</p>}
  </section>
}

function InfoField({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null
  return <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-3 border-b border-border/60 py-1.5 text-sm leading-relaxed last:border-0 sm:text-xs"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{value}</dd></div>
}

function RankingTable({ title, tone, headers, rows, wide }: { title: string; tone: string; headers: string[]; rows: { subject: string; values: string[] }[]; wide?: boolean }) {
  const columnWidth = wide ? 'w-[4.5rem] md:w-[9rem]' : 'w-[4.5rem] xl:w-[7rem]'
  return <div data-tone={tone} className="min-w-0 overflow-hidden rounded-xl border bg-card">
    <h4 className="flex items-center gap-2 border-b bg-muted/50 px-3.5 py-2 text-sm font-semibold"><span className="detail-metric-dot" aria-hidden="true" />{title} 学科排名<span className="ml-auto text-xs font-normal text-muted-foreground">{rows.length} 个学科</span></h4>
    <table className="w-full table-fixed text-left text-xs">
      <thead className="text-muted-foreground"><tr><th scope="col" className="px-3.5 py-1.5 font-normal">学科</th>{headers.map(header => <th key={header} scope="col" className={`${columnWidth} px-2 py-1.5 font-normal last:pr-3.5`}>{header}</th>)}</tr></thead>
      <tbody className="divide-y divide-border/60">{rows.map((row, index) => <tr key={index} className="align-top"><th scope="row" className="px-3.5 py-1.5 text-sm font-medium leading-relaxed">{row.subject}</th>{row.values.map((value, i) => <td key={headers[i]} className="metric-value px-2 py-1.5 text-sm font-semibold tabular-nums last:pr-3.5 md:whitespace-nowrap">{value}</td>)}</tr>)}</tbody>
    </table>
  </div>
}
