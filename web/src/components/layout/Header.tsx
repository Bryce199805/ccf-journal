import { Button } from '@/components/ui/button'
import { lazy, Suspense, useState } from 'react'
import { Info, Star, User, LogOut } from 'lucide-react'
import { ThemePicker } from './ThemePicker'
import { useStats } from '@/hooks/use-stats'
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
  const isJournal = filter.type === 'journal'
  const [infoOpen, setInfoOpen] = useState(false)

  return (
    <header className="site-header relative sm:sticky sm:top-0 z-40 border-b bg-card/95 backdrop-blur-xl supports-[backdrop-filter]:bg-card/85">
      {stats?.catalog_stale && <p role="alert" className="border-b bg-muted px-4 py-2 text-center text-xs">
        本次目录更新失败，正在使用上一次成功导入的数据。
      </p>}
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 min-h-16 flex flex-wrap items-center justify-between gap-3 py-3 sm:flex-nowrap sm:py-2">
        <div className="flex min-w-0 items-center gap-3 pr-12 sm:pr-0">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold leading-tight tracking-tight"><span className="font-bold text-primary">CCF</span> 推荐目录</h1>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              {stats && Number.isInteger(stats.total_journals) && <span>{stats.total_journals} 期刊 / {stats.total_conferences} 会议</span>}
              {stats?.coverage && <button type="button" aria-haspopup="dialog" onClick={() => setInfoOpen(true)}
                className="inline-flex min-h-6 items-center gap-1 rounded text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                <Info aria-hidden="true" className="size-3.5" />数据说明
              </button>}
            </div>
            {isJournal && stats?.journal_catalog && /^https?:\/\//i.test(stats.journal_catalog.officialAnnouncement) && (
              <a href={stats.journal_catalog.officialAnnouncement} target="_blank" rel="noopener noreferrer"
                className="hidden sm:block text-xs text-muted-foreground hover:underline">
                期刊目录：CCF {stats.journal_catalog.edition} · {stats.journal_catalog.publishedAt} · {stats.ccf_journals} 本
              </a>
            )}
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-1 sm:w-auto sm:justify-end sm:gap-2">
          {isJournal && (
            <div className="flex rounded-lg border bg-muted/60 p-0.5">
              <Button
                variant={filter.layout === 'card' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-11 px-3 text-xs sm:h-8"
                onClick={() => onToggleLayout('card')}
                aria-label="卡片视图"
                aria-pressed={filter.layout === 'card'}
              >
                卡片
              </Button>
              <Button
                variant={filter.layout === 'table' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-11 px-3 text-xs sm:h-8"
                onClick={() => onToggleLayout('table')}
                aria-label="表格视图"
                aria-pressed={filter.layout === 'table'}
              >
                表格
              </Button>
            </div>
          )}
          {isAuthenticated ? (
            <div className="flex items-center gap-1.5">
              <span className="max-w-28 truncate text-xs text-muted-foreground hidden sm:inline">{username}</span>
              <Button variant="ghost" size="icon" className="size-11 sm:size-8" onClick={onLogout} aria-label="退出登录">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button variant="ghost" size="icon" className="size-11 sm:size-8" onClick={onLoginClick} aria-label="登录或注册">
              <User className="h-4 w-4" />
            </Button>
          )}
          <ThemePicker />
          <Button asChild variant="ghost" size="icon" className="absolute right-4 top-2 sm:static size-11 sm:size-8">
            <a
              href="https://github.com/Bryce199805/ccf-journal"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="查看 GitHub 仓库"
              title="GitHub 仓库"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 .7a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2.24c-3.22.7-3.9-1.37-3.9-1.37-.52-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.57-.3-5.27-1.29-5.27-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.47.11-3.05 0 0 .96-.31 3.16 1.18a10.9 10.9 0 0 1 5.75 0C17.04 5.2 18 5.5 18 5.5c.62 1.58.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.71 5.39-5.29 5.68.42.36.79 1.06.79 2.14v3.08c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .7Z" />
              </svg>
            </a>
          </Button>
          <Button
            variant={filter.favOnly ? 'default' : 'outline'}
            size="sm"
            className="h-11 gap-1.5 text-xs sm:h-8"
            onClick={onToggleFav}
            aria-pressed={filter.favOnly}
            aria-label="收藏"
          >
            <Star className="h-3.5 w-3.5" fill={filter.favOnly ? 'currentColor' : 'none'} />
            <span>收藏</span>
            {favCount > 0 && <span className="opacity-70">({favCount})</span>}
          </Button>
        </div>
      </div>
      {infoOpen && stats?.coverage && <Suspense fallback={null}><CatalogInfo stats={stats} onClose={() => setInfoOpen(false)} /></Suspense>}
    </header>
  )
}
