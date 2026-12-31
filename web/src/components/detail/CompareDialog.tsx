import { entryRef } from '@/lib/entry-ref'
import { readHistory, writeHistory, type ComparisonChoice, type SavedComparison } from '@/lib/catalog-history'
import { useQueries } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { fetchEntryDetail } from '@/api/entries'
import { ApiError } from '@/api/client'
import type { Entry } from '@/api/types'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { RequestError } from '@/components/shared/RequestError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { downloadBlob } from '@/lib/download'
import { catalogLabel, ccfRelations, isHistorical } from '@/lib/ccf'
import { ABBREVIATION_SOURCES } from '@/lib/constants'
import { acceptance, casSubjectZones, casYear, formatDataDate, impactReview, journalIndexes, journalLabel, latestCAS, oaLabel, parseCAS, subjectQuartiles } from '@/lib/journal'
import { wosStatusLabel } from '@/lib/wos'

function metrics(entry: Entry, subject?: string, casSubject?: string) {
  const cas = latestCAS(entry)
  const xinrui = parseCAS(entry.xinrui)
  const rates = acceptance(entry.acceptance_rate)
  const review = impactReview(entry)
  return {
    '全称': entry.ccf_full || entry.name,
    'CCF 目录标注': entry.is_ccf ? entry.ccf_abbr : null,
    '简称来源': entry.journal_abbr_source ? ABBREVIATION_SOURCES[entry.journal_abbr_source] : null,
    'CCF': ccfRelations(entry).map(r => r.domain + ' ' + r.level).join('、') || catalogLabel(entry),
    '中科院大类': cas?.bigZone && [cas.bigZone, cas.isTop && 'TOP', casYear(entry)].filter(Boolean).join(' · '),
    '所选小类分区': casSubjectZones(entry, casSubject),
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
  const ids = choices.map(choice => choice.id)
  const [onlyDifferences, setOnlyDifferences] = useState(saved?.onlyDifferences ?? false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const previousFocus = useRef<HTMLElement | null>(null)
  const queries = useQueries({ queries: ids.map(id => ({
    queryKey: ['entry', id, deviceId],
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchEntryDetail(id, deviceId, signal),
    refetchOnMount: saved ? 'always' as const : true,
  })) })
  const failures = queries.filter(query => query.isError)
  const missing = choices.filter((_, index) => {
    const error = queries[index].error
    return error instanceof ApiError && error.status === 404
  })
  const entries = queries.flatMap(q => q.data?.entry ? [q.data.entry] : [])
  const loading = queries.some(q => q.isPending || (saved && q.isFetching))
  const mismatched = !loading && (entries.length !== choices.length || new Set(entries.map(entry => entry.id)).size !== entries.length ||
    entries.some((entry, index) => entry.type !== 'journal' || (typeof ids[index] === 'number' &&
      choices[index].title !== (entry.ccf_full || entry.name || choices[index].name))))
  const ready = !loading && !mismatched && !failures.length
  const columns = entries.map(entry => metrics(entry, subject, casSubject))
  const labels = Object.keys(columns[0] ?? {}) as (keyof ReturnType<typeof metrics>)[]
  const names = entries.map(entry => {
    const duplicate = entries.some(other => other.id !== entry.id &&
      journalLabel(other, false).toUpperCase() === journalLabel(entry, false).toUpperCase())
    const name = journalLabel(entry, duplicate)
    return isHistorical(entry) ? name + ' · 历史条目' : name
  })
  const rows = labels.flatMap(label => {
    const values = columns.map(col => col[label] === '' ? null : col[label] ?? null)
    const differs = new Set(values).size > 1
    return values.every(value => value === null) || (!differs && onlyDifferences) ? [] : [{ label, values, differs }]
  })

  function save() {
    const label = name.trim()
    if (!ready || !label) return
    const data = readHistory(historyKey)
    if (data.comparisons.some(item => item.name === label)) {
      setError('已有同名对比组合，请换个名称。')
      return
    }
    const refs = entries.map((entry, i) => ({
      id: entryRef(entry), name: names[i], title: entry.ccf_full || entry.name || names[i],
    }))
    data.comparisons.unshift({ name: label, choices: refs, subject, casSubject, onlyDifferences })
    if (!writeHistory(historyKey, data)) {
      setError('无法保存，请检查浏览器的本地存储设置。')
      return
    }
    setConfirmation(`「${label}」已存入本机的「筛选方案与历史」。`)
    setName('')
    setEditing(false)
  }

  function exportComparison() {
    const table = [
      ['指标', ...names],
      ...(subject ? [['所选 JIF 学科', ...names.map(() => subject)]] : []),
      ...(casSubject ? [['所选中科院小类', ...names.map(() => casSubject)]] : []),
      ...rows.map(row => [row.label, ...row.values]),
    ]
    const csv = table.map(row => row.map(csvCell).join(',')).join('\r\n')
    downloadBlob(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'ccf-comparison.csv')
  }

  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent aria-describedby={undefined} className="flex max-h-[90dvh] min-w-0 flex-col gap-3 overflow-y-auto p-3 sm:max-w-6xl sm:p-6"
      onOpenAutoFocus={() => { previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null }}
      onCloseAutoFocus={event => {
        if (!previousFocus.current?.isConnected) return
        event.preventDefault()
        previousFocus.current.focus({ preventScroll: true })
      }}>
      <div className="flex min-h-9 items-center gap-3 pr-10">
        <DialogTitle className="min-w-0 [overflow-wrap:anywhere]">{saved ? saved.name : '期刊对比'}</DialogTitle>
        {!saved && <Button size="sm" variant="outline" className="text-xs" disabled={!ready} aria-expanded={editing}
          onClick={() => { setEditing(!editing); setError(''); setConfirmation('') }}>{editing ? '取消' : '保存组合'}</Button>}
      </div>
      {editing && <form className="space-y-2" onSubmit={event => { event.preventDefault(); save() }}>
        <div className="flex gap-2">
          <Input autoFocus maxLength={40} value={name} aria-label="对比组合名称" placeholder="对比组合名称"
            onChange={event => { setName(event.target.value); setError('') }} />
          <Button type="submit" disabled={!ready || !name.trim()}>保存</Button>
        </div>
        <p className="text-xs text-muted-foreground">保存在本机，打开时读取最新指标。</p>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      </form>}
      {confirmation && <p role="status" className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{confirmation}</p>}
      {subject && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">所选 JIF 学科 · {subject}</p>}
      {casSubject && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">所选中科院小类 · {casSubject}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={onlyDifferences} onChange={event => setOnlyDifferences(event.target.checked)} />只看差异</label>
        <Button variant="outline" size="sm" className="min-h-10 text-xs" onClick={exportComparison}
          disabled={!ready || !rows.length}>导出对比 CSV</Button>
      </div>
      {missing.length > 0 ? <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
        当前目录中找不到 {missing.map(item => item.name).join('、')}，请重新选择期刊。
      </p> :
        failures.length > 0 ? <RequestError onRetry={() => failures.forEach(query => void query.refetch())} pending={failures.some(q => q.isFetching)} /> :
        loading ? <p role="status">正在获取期刊资料…</p> :
        mismatched ? <p role="alert" className="text-sm text-destructive">期刊记录已变更或重复。请按刊名或 ISSN 重新选择。</p> :
          <div className="min-h-28 overflow-auto rounded-md border" tabIndex={0}>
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
