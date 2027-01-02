import { createContext, useContext } from 'react'
import { translate, type Locale, type MessageKey } from './i18n'

export const LocaleContext = createContext<{
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: MessageKey, params?: Record<string, string | number>) => string
}>({
  locale: 'zh',
  setLocale: () => {},
  t: (key, params) => translate('zh', key, params),
})

export function useLocale() {
  return useContext(LocaleContext)
}
