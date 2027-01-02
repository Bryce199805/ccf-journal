import { lazy, Suspense, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ArrowUpRight, Info, LayoutGrid, LogOut, Star, Table2, User } from 'lucide-react'
import { ThemePicker } from './ThemePicker'
import { LanguageSwitch } from './LanguageSwitch'
import { useStats } from '@/hooks/use-stats'
import { useLocale } from '@/lib/locale-context'
import { formatCatalogEdition } from '@/lib/i18n-data'
import { formatDataDate } from '@/lib/journal'
import type { FilterState } from '@/api/types'

const CatalogInfo = lazy(() => import('./CatalogInfo'))

interface HeaderProps {
  filter: FilterState
  favCount: number
  isAuthenticated: boolean
  username: string | null
  onToggleFav: () => void
  onToggleLayout: (layout: 'card' | 'table') => void
  onLoginClick: () => void
  onLogout: () => void
}

export function Header({ filter, favCount, isAuthenticated, username, onToggleFav, onToggleLayout, onLoginClick, onLogout }: HeaderProps) {
  const { data: stats } = useStats()
  const { locale, t } = useLocale()
  const isJournal = filter.type === 'journal'
  const [infoOpen, setInfoOpen] = useState(false)
  const dataUpdatedDate = formatDataDate(stats?.data_updated_at)

  return (
    <header className="site-header relative sm:sticky sm:top-0 z-40 border-b border-border/80 bg-card/95 backdrop-blur-xl supports-[backdrop-filter]:bg-card/88">
      {stats?.catalog_stale && (
        <p role="alert" className="border-b bg-muted px-4 py-2 text-center text-xs">
          {t('header.catalogStale')}
        </p>
      )}
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 min-h-14 flex flex-wrap items-center justify-between gap-3 py-2.5 sm:flex-nowrap sm:py-2.5">
        <div className="flex min-w-0 items-center gap-3 pr-12 sm:pr-0">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-lg sm:text-[1.15rem] font-semibold leading-none tracking-tight">
              <span className="inline-flex items-center rounded-md bg-primary/10 px-1.5 py-0.5 text-[0.9em] font-extrabold tracking-tight text-primary">CCF</span>
              <span className="truncate">{t('header.brandSuffix')}</span>
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] leading-none text-muted-foreground">
              {stats && Number.isInteger(stats.total_journals) && (
                <span className="inline-flex items-center rounded-full bg-muted/80 px-2 py-0.5 font-medium tabular-nums text-foreground/80">
                  {t('header.statsCounts', { journals: stats.total_journals, conferences: stats.total_conferences })}
                </span>
              )}
              {stats?.coverage && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setInfoOpen(true)}
                  className="inline-flex min-h-6 items-center gap-1 rounded-full px-2 py-0.5 font-medium text-primary underline-offset-4 hover:bg-primary/10 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Info aria-hidden="true" className="size-3" />{t('header.dataInfo')}
                </button>
              )}
              {isJournal && stats?.journal_catalog && /^https?:\/\//i.test(stats.journal_catalog.officialAnnouncement) && (
                <a
                  href={stats.journal_catalog.officialAnnouncement}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t('header.catalogBadgeTitle', {
                    edition: formatCatalogEdition(stats.journal_catalog.edition, locale),
                    publishedAt: stats.journal_catalog.publishedAt,
                    count: stats.ccf_journals,
                  })}
                  className="hidden sm:inline-flex items-center gap-0.5 rounded-full border border-primary/20 bg-primary/5 px-2 py-0.5 font-medium text-primary transition-colors hover:bg-primary/12"
                >
                  <span>{t('header.catalogBadge', { edition: formatCatalogEdition(stats.journal_catalog.edition, locale, true), count: stats.ccf_journals })}</span>
                  <ArrowUpRight className="size-2.5" aria-hidden="true" />
                </a>
              )}
              {dataUpdatedDate && (
                <span className="hidden lg:inline text-muted-foreground/80" title={t('header.dataUpdatedTitle', { raw: stats?.data_updated_at || '' })}>
                  {t('header.dataUpdated', { date: dataUpdatedDate })}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:justify-end sm:gap-2">
          {isJournal && (
            <div className="flex rounded-lg border border-border/80 bg-muted/75 p-0.5">
              <Button
                variant="ghost"
                size="sm"
                className={`h-11 gap-1.5 rounded-md px-2.5 text-xs sm:h-7 ${
                  filter.layout === 'card'
                    ? 'bg-card text-foreground shadow-xs hover:bg-card font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                onClick={() => onToggleLayout('card')}
                aria-label={t('header.cardViewAria')}
                aria-pressed={filter.layout === 'card'}
              >
                <LayoutGrid className="hidden size-3.5 md:inline" aria-hidden="true" />
                <span>{t('header.cardView')}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={`h-11 gap-1.5 rounded-md px-2.5 text-xs sm:h-7 ${
                  filter.layout === 'table'
                    ? 'bg-card text-foreground shadow-xs hover:bg-card font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                onClick={() => onToggleLayout('table')}
                aria-label={t('header.tableViewAria')}
                aria-pressed={filter.layout === 'table'}
              >
                <Table2 className="hidden size-3.5 md:inline" aria-hidden="true" />
                <span>{t('header.tableView')}</span>
              </Button>
            </div>
          )}
          <div className="flex items-center gap-0.5 sm:rounded-lg sm:border sm:border-border/75 sm:bg-muted/35 sm:p-0.5">
            {isAuthenticated ? (
              <div className="flex items-center gap-1">
                <span className="max-w-24 truncate pl-1.5 text-xs text-muted-foreground hidden sm:inline">{username}</span>
                <Button variant="ghost" size="icon" className="size-11 sm:size-7 rounded-md" onClick={onLogout} aria-label={t('header.logout')}>
                  <LogOut className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <Button variant="ghost" size="icon" className="size-11 sm:size-7 rounded-md" onClick={onLoginClick} aria-label={t('header.loginOrRegister')}>
                <User className="h-3.5 w-3.5" />
              </Button>
            )}
            <LanguageSwitch />
            <ThemePicker />
            <Button asChild variant="ghost" size="icon" className="absolute right-4 top-2.5 sm:static size-11 sm:size-7 rounded-md">
              <a
                href="https://github.com/Bryce199805/ccf-journal"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('header.githubAria')}
                title={t('header.githubTitle')}
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 .7a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2.24c-3.22.7-3.9-1.37-3.9-1.37-.52-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.57-.3-5.27-1.29-5.27-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.47.11-3.05 0 0 .96-.31 3.16 1.18a10.9 10.9 0 0 1 5.75 0C17.04 5.2 18 5.5 18 5.5c.62 1.58.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.71 5.39-5.29 5.68.42.36.79 1.06.79 2.14v3.08c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .7Z" />
                </svg>
              </a>
            </Button>
          </div>
          <Button
            variant={filter.favOnly ? 'default' : 'outline'}
            size="sm"
            className="h-11 gap-1.5 rounded-lg px-3 text-xs font-medium sm:h-8"
            onClick={onToggleFav}
            aria-pressed={filter.favOnly}
            aria-label={t('common.favorite')}
          >
            <Star className="h-3.5 w-3.5" fill={filter.favOnly ? 'currentColor' : 'none'} />
            <span>{t('common.favorite')}</span>
            {favCount > 0 && <span className="opacity-75 tabular-nums">({favCount})</span>}
          </Button>
        </div>
      </div>
      {infoOpen && stats?.coverage && (
        <Suspense fallback={null}>
          <CatalogInfo stats={stats} onClose={() => setInfoOpen(false)} />
        </Suspense>
      )}
    </header>
  )
}
