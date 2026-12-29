import { lazy, Suspense, useContext, useEffect, useState, type ReactNode } from 'react'
import { GitCompareArrows, X } from 'lucide-react'
import { journalLabel } from '@/lib/journal'
import { useLocale } from '@/lib/locale-context'
import type { EntryListItem } from '@/api/types'
import { Button } from '@/components/ui/button'
import { ComparisonContext, type CompareChoice } from './comparison-context'

const CompareDialog = lazy(() => import('../detail/CompareDialog'))

function restoreChoices(key: string): CompareChoice[] {
  try {
    const choices = JSON.parse(sessionStorage.getItem(key) || '[]')
    const seen = new Set<number>()
    return choices.filter((item: CompareChoice) => {
      if (!Number.isSafeInteger(item?.id) || item.id < 1 || seen.has(item.id) ||
          typeof item.name !== 'string' || typeof item.title !== 'string') return false
      seen.add(item.id)
      return true
    }).slice(0, 4)
  } catch { return [] }
}

export function CompareButton({ entry, compact = false, className = '' }: { entry: EntryListItem; compact?: boolean; className?: string }) {
  const context = useContext(ComparisonContext)
  const { locale, t } = useLocale()
  if (!context) return null
  const name = journalLabel(entry, entry.ambiguous_abbr, locale)
  const active = context.selected.some(item => item.id === entry.id)
  const full = !active && context.selected.length >= 4
  return <button aria-pressed={active} disabled={full} aria-label={active ? t('compare.removeAria', { name }) : t('compare.addAria', { name })}
    title={full ? t('compare.fullTitle') : active ? t('compare.removeTitle') : t('compare.addTitle')}
    className={`${compact
      ? 'inline-flex size-11 sm:size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:bg-primary/12 aria-pressed:text-primary disabled:opacity-50'
      : 'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:bg-primary/12 aria-pressed:text-primary disabled:opacity-50 sm:min-h-9'} ${className}`}
    onClick={event => { event.stopPropagation(); context.toggle({ id: entry.id, name, title: entry.ccf_full || entry.name || name }) }}>
    <GitCompareArrows className="size-4" />
    {compact ? <span className="sr-only">{active ? t('compare.selected') : t('compare.action')}</span> : (active ? t('compare.selected') : t('compare.action'))}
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
  const toggle = (choice: CompareChoice) => setSelected(prev => prev.some(item => item.id === choice.id)
    ? prev.filter(item => item.id !== choice.id) : [...prev, choice].slice(0, 4))

  return <ComparisonContext value={{ selected, toggle }}>
    {children}
    {visible && selected.length > 0 && <div className="h-24">
      <aside aria-label={t('compare.barAria')} className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[calc(100%-2rem)] sm:max-w-4xl z-30 rounded-2xl border border-primary/25 bg-card/90 backdrop-blur-xl px-3.5 py-2.5 shadow-xl supports-[backdrop-filter]:bg-card/82">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 basis-full gap-1.5 overflow-x-auto sm:flex-1">
            {selected.map(item => <button key={item.id} title={item.title} aria-label={t('compare.removeItemAria', { name: item.name })} onClick={() => toggle(item)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border bg-muted/70 px-2.5 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-accent">
              <span className="max-w-36 truncate">{item.name}</span><X className="size-3 text-muted-foreground" />
            </button>)}
          </div>
          <span role="status" className="text-xs tabular-nums text-muted-foreground">{selected.length === 1 ? t('compare.needOneMore') : t('compare.selectedCount', { count: selected.length })}</span>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected([])}>{t('common.clear')}</Button>
          <Button size="sm" disabled={selected.length < 2} onClick={() => setOpen(true)}>{t('compare.start')}</Button>
        </div>
      </aside>
    </div>}
    {visible && open && <Suspense fallback={<p className="fixed bottom-24 left-4 rounded-lg border bg-card px-3 py-2 text-xs shadow-lg" role="status">{t('compare.loading')}</p>}>
      <CompareDialog subject={subject} ids={selected.map(item => item.id)} deviceId={deviceId} onClose={() => setOpen(false)} />
    </Suspense>}
  </ComparisonContext>
}
