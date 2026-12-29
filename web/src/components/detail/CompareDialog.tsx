import { type EntryRef } from '@/lib/entry-ref'
import { useQueries } from '@tanstack/react-query'
import { useState } from 'react'
import { fetchEntryDetail } from '@/api/entries'
import type { Entry } from '@/api/types'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { RequestError } from '@/components/shared/RequestError'
import { Button } from '@/components/ui/button'
import { downloadBlob } from '@/lib/download'
import { ccfRelations } from '@/lib/ccf'
import { acceptance, casYear, formatDataDate, impactReview, journalIndexes, journalLabel, latestCAS, oaLabel, parseCAS, subjectQuartiles } from '@/lib/journal'
import { wosStatusLabel } from '@/lib/wos'

function metrics(entry: Entry, subject?: string) {
  const cas = latestCAS(entry)
  const xinrui = parseCAS(entry.xinrui)
  const rates = acceptance(entry.acceptance_rate)
  const review = impactReview(entry)
  return {
    '全称': entry.ccf_full || entry.name,
    'CCF': entry.is_ccf ? ccfRelations(entry).map(r => r.domain + ' ' + r.level).join('、') : 'Non-CCF',
    '中科院': cas?.bigZone && [cas.bigZone, cas.isTop && 'TOP', casYear(entry)].filter(Boolean).join(' · '),
    '新锐': xinrui?.bigZone && [xinrui.bigZone, xinrui.year].filter(Boolean).join(' · '),
    '所选学科 JCR': subjectQuartiles(entry, subject),
    '最高 JCR': entry.wos_zone ? 'Q' + entry.wos_zone.replace('区', '') : wosStatusLabel(entry.wos_status),
    '收录索引': journalIndexes(entry),
    '影响因子': entry.impact_factor,
    'IF 发布版': review ? `JCR ${review.edition}` : entry.impact_factor != null ? '待核对' : null,
    '上版 IF': review?.previous != null ? `${review.previous}（JCR ${review.edition - 1}）` : null,
    '5 年影响因子': entry.five_year_if,
    'CiteScore': entry.cite_score,
    'H-index': entry.h_index,
    '年发文量': entry.article_count,
    '自引率': entry.self_citation_rate,
    '开放获取': oaLabel(entry.is_oa),
    '审稿速度': entry.review_speed,
    '投稿难度': rates.difficulty,
    '经验录取率': rates.estimated,
    '出版方录取率': rates.official,
    '出版商': entry.publisher || entry.ccf_publisher,
    'ISSN': entry.issn,
    'eISSN': entry.eissn,
    '指标采集日期': formatDataDate(entry.last_scraped_at),
    'IF 核对日期': formatDataDate(review?.checkedAt),
    '中科院小类核对日期': formatDataDate(entry.partition_checked_at),
  }
}

function csvCell(value: string | number | null) {
  if (typeof value === 'number') return String(value)
  // Keep source text and user-selected subject names literal in spreadsheets.
  const text = value ?? ''
  const prefix = /^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text) ? "'" : ''
  return `"${prefix}${text.replaceAll('"', '""')}"`
}

export default function CompareDialog({ ids, deviceId, subject, onClose }: { ids: EntryRef[]; subject?: string; deviceId: string; onClose: () => void }) {
  const [onlyDifferences, setOnlyDifferences] = useState(false)
  const queries = useQueries({ queries: ids.map(id => ({
    queryKey: ['entry', id, deviceId],
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchEntryDetail(id, deviceId, signal),
  })) })
  const failures = queries.filter(query => query.isError)
  const entries = queries.flatMap(q => q.data?.entry ? [q.data.entry] : [])
  const columns = entries.map(entry => metrics(entry, subject))
  const labels = Object.keys(columns[0] ?? {}) as (keyof ReturnType<typeof metrics>)[]
  const names = entries.map(e => journalLabel(e, entries.some(other => other.id !== e.id &&
    journalLabel(other, false).toUpperCase() === journalLabel(e, false).toUpperCase())))
  const rows = labels.flatMap(label => {
    const values = columns.map(col => col[label] === '' ? null : col[label] ?? null)
    const differs = new Set(values).size > 1
    return values.every(value => value === null) || (!differs && onlyDifferences) ? [] : [{ label, values, differs }]
  })

  function exportComparison() {
    const table = [
      ['指标', ...names],
      ...(subject ? [['所选 JIF 学科', ...names.map(() => subject)]] : []),
      ...rows.map(row => [row.label, ...row.values]),
    ]
    const csv = table.map(row => row.map(csvCell).join(',')).join('\r\n')
    downloadBlob(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'ccf-comparison.csv')
  }

  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent aria-describedby={undefined} className="flex max-h-[90dvh] min-w-0 flex-col gap-3 overflow-hidden p-3 sm:max-w-6xl sm:p-6">
      <DialogTitle>期刊对比</DialogTitle>
      {subject && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">所选 JIF 学科 · {subject}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={onlyDifferences} onChange={event => setOnlyDifferences(event.target.checked)} />只看差异</label>
        <Button variant="outline" size="sm" className="min-h-10 text-xs" onClick={exportComparison}
          disabled={entries.length !== ids.length || failures.length > 0 || !rows.length}>导出对比 CSV</Button>
      </div>
      {failures.length > 0 ? <RequestError onRetry={() => failures.forEach(query => void query.refetch())} pending={failures.some(q => q.isFetching)} /> :
        entries.length !== ids.length ? <p role="status">正在获取期刊资料…</p> :
          <div className="min-h-0 overflow-auto rounded-md border" tabIndex={0}>
            <table className={`w-full table-fixed border-separate border-spacing-0 text-left text-xs [overflow-wrap:anywhere] sm:text-sm ${ids.length > 2 ? 'min-w-[42rem]' : ''}`}>
              <thead><tr>
                <th scope="col" className="sticky top-0 left-0 z-20 w-24 bg-muted p-2 sm:w-36">指标</th>
                {names.map((name, i) => <th scope="col" key={ids[i]} className="sticky top-0 z-10 bg-muted p-2">{name}</th>)}
              </tr></thead>
              <tbody>{rows.map(({label, values, differs}) => (
                <tr key={label} className={differs ? 'bg-primary/5' : ''}>
                  <th scope="row" className={`sticky left-0 border-t bg-card p-2 text-xs ${differs ? 'text-primary' : 'text-muted-foreground'}`}>{label}</th>
                  {values.map((value, i) => <td key={ids[i]} className="max-w-72 border-t p-2 align-top tabular-nums">{value ?? '—'}</td>)}
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={ids.length + 1} className="p-4 text-center text-muted-foreground">当前没有可显示的差异</td></tr>}
              </tbody>
            </table>
          </div>}
    </DialogContent>
  </Dialog>
}
