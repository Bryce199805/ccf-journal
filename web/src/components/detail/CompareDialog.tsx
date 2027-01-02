import { entryRef } from '@/lib/entry-ref'
import { readHistory, writeHistory, type ComparisonChoice, type SavedComparison } from '@/lib/catalog-history'
import { useQueries } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { fetchEntryDetail } from '@/api/entries'
import { ApiError } from '@/api/client'
import type { Entry } from '@/api/types'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { RequestError } from '@/components/shared/RequestError'
import { CompareSkeleton } from '@/components/shared/Skeletons'
import { LevelBadge, TopBadge, ZoneBadge } from '@/components/shared/ZoneBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { downloadBlob } from '@/lib/download'
import { catalogLabel, ccfRelations, isHistorical } from '@/lib/ccf'
import { casSubjectLabel, getAbbreviationSourceLabel } from '@/lib/advanced'
import { acceptance, casSubjectZones, casYear, formatDataDate, impactReview, journalIndexes, journalLabel, latestCAS, oaLabel, parseCAS, subjectQuartiles } from '@/lib/journal'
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

function metrics(entry: Entry, locale: Locale, subject?: string, casSubject?: string): MetricRow[] {
  const cas = latestCAS(entry)
  const xinrui = parseCAS(entry.xinrui)
  const rates = acceptance(entry.acceptance_rate, locale)
  const review = impactReview(entry)
  const sep = locale === 'en' ? '; ' : '、'
  const rels = entry.is_ccf ? ccfRelations(entry) : []
  const casSubZones = casSubjectZones(entry, casSubject, locale)
  const subjQ = subjectQuartiles(entry, subject, locale)
  const jcrQ = entry.wos_zone ? 'Q' + entry.wos_zone.replace(/^[Qq]/, '').replace('区', '') : ''
  const casYearVal = casYear(entry)
  const casValue = cas?.bigZone
    ? [formatZoneNumber(cas.bigZone, locale), cas.isTop && 'TOP', casYearVal].filter(Boolean).join(' · ')
    : null
  const xinValue = xinrui?.bigZone
    ? [formatZoneNumber(xinrui.bigZone, locale), xinrui.year].filter(Boolean).join(' · ')
    : null
  const ifEditionValue = review
    ? `JCR ${review.edition}`
    : entry.impact_factor != null
      ? translate(locale, 'detail.pendingVerify')
      : null
  const prevIFValue = review?.previous != null
    ? translate(locale, 'compare.prevIFValue', { value: review.previous, edition: review.edition - 1 })
    : null

  return [
    { key: 'fullTitle', label: translate(locale, 'compare.rowFullTitle'), value: formatFormerName(entry.ccf_full || entry.name, locale) },
    { key: 'ccfAbbr', label: translate(locale, 'compare.rowCCFAbbr'), value: entry.is_ccf ? entry.ccf_abbr : null },
    {
      key: 'abbrSource',
      label: translate(locale, 'compare.rowAbbrSource'),
      value: entry.journal_abbr_source ? getAbbreviationSourceLabel(entry.journal_abbr_source, locale) : null,
    },
    {
      key: 'ccf',
      label: translate(locale, 'compare.rowCCF'),
      value: entry.is_ccf
        ? rels.map(r => formatDomain(r.domain, locale) + ' ' + r.level).join(sep)
        : catalogLabel(entry, locale),
      render: entry.is_ccf ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {rels.map((r, idx) => (
            <span key={`${r.domain}-${idx}`} className="inline-flex flex-wrap items-center gap-1">
              {['A', 'B', 'C'].includes(r.level) && <LevelBadge level={r.level} label={`CCF ${r.level}`} />}
              <span className="text-xs text-muted-foreground">{formatDomain(r.domain, locale, locale === 'en')}</span>
            </span>
          ))}
        </div>
      ) : <Badge variant="outline" className="rounded-md text-xs">{catalogLabel(entry, locale)}</Badge>,
    },
    {
      key: 'casMajor',
      label: translate(locale, 'compare.rowCAS2025'),
      value: casValue,
      render: cas?.bigZone ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <ZoneBadge zone={cas.bigZone} variant="cas" />
          {cas.isTop && <TopBadge />}
          {casYearVal && <span className="text-xs text-muted-foreground">{casYearVal}</span>}
        </div>
      ) : undefined,
    },
    {
      key: 'casSub',
      label: translate(locale, 'compare.rowCASSub'),
      value: casSubZones || null,
      render: casSubZones ? <ZoneBadge zone={casSubZones} label={casSubZones} variant="cas" /> : undefined,
    },
    {
      key: 'xinrui',
      label: translate(locale, 'compare.rowXinrui2026'),
      value: xinValue,
      render: xinrui?.bigZone ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <ZoneBadge zone={xinrui.bigZone} variant="xinrui" />
          {xinrui.year && <span className="text-xs text-muted-foreground">{xinrui.year}</span>}
        </div>
      ) : undefined,
    },
    {
      key: 'subjectJcr',
      label: translate(locale, 'compare.rowSubjectJCR'),
      value: subjQ || null,
      render: subjQ ? <ZoneBadge zone={subjQ} label={subjQ} variant="jcr" /> : undefined,
    },
    {
      key: 'bestJcr',
      label: translate(locale, 'compare.rowBestJCR'),
      value: jcrQ || wosStatusLabel(entry.wos_status, locale) || null,
      render: jcrQ ? <ZoneBadge zone={jcrQ} label={jcrQ} variant="jcr" /> : undefined,
    },
    { key: 'index', label: translate(locale, 'compare.rowIndex'), value: journalIndexes(entry) || null },
    { key: 'if', label: translate(locale, 'compare.rowIF'), value: entry.impact_factor, numeric: entry.impact_factor, higherIsBetter: true },
    { key: 'ifEdition', label: translate(locale, 'compare.rowIFEdition'), value: ifEditionValue },
    { key: 'prevIf', label: translate(locale, 'compare.rowPrevIF'), value: prevIFValue },
    { key: 'fiveYearIf', label: translate(locale, 'compare.rowFiveYearIF'), value: entry.five_year_if, numeric: entry.five_year_if, higherIsBetter: true },
    { key: 'citeScore', label: translate(locale, 'compare.rowCiteScore'), value: entry.cite_score, numeric: entry.cite_score, higherIsBetter: true },
    { key: 'hIndex', label: translate(locale, 'compare.rowHIndex'), value: entry.h_index, numeric: entry.h_index, higherIsBetter: true },
    { key: 'articles', label: translate(locale, 'compare.rowArticles'), value: entry.article_count },
    { key: 'selfCite', label: translate(locale, 'compare.rowSelfCite'), value: entry.self_citation_rate, numeric: parsePercent(entry.self_citation_rate), higherIsBetter: false },
    { key: 'oa', label: translate(locale, 'compare.rowOA'), value: oaLabel(entry.is_oa, locale) || null },
    { key: 'reviewSpeed', label: translate(locale, 'compare.rowReviewSpeed'), value: formatReviewSpeed(entry.review_speed, locale) },
    { key: 'difficulty', label: translate(locale, 'compare.rowDifficulty'), value: rates.difficulty || null },
    { key: 'estimatedRate', label: translate(locale, 'compare.rowEstimatedRate'), value: rates.estimated || null },
    { key: 'officialRate', label: translate(locale, 'compare.rowOfficialRate'), value: rates.official || null },
    { key: 'publisher', label: translate(locale, 'compare.rowPublisher'), value: formatPublisher(entry.publisher || entry.ccf_publisher, locale) || null },
    { key: 'issn', label: 'ISSN', value: entry.issn },
    { key: 'eissn', label: 'eISSN', value: entry.eissn },
    { key: 'scrapedAt', label: translate(locale, 'compare.rowScrapedAt'), value: formatDataDate(entry.last_scraped_at) || null },
    { key: 'ifCheckedAt', label: translate(locale, 'compare.rowIFCheckedAt'), value: formatDataDate(review?.checkedAt) || null },
    { key: 'casCheckedAt', label: translate(locale, 'compare.rowCASCheckedAt'), value: formatDataDate(entry.partition_checked_at) || null },
  ]
}

function csvCell(value: string | number | null) {
  if (typeof value === 'number') return String(value)
  // Keep source text and user-selected subject names literal in spreadsheets.
  const text = value ?? ''
  const prefix = /^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text) ? "'" : ''
  return `"${prefix}${text.replaceAll('"', '""')}"`
}

interface Props {
  choices: ComparisonChoice[]
  subject?: string
  casSubject?: string
  deviceId: string
  historyKey: string
  saved?: SavedComparison
  onClose: () => void
}

export default function CompareDialog({ choices, deviceId, historyKey, subject, casSubject, saved, onClose }: Props) {
  const { locale, t } = useLocale()
  const ids = choices.map(choice => choice.id)
  const [onlyDifferences, setOnlyDifferences] = useState(saved?.onlyDifferences ?? false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const previousFocus = useRef<HTMLElement | null>(null)
  const queries = useQueries({
    queries: ids.map(id => ({
      queryKey: ['entry', id, deviceId],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchEntryDetail(id, deviceId, signal),
      refetchOnMount: saved ? 'always' as const : true,
    })),
  })
  const failures = queries.filter(query => query.isError)
  const missing = choices.filter((_, index) => {
    const err = queries[index].error
    return err instanceof ApiError && err.status === 404
  })
  const entries = queries.flatMap(q => q.data?.entry ? [q.data.entry] : [])
  const loading = queries.some(q => q.isPending || (saved && q.isFetching))
  const mismatched = !loading && (
    entries.length !== choices.length ||
    new Set(entries.map(entry => entry.id)).size !== entries.length ||
    entries.some((entry, index) => entry.type !== 'journal' || (typeof ids[index] === 'number' &&
      choices[index].title !== (entry.ccf_full || entry.name || choices[index].name)))
  )
  const ready = !loading && !mismatched && !failures.length
  const columns = entries.map(entry => metrics(entry, locale, subject, casSubject))
  const templateRows = columns[0] ?? []
  const names = entries.map(entry => {
    const duplicate = entries.some(other => other.id !== entry.id &&
      journalLabel(other, false, locale).toUpperCase() === journalLabel(entry, false, locale).toUpperCase())
    const label = journalLabel(entry, duplicate, locale)
    return isHistorical(entry) ? `${label} · ${t('common.historicalEntry')}` : label
  })

  const visibleRows = templateRows.flatMap((row, rowIndex) => {
    const cells = columns.map(col => col[rowIndex])
    const values = cells.map(c => c.value === '' ? null : c.value ?? null)
    const differs = new Set(values).size > 1
    if (values.every(value => value === null) || (!differs && onlyDifferences)) return []
    const nums = cells.map(c => c.numeric ?? null)
    const validNums = nums.filter((n): n is number => n !== null && !Number.isNaN(n))
    const best = row.higherIsBetter != null && differs && validNums.length >= 2
      ? (row.higherIsBetter ? Math.max(...validNums) : Math.min(...validNums))
      : null
    return [{ row, cells, values, differs, nums, best }]
  })

  function save() {
    const label = name.trim()
    if (!ready || !label) return
    const data = readHistory(historyKey)
    if (data.comparisons.some(item => item.name === label)) {
      setError(t('compare.duplicateSet'))
      return
    }
    const refs = entries.map((entry, i) => ({
      id: entryRef(entry), name: names[i], title: entry.ccf_full || entry.name || names[i],
    }))
    data.comparisons.unshift({ name: label, choices: refs, subject, casSubject, onlyDifferences })
    if (!writeHistory(historyKey, data)) {
      setError(t('library.storageError'))
      return
    }
    setConfirmation(t('compare.savedConfirm', { name: label }))
    setName('')
    setEditing(false)
  }

  function exportComparison() {
    const table = [
      [t('compare.metricHeader'), ...names],
      ...(subject ? [[t('compare.csvSubjectRow'), ...names.map(() => subject)]] : []),
      ...(casSubject ? [[t('compare.csvCasSubjectRow'), ...names.map(() => casSubject)]] : []),
      ...visibleRows.map(item => [item.row.label, ...item.values]),
    ]
    const csv = table.map(row => row.map(csvCell).join(',')).join('\r\n')
    downloadBlob(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'ccf-comparison.csv')
  }

  const sep = locale === 'en' ? ', ' : '、'

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[90dvh] min-w-0 flex-col gap-3 overflow-y-auto p-3 sm:max-w-6xl sm:p-6"
        onOpenAutoFocus={() => { previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null }}
        onCloseAutoFocus={event => {
          if (!previousFocus.current?.isConnected) return
          event.preventDefault()
          previousFocus.current.focus({ preventScroll: true })
        }}
      >
        <div className="flex min-h-9 items-center gap-3 pr-10">
          <DialogTitle className="min-w-0 [overflow-wrap:anywhere]">{saved ? saved.name : t('compare.dialogTitle')}</DialogTitle>
          {!saved && (
            <Button
              size="sm"
              variant="outline"
              className="text-xs"
              disabled={!ready}
              aria-expanded={editing}
              onClick={() => { setEditing(!editing); setError(''); setConfirmation('') }}
            >
              {editing ? t('common.cancel') : t('compare.saveSet')}
            </Button>
          )}
        </div>
        {editing && (
          <form className="space-y-2" onSubmit={event => { event.preventDefault(); save() }}>
            <div className="flex gap-2">
              <Input
                autoFocus
                maxLength={40}
                value={name}
                aria-label={t('compare.setNamePlaceholder')}
                placeholder={t('compare.setNamePlaceholder')}
                onChange={event => { setName(event.target.value); setError('') }}
              />
              <Button type="submit" disabled={!ready || !name.trim()}>{t('common.save')}</Button>
            </div>
            <p className="text-xs text-muted-foreground">{t('compare.setHint')}</p>
            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          </form>
        )}
        {confirmation && <p role="status" className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{confirmation}</p>}
        {subject && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{t('compare.selectedSubject', { subject })}</p>}
        {casSubject && (
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {t('compare.selectedCasSubject', { subject: casSubjectLabel(casSubject, locale) })}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="ui-checkbox" checked={onlyDifferences} onChange={event => setOnlyDifferences(event.target.checked)} />
            {t('compare.onlyDiff')}
          </label>
          <Button variant="outline" size="sm" className="min-h-10 text-xs" onClick={exportComparison} disabled={!ready || !visibleRows.length}>
            {t('compare.exportCsv')}
          </Button>
        </div>
        {missing.length > 0 ? (
          <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
            {t('compare.missingJournals', { names: missing.map(item => item.name).join(sep) })}
          </p>
        ) : failures.length > 0 ? (
          <RequestError onRetry={() => failures.forEach(query => void query.refetch())} pending={failures.some(q => q.isFetching)} />
        ) : loading ? (
          <CompareSkeleton label={t('compare.fetching')} />
        ) : mismatched ? (
          <p role="alert" className="text-sm text-destructive">{t('compare.mismatched')}</p>
        ) : (
          <div className="min-h-28 overflow-auto rounded-md border" tabIndex={0}>
            <table className={`w-full table-fixed border-separate border-spacing-0 text-left text-xs [overflow-wrap:anywhere] sm:text-sm ${ids.length > 2 ? 'min-w-[42rem]' : ''}`}>
              <thead>
                <tr>
                  <th scope="col" className="sticky top-0 left-0 z-20 w-24 bg-muted p-2 sm:w-36">{t('compare.metricHeader')}</th>
                  {names.map((colName, i) => <th scope="col" key={ids[i]} className="sticky top-0 z-10 bg-muted p-2">{colName}</th>)}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map(({ row, cells, values, differs, nums, best }) => (
                  <tr key={row.key} className={differs ? 'bg-primary/5' : ''}>
                    <th scope="row" className={`sticky left-0 border-t bg-card p-2 text-xs ${differs ? 'text-primary' : 'text-muted-foreground'}`}>{row.label}</th>
                    {cells.map((cell, i) => {
                      const value = values[i]
                      const isBest = best !== null && nums[i] === best
                      return (
                        <td
                          key={ids[i]}
                          data-best={isBest || undefined}
                          className={`max-w-72 border-t p-2 align-top tabular-nums ${isBest ? 'bg-primary/10 font-semibold text-primary' : ''}`}
                        >
                          {cell.render ?? (value ?? '—')}
                        </td>
                      )
                    })}
                  </tr>
                ))}
                {!visibleRows.length && (
                  <tr>
                    <td colSpan={ids.length + 1} className="p-4 text-center text-muted-foreground">{t('compare.noDiff')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
