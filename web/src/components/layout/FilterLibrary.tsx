import { useState } from 'react'
import { X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { readFilters, writeFilters } from '@/lib/filter-state'
import { readHistory, writeHistory, type CatalogHistory } from '@/lib/catalog-history'
import { useLocale } from '@/lib/locale-context'
import type { FilterState } from '@/api/types'

interface Props {
  historyKey: string
  filter: FilterState
  restore: (value: FilterState) => void
  search: (value: string) => void
  view: (id: number) => void
  close: () => void
}

export default function FilterLibrary({ historyKey, filter, restore, search, view, close }: Props) {
  const { t } = useLocale()
  const [data, setData] = useState(() => readHistory(historyKey))
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const save = (change: Partial<CatalogHistory>) => {
    const next = { ...readHistory(historyKey), ...change }
    if (!writeHistory(historyKey, next)) {
      setError(t('library.storageError'))
      return false
    }
    setData(next)
    setError('')
    return true
  }

  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent aria-describedby={undefined} className="min-w-0 grid-cols-1 gap-4 p-4 sm:p-6">
      <DialogTitle>{t('library.title')}</DialogTitle>
      <p className="text-xs text-muted-foreground">{t('library.hint')}</p>
      <form className="flex gap-2" onSubmit={event => {
        event.preventDefault()
        const label = name.trim()
        const { presets } = readHistory(historyKey)
        if (!label) return
        if (presets.some(item => item.name === label)) {
          setError(t('library.duplicateError'))
          return
        }
        const snapshot = writeFilters({ ...filter, page: 1 }, '')
        if (save({ presets: [{ name: label, search: snapshot }, ...presets] })) setName('')
      }}>
        <Input maxLength={40} value={name} aria-label={t('library.presetPlaceholder')} placeholder={t('library.presetPlaceholder')} onChange={e => setName(e.target.value)} />
        <Button type="submit" disabled={!name.trim()}>{t('library.saveCurrent')}</Button>
      </form>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <div className="divide-y">
        {data.presets.map(item => <div className="flex items-center gap-2" key={item.name}>
          <button className="min-h-11 min-w-0 flex-1 text-left text-sm font-medium hover:text-primary [overflow-wrap:anywhere]"
            onClick={() => { restore(readFilters(item.search)); close() }}>{item.name}</button>
          <Button variant="ghost" size="icon" aria-label={t('library.deletePreset', { name: item.name })} onClick={() => save({
            presets: readHistory(historyKey).presets.filter(p => p.name !== item.name),
          })}><X /></Button>
        </div>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="ui-checkbox" checked={!data.paused}
          onChange={event => save({ paused: !event.target.checked })} />{t('library.recordToggle')}</label>
        <Button variant="ghost" size="sm" onClick={() => save({ searches: [], viewed: [] })}>{t('library.clearHistory')}</Button>
      </div>
      {data.searches.length > 0 && <section>
        <h3 className="text-xs text-muted-foreground">{t('library.recentSearches')}</h3>
        <div className="mt-2 flex flex-wrap gap-2">{data.searches.map(term =>
          <button key={term} className="max-w-full rounded-md bg-muted px-2 py-2 text-xs hover:text-primary [overflow-wrap:anywhere]"
            onClick={() => { search(term); close() }}>{term}</button>)}</div>
      </section>}
      {data.viewed.length > 0 && <section>
        <h3 className="text-xs text-muted-foreground">{t('library.recentViewed')}</h3>
        {data.viewed.map(item => <button key={item.id} className="block w-full truncate py-2 text-left text-sm hover:text-primary"
          title={item.title} onClick={() => { close(); view(item.id) }}>{item.title}</button>)}
      </section>}
    </DialogContent>
  </Dialog>
}
