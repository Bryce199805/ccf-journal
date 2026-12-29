import { createContext, lazy, Suspense, useContext, useEffect, useState, type ReactNode } from 'react'
import { GitCompareArrows, X } from 'lucide-react'
import { journalLabel } from '@/lib/journal'
import { useLocale } from '@/lib/locale-context'
import type { EntryListItem } from '@/api/types'
import { Button } from '@/components/ui/button'

const CompareDialog = lazy(() => import('../detail/CompareDialog'))
type Choice = { id: number; name: string; title: string }

function restoreChoices(key: string): Choice[] {
  try {
    const choices = JSON.parse(sessionStorage.getItem(key) || '[]')
    const seen = new Set<number>()
    return choices.filter((item: Choice) => {
      if (!Number.isSafeInteger(item?.id) || item.id < 1 || seen.has(item.id) ||
          typeof item.name !== 'string' || typeof item.title !== 'string') return false
      seen.add(item.id)
      return true
    }).slice(0, 4)
  } catch { return [] }
}

const ComparisonContext = createContext<{ selected: Choice[]; toggle: (choice: Choice) => void } | null>(null)

export function CompareButton({ entry }: { entry: EntryListItem }) {
  const context = useContext(ComparisonContext)
  const { locale, t } = useLocale()
  if (!context) return null
  const name = journalLabel(entry, entry.ambiguous_abbr, locale)
  const active = context.selected.some(item => item.id === entry.id)
  const full = !active && context.selected.length >= 4
  return <button aria-pressed={active} disabled={full} aria-label={active ? t('compare.removeAria', { name }) : t('compare.addAria', { name })}
    title={full ? t('compare.fullTitle') : active ? t('compare.removeTitle') : t('compare.addTitle')}
    className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary disabled:opacity-50 sm:min-h-9"
    onClick={event => { event.stopPropagation(); context.toggle({ id: entry.id, name, title: entry.ccf_full || entry.name || name }) }}>
    <GitCompareArrows className="size-4" />{active ? t('compare.selected') : t('compare.action')}
  </button>
}

interface ComparisonProps {
  deviceId: string
  storageKey: string
  visible: boolean
  subject?: string
  children: ReactNode
}

export function Comparison({ deviceId, storageKey, visible, subject, children }: ComparisonProps) {
  const { t } = useLocale()
  const [selected, setSelected] = useState(() => restoreChoices(storageKey))
  useEffect(() => {
    try {
      if (selected.length) sessionStorage.setItem(storageKey, JSON.stringify(selected))
      else sessionStorage.removeItem(storageKey)
    } catch { /* Private browsing may only permit in-memory choices. */ }
  }, [selected, storageKey])
  const [open, setOpen] = useState(false)
  const toggle = (choice: Choice) => setSelected(prev => prev.some(item => item.id === choice.id)
    ? prev.filter(item => item.id !== choice.id) : [...prev, choice].slice(0, 4))

  return <ComparisonContext value={{ selected, toggle }}>
    {children}
    {visible && selected.length > 0 && <div className="h-24">
      <aside aria-label={t('compare.barAria')} className="fixed inset-x-0 bottom-0 z-30 border-t bg-card px-3 py-2 shadow-lg">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
          <div className="flex min-w-0 basis-full gap-2 overflow-x-auto sm:flex-1">
            {selected.map(item => <button key={item.id} title={item.title} aria-label={t('compare.removeItemAria', { name: item.name })} onClick={() => toggle(item)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md bg-muted px-2 text-xs">
              <span className="max-w-36 truncate">{item.name}</span><X className="size-3" />
            </button>)}
          </div>
          <span role="status" className="text-xs text-muted-foreground">{selected.length === 1 ? t('compare.needOneMore') : t('compare.selectedCount', { count: selected.length })}</span>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected([])}>{t('common.clear')}</Button>
          <Button size="sm" disabled={selected.length < 2} onClick={() => setOpen(true)}>{t('compare.start')}</Button>
        </div>
      </aside>
    </div>}
    {visible && open && <Suspense fallback={<p className="fixed bottom-24 left-4 rounded bg-card p-2" role="status">{t('compare.loading')}</p>}>
      <CompareDialog subject={subject} ids={selected.map(item => item.id)} deviceId={deviceId} onClose={() => setOpen(false)} />
    </Suspense>}
  </ComparisonContext>
}
