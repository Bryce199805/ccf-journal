import { entryRef } from '@/lib/entry-ref'
import { readChoices, type ComparisonChoice as Choice } from '@/lib/catalog-history'
import { lazy, Suspense, useContext, useEffect, useState, type ReactNode } from 'react'
import { GitCompareArrows, X } from 'lucide-react'
import { journalLabel } from '@/lib/journal'
import { useLocale } from '@/lib/locale-context'
import { ComparisonContext } from './comparison-context'
import type { EntryListItem } from '@/api/types'
import { Button } from '@/components/ui/button'

const CompareDialog = lazy(() => import('../detail/CompareDialog'))
function restoreChoices(key: string): Choice[] {
  try {
    return readChoices(JSON.parse(sessionStorage.getItem(key) || '[]'))
  } catch { return [] }
}

export function CompareButton({ entry, compact = false, className = '' }: { entry: EntryListItem; compact?: boolean; className?: string }) {
  const context = useContext(ComparisonContext)
  const { locale, t } = useLocale()
  if (!context) return null
  const name = journalLabel(entry, entry.ambiguous_abbr, locale)
  const id = entryRef(entry)
  const active = context.selected.find(item => item.id === id || item.id === entry.id)
  const full = !active && context.selected.length >= 4
  return (
    <button
      aria-pressed={!!active}
      disabled={full}
      data-active={active ? 'true' : undefined}
      aria-label={active ? t('compare.removeAria', { name }) : t('compare.addAria', { name })}
      title={full ? t('compare.fullTitle') : active ? t('compare.removeTitle') : t('compare.addTitle')}
      className={`inline-flex shrink-0 items-center gap-1 rounded-md text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:bg-primary/12 aria-pressed:text-primary disabled:opacity-50 ${compact ? 'min-h-7 px-1.5 mt-0.5' : 'min-h-11 px-1.5 sm:min-h-9'} ${className}`}
      onClick={event => {
        event.stopPropagation()
        context.toggle(active ?? { id, name, title: entry.ccf_full || entry.name || name })
      }}
    >
      <GitCompareArrows className={compact ? 'size-3.5' : 'size-4'} />
      {active ? t('compare.selected') : t('compare.action')}
    </button>
  )
}

interface ComparisonProps {
  deviceId: string
  historyKey: string
  visible: boolean
  subject?: string
  casSubject?: string
  children: ReactNode
}

export function Comparison({ deviceId, historyKey, visible, subject, casSubject, children }: ComparisonProps) {
  const { t } = useLocale()
  const storageKey = historyKey + ':comparison'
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

  return (
    <ComparisonContext value={{ selected, toggle }}>
      {children}
      {visible && selected.length > 0 && (
        <div className="h-24">
          <aside aria-label={t('compare.barAria')} className="fixed inset-x-0 bottom-0 z-30 pointer-events-none px-3 pb-3 sm:px-6 sm:pb-4">
            <div className="pointer-events-auto mx-auto flex max-w-4xl flex-wrap items-center gap-2 rounded-2xl border border-border/80 bg-card/90 px-3.5 py-2.5 shadow-xl backdrop-blur-xl supports-[backdrop-filter]:bg-card/82">
              <div className="flex min-w-0 basis-full gap-1.5 overflow-x-auto sm:flex-1 sm:basis-auto">
                {selected.map(item => (
                  <button
                    key={item.id}
                    title={item.title}
                    aria-label={t('compare.removeItemAria', { name: item.name })}
                    onClick={() => toggle(item)}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-primary/20 bg-primary/8 px-2.5 text-xs font-medium text-primary hover:bg-primary/15"
                  >
                    <span className="max-w-36 truncate">{item.name}</span>
                    <X className="size-3" />
                  </button>
                ))}
              </div>
              <span role="status" className="text-xs tabular-nums text-muted-foreground">
                {selected.length === 1 ? t('compare.needOneMore') : t('compare.selectedCount', { count: selected.length })}
              </span>
              <Button size="sm" variant="ghost" className="ml-auto sm:ml-0" onClick={() => setSelected([])}>{t('common.clear')}</Button>
              <Button size="sm" disabled={selected.length < 2} onClick={() => setOpen(true)}>{t('compare.start')}</Button>
            </div>
          </aside>
        </div>
      )}
      {visible && open && (
        <Suspense fallback={<p className="fixed bottom-24 left-4 rounded-md border bg-card p-2.5 text-xs shadow-md" role="status">{t('compare.loading')}</p>}>
          <CompareDialog subject={subject} casSubject={casSubject} choices={selected} historyKey={historyKey} deviceId={deviceId} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </ComparisonContext>
  )
}
