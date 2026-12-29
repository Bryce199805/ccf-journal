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
      className="size-11 rounded-md px-0 text-xs font-semibold sm:h-7 sm:w-auto sm:gap-1 sm:px-2"
      onClick={() => setLocale(next)}
      aria-label={label}
      title={label}
    >
      <Languages className="hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
      <span>{next === 'en' ? 'EN' : 'ZH'}</span>
    </Button>
  )
}
