import { useQueries } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { fetchEntryDetail } from '@/api/entries'
import type { Entry } from '@/api/types'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { RequestError } from '@/components/shared/RequestError'
import { CompareSkeleton } from '@/components/shared/Skeletons'
import { LevelBadge, TopBadge, ZoneBadge } from '@/components/shared/ZoneBadge'
import { ccfRelations } from '@/lib/ccf'
import { acceptance, journalLabel, oaLabel, parseCAS, subjectQuartiles } from '@/lib/journal'
import { wosStatusLabel } from '@/lib/wos'
import { useLocale } from '@/lib/locale-context'
import { translate, type Locale } from '@/lib/i18n'
import { formatDomain, formatFormerName, formatPublisher, formatReviewSpeed, formatZoneNumber } from '@/lib/i18n-data'

interface MetricRow {
  key: string
  label: string
  value: string | number | null
  render?: ReactNode
  numeric?: number | null
  higherIsBetter?: boolean
}

function parsePercent(raw: string | null): number | null {
  if (!raw) return null
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)\s*%$/)
  return match ? Number(match[1]) : null
}

function metrics(entry: Entry, locale: Locale, subject?: string): MetricRow[] {
  const cas = parseCAS(entry.cas2025)
  const xin = parseCAS(entry.xinrui)
  const rates = acceptance(entry.acceptance_rate, locale)
  const sep = locale === 'en' ? '; ' : '、'
  const rels = entry.is_ccf ? ccfRelations(entry) : []
  const subjQ = subjectQuartiles(entry, subject, locale)
  const jcrQ = entry.wos_zone ? 'Q' + entry.wos_zone.replace(/^[Qq]/, '').replace('区', '') : ''
  return [
    { key: 'fullTitle', label: translate(locale, 'compare.rowFullTitle'), value: formatFormerName(entry.ccf_full || entry.name, locale) },
    {
      key: 'ccf',
      label: translate(locale, 'compare.rowCCF'),
      value: entry.is_ccf ? rels.map(r => formatDomain(r.domain, locale) + ' ' + r.level).join(sep) : translate(locale, 'common.nonCCF'),
      render: entry.is_ccf ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {rels.map((r, idx) => (
            <span key={`${r.domain}-${idx}`} className="inline-flex flex-wrap items-center gap-1">
              {['A', 'B', 'C'].includes(r.level) && <LevelBadge level={r.level} label={`CCF ${r.level}`} />}
              <span className="text-xs text-muted-foreground">{formatDomain(r.domain, locale, locale === 'en')}</span>
            </span>
          ))}
        </div>
      ) : <Badge variant="outline" className="rounded-md text-xs">{translate(locale, 'common.nonCCF')}</Badge>,
    },
    {
      key: 'cas2025',
      label: translate(locale, 'compare.rowCAS2025'),
      value: cas?.bigZone ? formatZoneNumber(cas.bigZone, locale) + (cas.isTop ? ' TOP' : '') : null,
      render: cas?.bigZone ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <ZoneBadge zone={cas.bigZone} variant="cas" />
          {cas.isTop && <TopBadge />}
        </div>
      ) : undefined,
    },
    {
      key: 'xinrui2026',
      label: translate(locale, 'compare.rowXinrui2026'),
      value: xin?.bigZone ? formatZoneNumber(xin.bigZone, locale) : null,
      render: xin?.bigZone ? <ZoneBadge zone={xin.bigZone} variant="xinrui" /> : undefined,
    },
    {
      key: 'subjectJcr',
      label: translate(locale, 'compare.rowSubjectJCR'),
      value: subjQ,
      render: subjQ ? <ZoneBadge zone={subjQ} label={subjQ} variant="jcr" /> : undefined,
    },
    {
      key: 'bestJcr',
      label: translate(locale, 'compare.rowBestJCR'),
      value: jcrQ || wosStatusLabel(entry.wos_status, locale),
      render: jcrQ ? <ZoneBadge zone={jcrQ} label={jcrQ} variant="jcr" /> : undefined,
    },
    { key: 'index', label: translate(locale, 'compare.rowIndex'), value: entry.sci_type },
    { key: 'if', label: translate(locale, 'compare.rowIF'), value: entry.impact_factor, numeric: entry.impact_factor, higherIsBetter: true },
    { key: 'fiveYearIf', label: translate(locale, 'compare.rowFiveYearIF'), value: entry.five_year_if, numeric: entry.five_year_if, higherIsBetter: true },
    { key: 'citeScore', label: translate(locale, 'compare.rowCiteScore'), value: entry.cite_score, numeric: entry.cite_score, higherIsBetter: true },
    { key: 'hIndex', label: translate(locale, 'compare.rowHIndex'), value: entry.h_index, numeric: entry.h_index, higherIsBetter: true },
    { key: 'articles', label: translate(locale, 'compare.rowArticles'), value: entry.article_count },
    { key: 'selfCite', label: translate(locale, 'compare.rowSelfCite'), value: entry.self_citation_rate, numeric: parsePercent(entry.self_citation_rate), higherIsBetter: false },
    { key: 'oa', label: translate(locale, 'compare.rowOA'), value: oaLabel(entry.is_oa, locale) },
    { key: 'reviewSpeed', label: translate(locale, 'compare.rowReviewSpeed'), value: formatReviewSpeed(entry.review_speed, locale) },
    { key: 'difficulty', label: translate(locale, 'compare.rowDifficulty'), value: rates.difficulty },
    { key: 'estimatedRate', label: translate(locale, 'compare.rowEstimatedRate'), value: rates.estimated },
    { key: 'officialRate', label: translate(locale, 'compare.rowOfficialRate'), value: rates.official },
    { key: 'publisher', label: translate(locale, 'compare.rowPublisher'), value: formatPublisher(entry.publisher || entry.ccf_publisher, locale) },
    { key: 'issn', label: 'ISSN', value: entry.issn },
    { key: 'eissn', label: 'eISSN', value: entry.eissn },
  ]
}

export default function CompareDialog({ ids, deviceId, subject, onClose }: { ids: number[]; subject?: string; deviceId: string; onClose: () => void }) {
  const { locale, t } = useLocale()
  const [onlyDifferences, setOnlyDifferences] = useState(false)
  const queries = useQueries({ queries: ids.map(id => ({
    queryKey: ['entry', id, deviceId],
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchEntryDetail(id, deviceId, signal),
  })) })
  const failures = queries.filter(query => query.isError)
  const entries = queries.flatMap(q => q.data?.entry ? [q.data.entry] : [])
  const columns = entries.map(entry => metrics(entry, locale, subject))
  const rows = columns[0] ?? []
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent aria-describedby={undefined} className="flex max-h-[90dvh] min-w-0 flex-col gap-3 overflow-hidden p-3 sm:max-w-6xl sm:p-6">
      <DialogTitle>{t('compare.dialogTitle')}</DialogTitle>
      {subject && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{t('compare.selectedSubject', { subject })}</p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="ui-checkbox" checked={onlyDifferences} onChange={event => setOnlyDifferences(event.target.checked)} />{t('compare.onlyDiff')}</label>
      {failures.length > 0 ? <RequestError onRetry={() => failures.forEach(query => void query.refetch())} pending={failures.some(q => q.isFetching)} /> :
        entries.length !== ids.length ? <CompareSkeleton label={t('compare.fetching')} /> :
          <div className="min-h-0 overflow-auto rounded-md border" tabIndex={0}>
            <table className={`w-full table-fixed border-separate border-spacing-0 text-left text-xs [overflow-wrap:anywhere] sm:text-sm ${ids.length > 2 ? 'min-w-[42rem]' : ''}`}>
              <thead><tr>
                <th scope="col" className="sticky top-0 left-0 z-20 w-24 bg-muted p-2 sm:w-36">{t('compare.metricHeader')}</th>
                {entries.map(e => <th scope="col" key={e.id} className="sticky top-0 z-10 bg-muted p-2">{journalLabel(e, entries.some(other => other.id !== e.id && journalLabel(other, false, locale).toUpperCase() === journalLabel(e, false, locale).toUpperCase()), locale)}</th>)}
              </tr></thead>
              <tbody>{rows.map((row, rowIndex) => {
                const cells = columns.map(col => col[rowIndex])
                const values = cells.map(c => c.value === '' ? null : c.value ?? null)
                const differs = new Set(values).size > 1
                if (values.every(value => value === null) || (!differs && onlyDifferences)) return null
                const nums = cells.map(c => c.numeric ?? null)
                const validNums = nums.filter((n): n is number => n !== null && !Number.isNaN(n))
                const best = row.higherIsBetter != null && differs && validNums.length >= 2
                  ? (row.higherIsBetter ? Math.max(...validNums) : Math.min(...validNums))
                  : null
                return <tr key={row.key} className={differs ? 'bg-primary/5' : ''}>
                  <th scope="row" className={`sticky left-0 border-t bg-card p-2 text-xs ${differs ? 'text-primary' : 'text-muted-foreground'}`}>{row.label}</th>
                  {cells.map((cell, i) => {
                    const value = values[i]
                    const isBest = best !== null && nums[i] === best
                    return <td key={ids[i]} data-best={isBest || undefined} className={`max-w-72 border-t p-2 align-top tabular-nums ${isBest ? 'bg-primary/10 font-semibold text-primary' : ''}`}>
                      {cell.render ?? (value ?? '—')}
                    </td>
                  })}
                </tr>
              })}</tbody>
            </table>
          </div>}
    </DialogContent>
  </Dialog>
}
