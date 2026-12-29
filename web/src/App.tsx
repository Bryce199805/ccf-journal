import { lazy, Suspense, useState, useRef, useCallback, useEffect } from 'react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { ApiError, SESSION_EXPIRED } from '@/api/client'
import { ThemeProvider } from '@/lib/theme-provider'
import { LocaleProvider } from '@/lib/locale-provider'
import { useLocale } from '@/lib/locale-context'
import { useDeviceId } from '@/hooks/use-device-id'
import { useDebounce } from '@/hooks/use-debounce'
import { useEntries } from '@/hooks/use-entries'
import { useFavorites } from '@/hooks/use-favorites'
import { OpenTagManager } from '@/hooks/use-tags'
import { useAuth } from '@/hooks/use-auth'
import { Header } from '@/components/layout/Header'
import { FilterBar } from '@/components/layout/FilterBar'
import { Comparison } from '@/components/entries/Comparison'
import { EntryList } from '@/components/entries/EntryList'
import { NoteScope } from '@/lib/note-drafts'
import { recordSearch } from '@/lib/catalog-history'
import { DEFAULT_FILTER } from '@/lib/filter-state'
import { useDetailNavigation } from '@/hooks/use-detail-navigation'
import { useFilterState } from '@/hooks/use-filter-state'
import type { FilterState } from '@/api/types'

const FilterLibrary = lazy(() => import('@/components/layout/FilterLibrary'))

const DetailDialog = lazy(() => import('@/components/detail/DetailDialog').then(module => ({ default: module.DetailDialog })))

const AuthDialog = lazy(() => import('@/components/auth/AuthDialog').then(module => ({ default: module.AuthDialog })))

const TagManager = lazy(() => import('@/components/tags/TagManager').then(module => ({ default: module.TagManager })))

function AppContent({ auth }: { auth: ReturnType<typeof useAuth> }) {
  const deviceId = useDeviceId()
  const { t } = useLocale()
  const queryClient = useQueryClient()
  const { user, isAuthenticated, login, register, logout } = auth
  const [libraryOpen, setLibraryOpen] = useState(false)
  const historyKey = user ? `ccf:library:user:${user.id}` : `ccf:library:guest:${deviceId}`
  const [filter, setFilter] = useFilterState()
  const { entryId, openEntry, closeEntry } = useDetailNavigation()
  const [authOpen, setAuthOpen] = useState(false)
  const [tagManagerOpen, setTagManagerOpen] = useState(false)
  const openTagManager = useCallback(() => setTagManagerOpen(true), [])

  useEffect(() => {
    const prompt = () => setAuthOpen(true)
    window.addEventListener(SESSION_EXPIRED, prompt)
    return () => window.removeEventListener(SESSION_EXPIRED, prompt)
  }, [])

  const pendingSearch = useRef('')
  const debouncedQuery = useDebounce(filter.query, 300)
  const filterWithDebounce = { ...filter, query: debouncedQuery }

  const { data, isLoading, isFetching, isPlaceholderData, isError, refetch } = useEntries(filterWithDebounce, deviceId)
  useEffect(() => {
    if (data?.page != null) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }
  }, [data?.page])
  useEffect(() => {
    if (!data || isPlaceholderData || isFetching || isError || data.page !== filter.page) return
    const lastPage = Math.max(1, data.total_pages)
    if (filter.page > lastPage) setFilter(prev => ({ ...prev, page: lastPage }), true)
  }, [data, filter.page, isPlaceholderData, isFetching, isError, setFilter])
  useEffect(() => {
    if (libraryOpen || pendingSearch.current !== debouncedQuery || !debouncedQuery.trim() || filter.query !== debouncedQuery || isFetching || isError || isPlaceholderData) return
    const timer = setTimeout(() => {
      pendingSearch.current = ''
      recordSearch(historyKey, debouncedQuery.trim())
    }, 650)
    return () => clearTimeout(timer)
  }, [debouncedQuery, filter.query, historyKey, isFetching, isError, isPlaceholderData, libraryOpen])
  const { data: favData } = useFavorites(deviceId)
  const favCount = favData?.entry_ids?.length ?? 0

  const updateFilter = useCallback((updates: Partial<FilterState>) => {
    setFilter(prev => ({ ...prev, ...updates }))
  }, [setFilter])

  const resetFilters = useCallback(() => {
    setFilter(prev => ({ ...DEFAULT_FILTER, type: prev.type, layout: prev.layout, favOnly: prev.favOnly }))
  }, [setFilter])

  const handleSearchChange = useCallback((query: string) => {
    pendingSearch.current = query
    setFilter(prev => ({ ...prev, query, page: 1 }), true)
  }, [setFilter])

  const handleLogin = useCallback(async (username: string, password: string) => {
    const response = await login(username, password, deviceId)
    if (user?.id === response.user.id) void queryClient.invalidateQueries()
    return response
  }, [login, deviceId, user, queryClient])

  return (
    <div className="min-h-screen bg-background">
      <Header
        filter={filter}
        favCount={favCount}
        isAuthenticated={isAuthenticated}
        username={user?.username ?? null}
        onToggleFav={() => updateFilter({ favOnly: !filter.favOnly, status: '', tag: '', page: 1 })}
        onToggleLayout={layout => updateFilter({ layout })}
        onLoginClick={() => setAuthOpen(true)}
        onLogout={logout}
      />
      {auth.expired && (
        <div role="alert" className="border-b bg-muted px-4 py-3 text-center text-sm">
          {t('app.sessionExpired')}{user ? t('app.sessionExpiredUser') : t('app.sessionExpiredGuest')}
          <button className="ml-2 font-medium text-primary underline" onClick={() => setAuthOpen(true)}>{t('app.relogin')}</button>
        </div>
      )}
      <FilterBar
        filter={filter}
        onFilterChange={updateFilter}
        onSearchChange={handleSearchChange}
        onLibrary={() => {
          if (pendingSearch.current.trim() && pendingSearch.current === debouncedQuery && !isFetching && !isError) recordSearch(historyKey, debouncedQuery.trim())
          pendingSearch.current = ''
          setLibraryOpen(true)
        }}
        onManageTags={openTagManager}
        onReset={resetFilters}
        deviceId={deviceId}
      />
      <OpenTagManager value={openTagManager}>
        <NoteScope value={historyKey}>
          <Comparison deviceId={deviceId} storageKey={historyKey + ':comparison'} visible={filter.type === 'journal'} subject={filter.advanced.subject}>
            <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
              <EntryList
                entries={data?.data ?? []}
                total={data?.total ?? 0}
                page={data?.page ?? 1}
                totalPages={data?.total_pages ?? 1}
                filter={filter}
                deviceId={deviceId}
                isLoading={isLoading}
                isFetching={isFetching || filter.query !== debouncedQuery}
                isError={isError}
                onRetry={() => void refetch()}
                onReset={resetFilters}
                onBrowse={() => updateFilter({ ...DEFAULT_FILTER, type: filter.type, layout: filter.layout })}
                onSelect={openEntry}
                onPageChange={p => updateFilter({ page: p })}
                onSortChange={field => updateFilter({
                  sort: field,
                  order: filter.sort === field && filter.order === 'desc' ? 'asc' : 'desc',
                  page: 1,
                })}
              />
            </main>
            <Suspense fallback={<p role="status" className="fixed bottom-4 left-4 rounded-md bg-card p-3 shadow">{t('app.loading')}</p>}>
              {libraryOpen && <FilterLibrary historyKey={historyKey} filter={filter} restore={updateFilter} search={handleSearchChange}
                view={openEntry} close={() => setLibraryOpen(false)} />}
              {entryId !== null && <DetailDialog
                historyKey={historyKey}
                entryId={entryId}
                deviceId={deviceId}
                open
                onOpenChange={open => { if (!open) closeEntry() }}
              />}
              {authOpen && <AuthDialog
                open
                onOpenChange={setAuthOpen}
                onLogin={handleLogin}
                onRegister={(username, password) => register(username, password, deviceId)}
              />}
              {tagManagerOpen && <TagManager
                open
                onLogin={isAuthenticated ? undefined : () => { setTagManagerOpen(false); setAuthOpen(true) }}
                onOpenChange={setTagManagerOpen}
                deviceId={deviceId}
              />}
            </Suspense>
          </Comparison>
        </NoteScope>
      </OpenTagManager>
    </div>
  )
}

function SessionCatalog({ auth }: { auth: ReturnType<typeof useAuth> }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status === 401),
      },
    },
  }))
  return <QueryClientProvider client={queryClient}><AppContent auth={auth} /></QueryClientProvider>
}

function AppShell({ auth }: { auth: ReturnType<typeof useAuth> }) {
  const { t } = useLocale()
  if (auth.verificationFailed) {
    return (
      <div role="alert" className="p-4">
        {t('app.authVerifyFailed')}<button className="ml-2 text-primary underline" onClick={() => window.location.reload()}>{t('common.retry')}</button>
      </div>
    )
  }
  if (auth.isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        <p role="status" className="inline-flex items-center gap-2.5 rounded-xl border bg-card px-5 py-3 text-sm text-muted-foreground shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          {t('app.checkingAuth')}
        </p>
      </div>
    )
  }
  return <SessionCatalog key={auth.session} auth={auth} />
}

function App() {
  const auth = useAuth()
  return (
    <LocaleProvider>
      <ThemeProvider>
        <AppShell auth={auth} />
      </ThemeProvider>
    </LocaleProvider>
  )
}

export default App
