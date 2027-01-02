import { lazy, Suspense, useState, useRef, useCallback, useEffect } from 'react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { ApiError, SESSION_EXPIRED } from '@/api/client'
import { ThemeProvider } from '@/lib/theme-provider'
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
    setFilter(prev => ({ ...prev, query, abbrOnly: prev.abbrOnly && Boolean(query.trim()), page: 1 }), true)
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
        onToggleFav={() => updateFilter({ favOnly: !filter.favOnly, tag: '', page: 1 })}
        onToggleLayout={layout => updateFilter({ layout })}
        onLoginClick={() => setAuthOpen(true)}
        onLogout={logout}
      />
      {auth.expired && (
        <div role="alert" className="border-b bg-muted px-4 py-3 text-center text-sm">
          登录已过期。{user ? '请重新登录原账号，再重试未完成的操作。' : '当前为游客模式。'}
          <button className="ml-2 font-medium text-primary underline" onClick={() => setAuthOpen(true)}>重新登录</button>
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
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
          <NoteScope value={historyKey}>
            <Comparison deviceId={deviceId} historyKey={historyKey} visible={filter.type === 'journal'}
              subject={filter.advanced.subject} casSubject={filter.advanced.cas_subject}>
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
                onBroadenSearch={() => updateFilter({ abbrOnly: false, page: 1 })}
                onReset={resetFilters}
                onBrowse={() => updateFilter({ ...DEFAULT_FILTER, type: filter.type, layout: filter.layout })}
                onSelect={openEntry}
                onPageChange={p => updateFilter({ page: p })}
              />
            </Comparison>
          </NoteScope>
        </main>
      </OpenTagManager>
      <Suspense fallback={<p role="status" className="fixed bottom-4 left-4 rounded-md bg-card p-3 shadow">正在加载…</p>}>
        {libraryOpen && <FilterLibrary historyKey={historyKey} deviceId={deviceId} filter={filter} restore={updateFilter} search={handleSearchChange}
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

function App() {
  const auth = useAuth()
  return (
    <ThemeProvider>
      {auth.verificationFailed ? <div role="alert" className="p-4">
        暂时无法确认登录状态。<button className="text-primary" onClick={() => window.location.reload()}>重试</button>
      </div> : auth.isLoading ? <p role="status" className="p-4">正在确认登录状态…</p> : <SessionCatalog key={auth.session} auth={auth} />}
    </ThemeProvider>
  )
}

export default App
