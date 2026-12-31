import { type EntryRef } from '@/lib/entry-ref'
import { useState } from 'react'
import { X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { readFilters, writeFilters } from '@/lib/filter-state'
import { readHistory, writeHistory, type CatalogHistory, type SavedComparison } from '@/lib/catalog-history'
import CompareDialog from '@/components/detail/CompareDialog'
import type { FilterState } from '@/api/types'

interface Props {
  historyKey: string
  deviceId: string
  filter: FilterState
  restore: (value: FilterState) => void
  search: (value: string) => void
  view: (id: EntryRef) => void
  close: () => void
}

export default function FilterLibrary({ historyKey, deviceId, filter, restore, search, view, close }: Props) {
  const [data, setData] = useState(() => readHistory(historyKey))
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [comparison, setComparison] = useState<SavedComparison | null>(null)
  const save = (change: Partial<CatalogHistory>) => {
    const next = { ...readHistory(historyKey), ...change }
    if (!writeHistory(historyKey, next)) {
      setError('无法保存，请检查浏览器的本地存储设置。')
      return false
    }
    setData(next)
    setError('')
    return true
  }

  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent aria-describedby={undefined} className="min-w-0 grid-cols-1 gap-4 p-4 sm:p-6">
      <DialogTitle>筛选方案与历史</DialogTitle>
      <p className="text-xs text-muted-foreground">仅保存在此浏览器。恢复方案时，从结果第一页开始。</p>
      <form className="flex gap-2" onSubmit={event => {
        event.preventDefault()
        const label = name.trim()
        const { presets } = readHistory(historyKey)
        if (!label) return
        if (presets.some(item => item.name === label)) {
          setError('已有同名方案，请换个名称。')
          return
        }
        const snapshot = writeFilters({ ...filter, page: 1 }, '')
        if (save({ presets: [{ name: label, search: snapshot }, ...presets] })) setName('')
      }}>
        <Input maxLength={40} value={name} aria-label="方案名称" placeholder="方案名称" onChange={e => setName(e.target.value)} />
        <Button type="submit" disabled={!name.trim()}>保存当前筛选</Button>
      </form>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {data.presets.length > 0 && <div className="divide-y">
        {data.presets.map(item => <div className="flex items-center gap-2" key={item.name}>
          <button className="min-h-11 min-w-0 flex-1 text-left text-sm font-medium hover:text-primary [overflow-wrap:anywhere]"
            onClick={() => { restore(readFilters(item.search)); close() }}>{item.name}</button>
          <Button variant="ghost" size="icon" aria-label={`删除方案 ${item.name}`} onClick={() => save({
            presets: readHistory(historyKey).presets.filter(p => p.name !== item.name),
          })}><X /></Button>
        </div>)}
      </div>}
      {data.comparisons.length > 0 && <section className="space-y-1 border-t pt-3">
        <h3 className="text-sm font-medium">已保存的对比组合</h3>
        <div className="divide-y">{data.comparisons.map(item =>
          <div key={item.name} className="flex items-center gap-2">
            <button className="min-h-11 min-w-0 flex-1 space-y-1 py-2 text-left hover:text-primary"
              aria-label={`查看对比 ${item.name}`} aria-haspopup="dialog" onClick={() => setComparison(item)}>
              <span className="block text-sm font-medium [overflow-wrap:anywhere]">{item.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{item.choices.map(c => c.name).join('、')}</span>
              {item.subject && <span className="block truncate text-xs text-muted-foreground">{item.subject}</span>}
              {item.casSubject && <span className="block truncate text-xs text-muted-foreground">中科院小类 · {item.casSubject}</span>}
            </button>
            <Button variant="ghost" size="icon" className="size-11" aria-label={`删除对比 ${item.name}`} onClick={() => save({
              comparisons: readHistory(historyKey).comparisons.filter(c => c.name !== item.name),
            })}><X /></Button>
          </div>
        )}</div>
      </section>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={!data.paused}
          onChange={event => save({ paused: !event.target.checked })} />记录最近搜索和浏览</label>
        <Button variant="ghost" size="sm" onClick={() => save({ searches: [], viewed: [] })}>清空历史</Button>
      </div>
      {data.searches.length > 0 && <section>
        <h3 className="text-xs text-muted-foreground">最近搜索</h3>
        <div className="mt-2 flex flex-wrap gap-2">{data.searches.map(term =>
          <button key={term} className="max-w-full rounded-md bg-muted px-2 py-2 text-xs hover:text-primary [overflow-wrap:anywhere]"
            onClick={() => { search(term); close() }}>{term}</button>)}</div>
      </section>}
      {data.viewed.length > 0 && <section>
        <h3 className="text-xs text-muted-foreground">最近浏览的期刊</h3>
        {data.viewed.map(item => <button key={item.id} className="block w-full truncate py-2 text-left text-sm hover:text-primary"
          title={item.title} onClick={() => { close(); view(item.id) }}>{item.title}</button>)}
      </section>}
    </DialogContent>
    {comparison && <CompareDialog choices={comparison.choices} subject={comparison.subject} casSubject={comparison.casSubject} saved={comparison}
      historyKey={historyKey} deviceId={deviceId} onClose={() => setComparison(null)} />}
  </Dialog>
}
