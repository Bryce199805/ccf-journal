import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useStats } from '@/hooks/use-stats'
import { advancedOptionLabel, options, ranges, readAdvanced } from '@/lib/advanced'
import { useLocale } from '@/lib/locale-context'
import type { Advanced } from '@/api/types'

export function AdvancedFilters({ value, apply }: { value: Advanced; apply: (next: Advanced) => void }) {
  const { data } = useStats()
  const { locale, t } = useLocale()
  const [error, setError] = useState('')
  const selectClass = 'block h-11 w-full min-w-0 truncate rounded-md border border-input bg-background px-2 text-sm sm:h-9'
  const subjects = data?.subjects || []
  return <form id="advanced" className="space-y-3 rounded-lg border bg-card p-3 text-xs" onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    for (const { labelKey, min, max } of ranges) {
      if (form.get(min) && form.get(max) && Number(form.get(min)) > Number(form.get(max))) {
        setError(t('advanced.rangeError', { name: t(labelKey) }))
        return
      }
    }
    apply(readAdvanced(form))
  }}>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {([
        ['sci_type', 'advanced.sciType'],
        ['oa', 'advanced.oa'],
        ['xinrui_zone', 'advanced.xinrui'],
      ] as const).map(([key, labelKey]) =>
        <label key={key} className="grid min-w-0 gap-1.5">{t(labelKey)}
          <select name={key} defaultValue={value[key]} className={selectClass}>
            <option value="">{t('advanced.any')}</option>
            {Object.keys(options[key]).map(k => <option key={k} value={k}>{advancedOptionLabel(key, k, locale)}</option>)}
          </select>
        </label>)}
      <label className="grid min-w-0 gap-1.5">{t('advanced.publisher')}
        <Input className="h-11 sm:h-9" name="publisher" maxLength={150} defaultValue={value.publisher} placeholder={t('advanced.publisherPlaceholder')} />
      </label>
      <label className="grid min-w-0 gap-1.5 sm:col-span-2">{t('advanced.jcrBasis')}
        <select name="subject" defaultValue={value.subject} className={selectClass}>
          <option value="">{t('advanced.jcrHighest')}</option>
          {value.subject && !subjects.includes(value.subject) && <option>{value.subject}</option>}
          {subjects.map(subject => <option key={subject}>{subject}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1.5">{t('advanced.maxWeeks')}
        <Input className="h-11 sm:h-9" name="max_weeks" type="number" min="0.01" max="10000" step="any" defaultValue={value.max_weeks} placeholder={t('advanced.any')} />
      </label>
      {ranges.map(({ labelKey, min, max, limit, step }) => {
        const rangeName = t(labelKey)
        return <fieldset key={min} className="min-w-0">
          <legend className="mb-1.5">{rangeName}</legend>
          <div className="flex items-center gap-2">
            {[min, max].map((key, i) => <Input key={key} className="h-11 sm:h-9" name={key} type="number" min={0} max={limit} step={step} aria-label={`${rangeName}${i ? t('advanced.max') : t('advanced.min')}`} defaultValue={value[key]} placeholder={i ? t('advanced.max') : t('advanced.min')} />)}
          </div>
        </fieldset>
      })}
    </div>
    <p className="leading-relaxed text-muted-foreground">{t('advanced.hint')}</p>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <div className="flex justify-end gap-2">
      <Button type="button" variant="ghost" onClick={() => apply({})}>{t('advanced.clear')}</Button>
      <Button type="submit">{t('advanced.apply')}</Button>
    </div>
  </form>
}
