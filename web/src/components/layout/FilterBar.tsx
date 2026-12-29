import { AdvancedFilters } from './AdvancedFilters'
import { advancedLabels } from '@/lib/advanced'
import { useMutation } from '@tanstack/react-query'
import { downloadFavorites } from '@/api/client'
import { useEffect, useRef, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { BookOpen, History, Presentation, Search, ArrowUpDown, Settings2, SlidersHorizontal, ChevronDown, X } from 'lucide-react'
import { useTags } from '@/hooks/use-tags'
import { FilterChip } from '@/components/shared/FilterChip'
import { SUBMISSION_STATUSES, DOMAINS, LEVELS, ZONES, SORT_OPTIONS } from '@/lib/constants'
import { useLocale } from '@/lib/locale-context'
import { formatDomain, formatSubmissionStatus, formatZoneNumber } from '@/lib/i18n-data'
import type { MessageKey } from '@/lib/i18n'
import type { FilterState } from '@/api/types'

const SORT_LABEL_KEYS: Record<string, MessageKey> = {
  '': 'filter.sortDefault',
  impact_factor: 'filter.sortIF',
  cite_score: 'filter.sortCS',
  h_index: 'filter.sortH',
  article_count: 'filter.sortArticles',
  letpub_score: 'filter.sortLetPub',
}

interface FilterBarProps {
  filter: FilterState
  onFilterChange: (updates: Partial<FilterState>) => void
  onSearchChange: (query: string) => void
  onLibrary: () => void
  onManageTags: () => void
  onReset: () => void
  deviceId: string
}

export function FilterBar({ filter, onFilterChange, onSearchChange, onLibrary, onManageTags, onReset, deviceId }: FilterBarProps) {
  const { locale, t } = useLocale()
  const download = useMutation({ mutationFn: () => downloadFavorites(deviceId, locale) })
  const isJournal = filter.type === 'journal'
  const showCCFFilters = !isJournal || filter.catalog !== 'non_ccf'
  const { data: tags } = useTags(deviceId, filter.favOnly)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const activeFilterCount = filter.domains.length + filter.levels.length + filter.casZones.length + filter.wosZones.length + Number(filter.topOnly)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      if (document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      searchInputRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const [advancedOpen, setAdvancedOpen] = useState(false)
  const advanced = advancedLabels(filter.advanced, locale)
  const selected = [
    ...advanced.map(({ label, keys }) => ({ label, clear: () => {
      const next = { ...filter.advanced }
      for (const key of keys) delete next[key]
      onFilterChange({ advanced: next, page: 1 })
    } })),
    ...filter.domains.map(value => ({ label: formatDomain(value, locale, true), clear: () => onFilterChange({ domains: filter.domains.filter(d => d !== value), page: 1 }) })),
    ...filter.levels.map(value => ({ label: `CCF ${value}`, clear: () => onFilterChange({ levels: filter.levels.filter(d => d !== value), page: 1 }) })),
    ...filter.casZones.map(value => ({ label: `${t('filter.cas')} ${formatZoneNumber(value, locale)}`, clear: () => onFilterChange({ casZones: filter.casZones.filter(z => z !== value), page: 1 }) })),
    ...filter.wosZones.map(value => ({ label: `JCR ${formatZoneNumber(value, locale)}`, clear: () => onFilterChange({ wosZones: filter.wosZones.filter(z => z !== value), page: 1 }) })),
    ...(filter.topOnly ? [{ label: t('filter.casTop'), clear: () => onFilterChange({ topOnly: false, page: 1 }) }] : []),
    ...(filter.catalog !== 'all' ? [{ label: filter.catalog === 'ccf' ? t('filter.catalogCCFChip') : t('filter.catalogNonCCFChip'), clear: () => onFilterChange({ catalog: 'all', page: 1 }) }] : []),
    ...(filter.status ? [{ label: formatSubmissionStatus(filter.status, locale), clear: () => onFilterChange({ status: '', page: 1 }) }] : []),
    ...(filter.tag && filter.favOnly ? [{ label: t('filter.tagChip', { tag: filter.tag }), clear: () => onFilterChange({ tag: '', page: 1 }) }] : []),
  ]

  return (
    <div className="filter-surface border-b">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 space-y-2.5">
        {/* Type tabs + domain/level/zone chips in one row */}
        <div className="flex flex-wrap gap-x-5 gap-y-2 items-center">
          {/* Type toggle */}
          <div className="flex rounded-xl border border-border/80 bg-muted/75 p-1">
            <button
              aria-pressed={filter.type === 'journal'}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 text-sm sm:min-h-0 sm:py-1 sm:text-xs font-semibold rounded-lg transition-all ${
                filter.type === 'journal'
                  ? 'bg-card text-primary shadow-xs ring-1 ring-border/50'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => {
                const updates: Partial<FilterState> = { type: 'journal', page: 1 }
                onFilterChange(updates)
              }}
            >
              <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{t('filter.journal')}</span>
            </button>
            <button
              aria-pressed={filter.type === 'conference'}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 text-sm sm:min-h-0 sm:py-1 sm:text-xs font-semibold rounded-lg transition-all ${
                filter.type === 'conference'
                  ? 'bg-card text-primary shadow-xs ring-1 ring-border/50'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => {
                setAdvancedOpen(false)
                onFilterChange({ type: 'conference', status: '', advanced: {}, catalog: 'all', page: 1, casZones: [], wosZones: [], topOnly: false, sort: '' })
              }}
            >
              <Presentation className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{t('filter.conference')}</span>
            </button>
          </div>

          {isJournal && (
            <div className="order-3 flex w-full flex-wrap items-center gap-1.5 sm:order-none sm:w-auto">
              <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">{t('filter.catalog')}</span>
              {([
                ['all', t('filter.catalogAll')],
                ['ccf', t('filter.catalogCCF')],
                ['non_ccf', t('filter.catalogNonCCF')],
              ] as const).map(([key, label]) => (
                <FilterChip
                  key={key}
                  label={label}
                  active={filter.catalog === key}
                  onClick={() => onFilterChange({
                    catalog: key,
                    domains: key === 'non_ccf' ? [] : filter.domains,
                    levels: key === 'non_ccf' ? [] : filter.levels,
                    page: 1,
                  })}
                />
              ))}
            </div>
          )}

          <button
            className="min-h-11 ml-auto inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium text-muted-foreground sm:hidden"
            onClick={() => setFiltersOpen(open => !open)}
            aria-expanded={filtersOpen}
            aria-controls="entry-filters"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t('filter.toggleFilters')}{activeFilterCount > 0 && <span className="rounded bg-primary/10 px-1 text-primary">{activeFilterCount}</span>}
            <ChevronDown className={`h-3 w-3 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />
          </button>

          <div id="entry-filters" className={`${filtersOpen ? 'flex' : 'hidden'} order-4 w-full flex-col gap-2.5 border-t border-border/60 pt-3 sm:flex sm:gap-2`}>
            {/* Row 1: Domain chips with aligned left label */}
            {showCCFFilters && <div className="flex flex-wrap items-start gap-x-2 gap-y-1.5 sm:flex-nowrap">
              <span className="pt-1.5 text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0 sm:w-14">{t('filter.domain')}</span>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {DOMAINS.map(d => (
                  <FilterChip
                    key={d.key}
                    label={formatDomain(d.key, locale, true)}
                    active={filter.domains.includes(d.key)}
                    onClick={() => {
                      const domains = filter.domains.includes(d.key)
                        ? filter.domains.filter(x => x !== d.key)
                        : [...filter.domains, d.key]
                      onFilterChange({ domains, page: 1 })
                    }}
                  />
                ))}
              </div>
            </div>}

            {/* Row 2: Tier, CAS + TOP, and JCR grouped with vertical dividers */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {showCCFFilters && <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0 sm:w-14">{t('filter.level')}</span>
                {LEVELS.map(l => (
                  <FilterChip
                    key={l.key}
                    label={l.label}
                    grade={l.key}
                    active={filter.levels.includes(l.key)}
                    onClick={() => {
                      const levels = filter.levels.includes(l.key)
                        ? filter.levels.filter(x => x !== l.key)
                        : [...filter.levels, l.key]
                      onFilterChange({ levels, page: 1 })
                    }}
                  />
                ))}
              </div>}

              {showCCFFilters && isJournal && <span className="hidden h-4 w-px bg-border lg:block" aria-hidden="true" />}

              {isJournal && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">{t('filter.cas')}</span>
                  {ZONES.map(z => (
                    <FilterChip
                      key={z.key}
                      label={formatZoneNumber(z.key, locale)}
                      active={filter.casZones.includes(z.key)}
                      onClick={() => {
                        const casZones = filter.casZones.includes(z.key)
                          ? filter.casZones.filter(x => x !== z.key)
                          : [...filter.casZones, z.key]
                        onFilterChange({ casZones, page: 1 })
                      }}
                    />
                  ))}
                  <span className="mx-0.5 text-muted-foreground/30" aria-hidden="true">|</span>
                  <FilterChip
                    label={t('filter.casTop')}
                    active={filter.topOnly}
                    onClick={() => onFilterChange({ topOnly: !filter.topOnly, page: 1 })}
                  />
                </div>
              )}

              {isJournal && <span className="hidden h-4 w-px bg-border lg:block" aria-hidden="true" />}

              {isJournal && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">{filter.advanced.subject ? t('filter.jcrSubject') : t('filter.jcrBest')}</span>
                  {ZONES.map(z => (
                    <FilterChip
                      key={z.key}
                      label={formatZoneNumber(z.key, locale)}
                      active={filter.wosZones.includes(z.key)}
                      onClick={() => {
                        const wosZones = filter.wosZones.includes(z.key)
                          ? filter.wosZones.filter(x => x !== z.key)
                          : [...filter.wosZones, z.key]
                        onFilterChange({ wosZones, page: 1 })
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {isJournal && filter.catalog === 'non_ccf' && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('filter.nonCCFHint')}
          </p>
        )}

        {/* Search + Sort */}
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative min-w-0 w-full sm:w-auto sm:flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              placeholder={t('filter.searchPlaceholder')}
              aria-label={t('filter.searchAria')}
              className="h-11 bg-card pl-9 pr-11 text-base shadow-xs sm:h-9 sm:text-sm"
              value={filter.query}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onSearchChange(e.target.value)}
            />
            {filter.query ? (
              <button aria-label={t('filter.clearSearch')} onClick={() => onSearchChange('')} className="absolute right-0 top-0 inline-flex h-full w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            ) : (
              <kbd aria-hidden="true" title={t('filter.shortcutHint')} className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 select-none items-center rounded border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-muted-foreground sm:inline-flex">/</kbd>
            )}
          </div>
          <Button variant="outline" size="icon" aria-label={t('filter.library')} title={t('filter.library')} onClick={onLibrary} className="size-11 sm:size-9">
            <History className="size-4" />
          </Button>
          {isJournal && (
            <>
              <Button variant="outline" aria-controls="advanced" aria-expanded={advancedOpen} className="h-11 px-2 text-xs sm:h-9" onClick={() => setAdvancedOpen(!advancedOpen)}>
                {t('filter.advanced')}{advanced.length > 0 && ' · ' + advanced.length}
              </Button>
              <Select
                value={filter.sort || '_default'}
                onValueChange={(v: string) => onFilterChange({ sort: v === '_default' ? '' : v, page: 1 })}
              >
                <SelectTrigger aria-label={t('filter.sortAria')} className="h-11 flex-1 text-sm sm:h-9 sm:w-36 sm:flex-none">
                  <SelectValue placeholder={t('filter.sortPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map(o => (
                    <SelectItem key={o.value || '_default'} value={o.value || '_default'} className="text-xs">
                      {t(SORT_LABEL_KEYS[o.value] || 'filter.sortDefault')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0 sm:h-9 sm:w-9"
                aria-label={filter.order === 'desc' ? t('filter.orderDesc') : t('filter.orderAsc')}
                disabled={!filter.sort}
                title={!filter.sort ? t('filter.orderDisabled') : undefined}
                onClick={() => onFilterChange({ order: filter.order === 'desc' ? 'asc' : 'desc', page: 1 })}
              >
                <ArrowUpDown className={`h-4 w-4 ${filter.order === 'asc' ? 'rotate-180' : ''} transition-transform`} />
              </Button>
            </>
          )}
        </div>

        {isJournal && advancedOpen && <AdvancedFilters key={JSON.stringify(filter.advanced)} value={filter.advanced} apply={next => {
          onFilterChange({ advanced: next, page: 1 })
          setAdvancedOpen(false)
        }} />}

        {(selected.length > 0 || filter.query) && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-2.5" aria-label={t('filter.selectedAria')}>
            {selected.map(item => <button key={item.label} onClick={item.clear} aria-label={t('filter.removePrefix', { label: item.label })} className="inline-flex min-h-11 sm:min-h-9 max-w-full items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs text-primary hover:bg-primary/15"><span className="min-w-0 [overflow-wrap:anywhere]">{item.label}</span><X className="h-3 w-3 shrink-0" /></button>)}
            <Button variant="ghost" size="sm" onClick={onReset} className="min-h-11 sm:min-h-9 text-xs text-muted-foreground">{t('filter.clearAll')}</Button>
          </div>
        )}

        {/* Tag filter - only in favOnly mode */}
        {filter.favOnly && (
          <div className="flex flex-wrap items-center gap-1.5">
            {isJournal && <select aria-label={t('filter.statusAria')} className="ui-select mr-2 min-h-11 pl-2.5 pr-8 text-xs sm:min-h-9"
              value={filter.status} onChange={e => onFilterChange({ status: e.target.value, page: 1 })}>
              <option value="">{t('filter.statusAll')}</option>
              {SUBMISSION_STATUSES.map(status => <option key={status} value={status}>{formatSubmissionStatus(status, locale)}</option>)}
            </select>}
            <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">{t('filter.tag')}</span>
            {tags?.map(tag => (
                <FilterChip
                  key={tag.name}
                  label={tag.name}
                  active={filter.tag === tag.name}
                  onClick={() => onFilterChange({ tag: filter.tag === tag.name ? '' : tag.name, page: 1 })}
                />
              ))}
            {filter.tag && (
              <button
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => onFilterChange({ tag: '', page: 1 })}
              >
                {t('filter.clearTag')}
              </button>
            )}
            <span className="mx-1 text-muted-foreground/30">|</span>
            <button
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              onClick={onManageTags}
            >
              <Settings2 className="h-3 w-3" />
              {t('filter.manageTags')}
            </button>
            <Button variant="outline" size="sm" className="ml-auto min-h-11 text-xs sm:min-h-9"
              disabled={download.isPending} onClick={() => download.mutate()}>
              {download.isPending ? t('filter.exporting') : t('filter.export')}
            </Button>
            {download.isError && <span role="alert" className="text-xs text-destructive">{t('filter.exportFailed')}</span>}
          </div>
        )}
      </div>
    </div>
  )
}
