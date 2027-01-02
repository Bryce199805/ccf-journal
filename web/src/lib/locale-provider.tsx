import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  LOCALE_STORAGE_KEY,
  detectBrowserLocale,
  readStoredLocale,
  resolveInitialLocale,
  translate,
  type Locale,
  type MessageKey,
} from './i18n'
import { LocaleContext } from './locale-context'

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(resolveInitialLocale)

  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN'
    document.title = translate(locale, 'app.title')
  }, [locale])

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === LOCALE_STORAGE_KEY || event.key === null) {
        setLocaleState(readStoredLocale() ?? detectBrowserLocale())
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try { localStorage.setItem(LOCALE_STORAGE_KEY, next) } catch { /* Optional persistence. */ }
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', next)
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
      }
    } catch { /* Ignore URL rewrite failures. */ }
  }, [])

  const t = useCallback(
    (key: MessageKey, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale],
  )

  return <LocaleContext.Provider value={{ locale, setLocale, t }}>{children}</LocaleContext.Provider>
}
