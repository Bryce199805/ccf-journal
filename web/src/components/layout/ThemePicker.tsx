import { Sun, Moon, Monitor, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTheme } from '@/lib/theme-context'
import { useLocale } from '@/lib/locale-context'

const options = [
  { value: 'light', labelKey: 'theme.light', descKey: 'theme.lightDesc', icon: Sun },
  { value: 'dark', labelKey: 'theme.dark', descKey: 'theme.darkDesc', icon: Moon },
  { value: 'system', labelKey: 'theme.system', descKey: 'theme.systemDesc', icon: Monitor },
] as const

export function ThemePicker() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const { t } = useLocale()
  const Icon = theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="size-11 sm:size-7 rounded-md" aria-label={t('theme.trigger')} title={t('theme.trigger')}><Icon className="h-3.5 w-3.5" /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 max-w-[calc(100vw-2rem)] rounded-xl p-4">
        <h2 className="text-sm font-semibold">{t('theme.title')}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{t('theme.subtitle')}</p>
        <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label={t('theme.groupAria')}>
          {options.map(({ value, labelKey, descKey, icon: OptionIcon }) => (
            <button key={value} onClick={() => setTheme(value)} aria-pressed={theme === value} className="theme-option rounded-lg border p-2 text-left" data-selected={theme === value}>
              <span className={`theme-preview theme-preview-${value}`} aria-hidden="true"><span /><span /><span /></span>
              <span className="mt-2 flex items-center gap-1 text-xs font-medium"><OptionIcon className="h-3 w-3 shrink-0" />{t(labelKey)}</span>
              <span className="mt-1 block text-[11px] text-muted-foreground">{t(descKey)}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground" role="status"><Check className="h-3.5 w-3.5 text-primary" />{resolvedTheme === 'dark' ? t('theme.statusDark') : t('theme.statusLight')}</p>
      </PopoverContent>
    </Popover>
  )
}
