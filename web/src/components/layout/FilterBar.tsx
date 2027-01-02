import { AdvancedFilters } from './AdvancedFilters'
import { advancedLabels } from '@/lib/advanced'
import { useMutation } from '@tanstack/react-query'
import { downloadFavorites } from '@/api/client'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { History, Search, ArrowUpDown, ArrowDown, Settings2, SlidersHorizontal, ChevronDown, X } from 'lucide-react'
import { useTags } from '@/hooks/use-tags'
import { FilterChip } from '@/components/shared/FilterChip'
import { SUBMISSION_STATUSES, DOMAINS, LEVELS, ZONES, SORT_OPTIONS } from '@/lib/constants'
import type { FilterState } from '@/api/types'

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
  const download = useMutation({ mutationFn: () => downloadFavorites(deviceId) })
  const isJournal = filter.type === 'journal'
  const showCCFFilters = !isJournal || filter.catalog !== 'non_ccf'
  const { data: tags } = useTags(deviceId, filter.favOnly)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilterCount = filter.domains.length + filter.levels.length + filter.casZones.length + filter.wosZones.length + Number(filter.topOnly)
    + (filter.favOnly ? 0 : Number(filter.hasNote) + Number(Boolean(filter.status)))

  const [advancedOpen, setAdvancedOpen] = useState(false)
  const advanced = advancedLabels(filter.advanced)
  const selected = [
    ...advanced.map(({ label, keys }) => ({ label, clear: () => {
      const next = { ...filter.advanced }
      for (const key of keys) delete next[key]
      onFilterChange({ advanced: next, page: 1 })
    } })),
    ...filter.domains.map(value => ({ label: DOMAINS.find(d => d.key === value)?.label || value, clear: () => onFilterChange({ domains: filter.domains.filter(d => d !== value), page: 1 }) })),
    ...filter.levels.map(value => ({ label: `CCF ${value}`, clear: () => onFilterChange({ levels: filter.levels.filter(d => d !== value), page: 1 }) })),
    ...filter.casZones.map(value => ({ label: `中科院 ${value}`, clear: () => onFilterChange({ casZones: filter.casZones.filter(d => d !== value), page: 1 }) })),
    ...filter.wosZones.map(value => ({ label: `JCR ${value}`, clear: () => onFilterChange({ wosZones: filter.wosZones.filter(d => d !== value), page: 1 }) })),
    ...(filter.topOnly ? [{ label: '中科院 TOP', clear: () => onFilterChange({ topOnly: false, page: 1 }) }] : []),
    ...(filter.catalog !== 'all' ? [{ label: filter.catalog === 'ccf' ? 'CCF 目录' : 'Non-CCF 目录', clear: () => onFilterChange({ catalog: 'all', page: 1 }) }] : []),
    ...(filter.status ? [{ label: filter.status === 'any' ? '有投稿记录' : filter.status, clear: () => onFilterChange({ status: '', page: 1 }) }] : []),
    ...(filter.hasNote ? [{ label: '有备注', clear: () => onFilterChange({ hasNote: false, page: 1 }) }] : []),
    ...(filter.tag && filter.favOnly ? [{ label: `标签：${filter.tag}`, clear: () => onFilterChange({ tag: '', page: 1 }) }] : []),
  ]

  const personalFilters = (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-semibold text-muted-foreground">个人</span>
      {isJournal && <select aria-label="筛选投稿状态" className="min-h-11 rounded-md border bg-background px-2 text-xs sm:min-h-8"
        value={filter.status} onChange={e => onFilterChange({ status: e.target.value, page: 1 })}>
        <option value="">投稿状态不限</option>
        <option value="any">有投稿记录</option>
        {SUBMISSION_STATUSES.map(status => <option key={status}>{status}</option>)}
      </select>}
      <FilterChip label="有备注" active={filter.hasNote} onClick={() => onFilterChange({ hasNote: !filter.hasNote, page: 1 })} />
    </div>
  )

  return (
    <div className="filter-surface border-b">
      <div className="@container max-w-7xl mx-auto px-4 sm:px-6 py-3 space-y-2.5">
        {/* Type tabs + domain/level/zone chips in one row */}
        <div className="flex flex-wrap gap-x-5 gap-y-2 items-center">
          {/* Type toggle */}
          <div className="flex rounded-lg border p-0.5 bg-muted/50">
            <button
              aria-pressed={filter.type === 'journal'}
              className={`min-h-11 px-4 py-2 text-sm sm:min-h-0 sm:py-1.5 sm:text-xs font-semibold rounded-md transition-all ${
                filter.type === 'journal'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => {
                const updates: Partial<FilterState> = { type: 'journal', page: 1 }
                onFilterChange(updates)
              }}
            >
              期刊
            </button>
            <button
              aria-pressed={filter.type === 'conference'}
              className={`min-h-11 px-4 py-2 text-sm sm:min-h-0 sm:py-1.5 sm:text-xs font-semibold rounded-md transition-all ${
                filter.type === 'conference'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => {
                setAdvancedOpen(false)
                onFilterChange({ type: 'conference', status: '', advanced: {}, catalog: 'all', page: 1, casZones: [], wosZones: [], topOnly: false, sort: '' })
              }}
            >
              会议
            </button>
          </div>

          {isJournal && (
            <div className="order-3 flex w-full flex-wrap items-center gap-1.5 sm:order-none sm:w-auto">
              <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">目录</span>
              {([
                ['all', '全部'],
                ['ccf', 'CCF'],
                ['non_ccf', 'Non-CCF'],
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
            筛选条件{activeFilterCount > 0 && <span className="rounded bg-primary/10 px-1 text-primary">{activeFilterCount}</span>}
            <ChevronDown className={`h-3 w-3 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />
          </button>

          <div id="entry-filters" className={`${filtersOpen ? 'flex' : 'hidden'} order-4 w-full flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-border/60 pt-3 sm:flex`}>
            {/* Domain chips */}
            {showCCFFilters && <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">领域</span>
              {DOMAINS.map(d => (
                <FilterChip
                  key={d.key}
                  label={d.label}
                  active={filter.domains.includes(d.key)}
                  onClick={() => {
                    const domains = filter.domains.includes(d.key)
                      ? filter.domains.filter(x => x !== d.key)
                      : [...filter.domains, d.key]
                    onFilterChange({ domains, page: 1 })
                  }}
                />
              ))}
            </div>}

            {/* Level chips */}
            {showCCFFilters && <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">等级</span>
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

            {/* CAS zone chips + TOP filter */}
            {isJournal && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">中科院大类</span>
                {ZONES.map(z => (
                  <FilterChip
                    key={z.key}
                    label={z.label}
                    active={filter.casZones.includes(z.key)}
                    onClick={() => {
                      const casZones = filter.casZones.includes(z.key)
                        ? filter.casZones.filter(x => x !== z.key)
                        : [...filter.casZones, z.key]
                      onFilterChange({ casZones, page: 1 })
                    }}
                  />
                ))}
                <span className="mx-1 text-muted-foreground/30">|</span>
                <FilterChip
                  label="中科院 TOP"
                  active={filter.topOnly}
                  onClick={() => onFilterChange({ topOnly: !filter.topOnly, page: 1 })}
                />
              </div>
            )}

            {isJournal && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">{filter.advanced.subject ? '学科 JCR' : '最高 JCR'}</span>
                {ZONES.map(z => (
                  <FilterChip
                    key={z.key}
                    label={z.label}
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
            {!filter.favOnly && personalFilters}
          </div>
        </div>

        {isJournal && filter.catalog === 'non_ccf' && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            收录中科院计算机科学大类 1–3 区的 Non-CCF 期刊。
          </p>
        )}

        {/* Search + Sort */}
        <div className={`items-center gap-2 ${isJournal ? 'grid grid-cols-[auto_auto_minmax(0,1fr)_auto] @max-[17.5rem]:grid-cols-[auto_minmax(0,1fr)_auto] sm:flex' : 'flex'}`}>
          <div className="relative col-span-full min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder={isJournal ? '刊名、简称、ISSN、出版商' : '会议名、简称、主办方'}
              aria-label={isJournal ? '搜索名称、简称、ISSN、出版社' : '搜索会议名、简称、主办方'}
              className={`h-11 pl-9 text-base placeholder:text-sm sm:h-9 sm:text-sm ${filter.query ? 'pr-11' : 'pr-3'}`}
              value={filter.query}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onSearchChange(e.target.value)}
            />
            {filter.query && <button aria-label="清除搜索" onClick={() => onSearchChange('')} className="absolute right-0 top-0 inline-flex h-full w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>}
          </div>
          <Button variant="outline" size="icon" aria-label="筛选方案与历史" title="筛选方案与历史" onClick={onLibrary} className="size-11 sm:size-9">
            <History className="size-4" />
          </Button>
          {isJournal && (
            <>
              <Button variant="outline" aria-controls="advanced" aria-expanded={advancedOpen} className="h-11 px-2 text-xs @max-[17.5rem]:col-span-2 sm:h-9" onClick={() => setAdvancedOpen(!advancedOpen)}>
                高级筛选{advanced.length > 0 && ' · ' + advanced.length}
              </Button>
              <Select
                value={filter.sort || '_default'}
                onValueChange={(v: string) => onFilterChange({ sort: v === '_default' ? '' : v, page: 1 })}
              >
                <SelectTrigger aria-label="排序方式" className="w-full min-w-0 gap-1 px-1.5 text-xs data-[size=default]:h-11 @max-[17.5rem]:col-span-2 sm:w-36 sm:px-3 sm:text-sm sm:data-[size=default]:h-9">
                  <SelectValue placeholder="排序" />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map(o => (
                    <SelectItem key={o.value || '_default'} value={o.value || '_default'} className="text-xs">
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0 sm:h-9 sm:w-9"
                aria-label={filter.order === 'desc' ? '当前降序，切换升序' : '当前升序，切换降序'}
                disabled={!filter.sort}
                title={!filter.sort ? '选择排序指标后可切换升降序' : undefined}
                onClick={() => onFilterChange({ order: filter.order === 'desc' ? 'asc' : 'desc', page: 1 })}
              >
                {filter.sort
                  ? <ArrowDown aria-hidden="true" className={`size-4 ${filter.order === 'asc' ? 'rotate-180' : ''} transition-transform`} />
                  : <ArrowUpDown aria-hidden="true" className="size-4" />}
              </Button>
            </>
          )}
        </div>

        {isJournal && advancedOpen && <AdvancedFilters key={JSON.stringify(filter.advanced)} value={filter.advanced} apply={next => {
          onFilterChange({ advanced: next, page: 1 })
          setAdvancedOpen(false)
        }} />}

        {(selected.length > 0 || filter.query) && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-2.5" aria-label="已选筛选条件">
            {filter.query.trim() && <FilterChip label="仅匹配简称" active={filter.abbrOnly} onClick={() => onFilterChange({ abbrOnly: !filter.abbrOnly, page: 1 })} />}
            {selected.map(item => <button key={item.label} onClick={item.clear} aria-label={`移除${item.label}`} className="inline-flex min-h-11 sm:min-h-9 max-w-full items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs text-primary hover:bg-primary/15"><span className="min-w-0 [overflow-wrap:anywhere]">{item.label}</span><X className="h-3 w-3 shrink-0" /></button>)}
            <Button variant="ghost" size="sm" onClick={onReset} className="min-h-11 sm:min-h-9 text-xs text-muted-foreground">清除全部</Button>
          </div>
        )}

        {/* Tag filter - only in favOnly mode */}
        {filter.favOnly && (
          <div className="flex flex-wrap items-center gap-1.5">
            {personalFilters}
            <span className="text-xs text-muted-foreground font-semibold tracking-wider uppercase shrink-0">标签</span>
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
                清除筛选
              </button>
            )}
            <span className="mx-1 text-muted-foreground/30">|</span>
            <button
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              onClick={onManageTags}
            >
              <Settings2 className="h-3 w-3" />
              管理标签
            </button>
            <Button variant="outline" size="sm" className="ml-auto min-h-11 text-xs sm:min-h-9"
              disabled={download.isPending} onClick={() => download.mutate()}>
              {download.isPending ? '导出中…' : '导出全部收藏 Excel'}
            </Button>
            {download.isError && <span role="alert" className="text-xs text-destructive">导出失败，请重试</span>}
          </div>
        )}
      </div>
    </div>
  )
}
