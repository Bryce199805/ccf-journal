import { Languages } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLocale } from '@/lib/locale-context'

export function LanguageSwitch() {
  const { locale, setLocale, t } = useLocale()
  const next = locale === 'zh' ? 'en' : 'zh'
  const label = locale === 'zh' ? t('header.switchToEnglish') : t('header.switchToChinese')
  return (
    <Button
      variant="ghost"
      size="sm"
      className="size-11 px-0 text-xs font-medium sm:h-8 sm:w-auto sm:gap-1.5 sm:px-2.5"
      onClick={() => setLocale(next)}
      aria-label={label}
      title={label}
    >
      <Languages className="hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
      <span className="sm:hidden">{next === 'en' ? 'EN' : '中'}</span>
      <span className="hidden sm:inline">{next === 'en' ? 'EN' : '中文'}</span>
    </Button>
  )
}
