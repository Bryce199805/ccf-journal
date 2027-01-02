import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useStats } from '@/hooks/use-stats'
import { casSubjectLabel, getLocalizedOptions, ranges, readAdvanced } from '@/lib/advanced'
import { ZONES } from '@/lib/constants'
import { useLocale } from '@/lib/locale-context'
import { formatZoneNumber } from '@/lib/i18n-data'
import type { Advanced } from '@/api/types'

export function AdvancedFilters({ value, apply }: { value: Advanced; apply: (next: Advanced) => void }) {
  const { locale, t } = useLocale()
  const { data } = useStats()
  const [error, setError] = useState('')
  const [ifReview, setIFReview] = useState(value.if_review ?? '')
  const [casSubject, setCASSubject] = useState(value.cas_subject ?? '')
  const [casZones, setCASZones] = useState(value.cas_subject_zone?.split(',') ?? [])
  const selectClass = 'ui-select block h-11 w-full min-w-0 truncate rounded-md border border-input bg-background pl-2.5 pr-8 text-sm sm:h-9'
  const subjects = data?.subjects || []
  const casSubjects = data?.cas_subjects || []
  const opts = getLocalizedOptions(locale)

  return (
    <form
      id="advanced"
      className="space-y-3 rounded-lg border bg-card p-3.5 text-xs"
      onChange={() => setError('')}
      onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        for (const { labelKey, min, max } of ranges) {
          if (form.get(min) && form.get(max) && Number(form.get(min)) > Number(form.get(max))) {
            setError(t('advanced.rangeError', { name: t(labelKey) }))
            return
          }
        }
        apply(readAdvanced(form))
      }}
    >
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([
          ['sci_type', t('advanced.sciType')],
          ['oa', t('advanced.oa')],
          ['xinrui_zone', t('advanced.xinrui')],
        ] as const).map(([key, label]) => (
          <label key={key} className="grid min-w-0 gap-1.5">
            {label}
            <select name={key} defaultValue={value[key]} className={selectClass}>
              <option value="">{t('advanced.any')}</option>
              {Object.entries(opts[key]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        ))}
        <label className="grid min-w-0 gap-1.5">
          {t('advanced.publisher')}
          <Input className="h-11 sm:h-9" name="publisher" maxLength={150} defaultValue={value.publisher} placeholder={t('advanced.publisherPlaceholder')} />
        </label>
        <label className="grid min-w-0 gap-1.5 sm:col-span-2">
          {t('advanced.casSubject')}
          <select
            name="cas_subject"
            value={casSubject}
            className={selectClass}
            onChange={event => {
              setCASSubject(event.target.value)
              if (!event.target.value) setCASZones([])
            }}
          >
            <option value="">{t('advanced.any')}</option>
            {casSubject && !casSubjects.includes(casSubject) && <option value={casSubject}>{casSubjectLabel(casSubject, locale)}</option>}
            {casSubjects.map(subject => <option key={subject} value={subject}>{casSubjectLabel(subject, locale)}</option>)}
          </select>
        </label>
        <fieldset className="min-w-0 sm:col-span-2 disabled:text-muted-foreground" disabled={!casSubject}>
          <legend className="mb-1.5">
            {t('advanced.casSubjectZone')}{casSubject ? t('advanced.casSubjectZoneMulti') : t('advanced.casSubjectZoneNeed')}
          </legend>
          <div className="grid grid-cols-4 gap-1.5">
            {ZONES.map(({ key }) => {
              const zoneLabel = formatZoneNumber(key, locale)
              return (
                <label
                  key={key}
                  className="flex min-h-11 items-center justify-center gap-1 rounded-md border has-checked:border-primary has-checked:bg-primary/5 has-checked:text-primary sm:min-h-9"
                >
                  <input
                    type="checkbox"
                    name="cas_subject_zone"
                    value={key}
                    aria-label={t('advanced.casSubjectZoneAria', { zone: zoneLabel })}
                    className="ui-checkbox"
                    checked={casZones.includes(key)}
                    onChange={event => setCASZones(event.target.checked ? [...casZones, key] : casZones.filter(zone => zone !== key))}
                  />
                  {zoneLabel}
                </label>
              )
            })}
          </div>
        </fieldset>
        <label className="grid min-w-0 gap-1.5 sm:col-span-2">
          {t('advanced.jcrBasis')}
          <select name="subject" defaultValue={value.subject} className={selectClass}>
            <option value="">{t('advanced.jcrHighest')}</option>
            {value.subject && !subjects.includes(value.subject) && <option>{value.subject}</option>}
            {subjects.map(subject => <option key={subject}>{subject}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5">
          {t('advanced.abbrSource')}
          <select name="abbr_source" defaultValue={value.abbr_source} className={selectClass}>
            <option value="">{t('advanced.any')}</option>
            {Object.entries(opts.abbr_source).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5">
          {t('advanced.ifReview')}
          <select name="if_review" value={ifReview} onChange={event => setIFReview(event.target.value)} className={selectClass}>
            <option value="">{t('advanced.any')}</option>
            {Object.entries(opts.if_review).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {ranges.map(({ labelKey, min, max, limit, step }) => {
          const name = t(labelKey)
          return (
            <fieldset key={min} className="min-w-0" disabled={min === 'min_if' && ifReview === 'missing'}>
              <legend className="mb-1.5">{name}</legend>
              <div className="flex items-center gap-2">
                {[min, max].map((key, i) => (
                  <Input
                    key={key}
                    className="h-11 sm:h-9"
                    name={key}
                    type="number"
                    min={0}
                    max={limit}
                    step={step}
                    aria-label={locale === 'en' ? `${name} ${i ? t('advanced.max') : t('advanced.min')}` : name + (i ? t('advanced.max') : t('advanced.min'))}
                    defaultValue={value[key]}
                    placeholder={i ? t('advanced.max') : t('advanced.min')}
                  />
                ))}
              </div>
            </fieldset>
          )
        })}
        <label className="grid min-w-0 gap-1.5">
          {t('advanced.maxWeeks')}
          <Input className="h-11 sm:h-9" name="max_weeks" type="number" min="0.01" max="10000" step="any" defaultValue={value.max_weeks} placeholder={t('advanced.any')} />
        </label>
      </div>
      <p className="leading-relaxed text-muted-foreground">{t('advanced.hint')}</p>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => apply({})}>{t('advanced.clear')}</Button>
        <Button type="submit">{t('advanced.apply')}</Button>
      </div>
    </form>
  )
}
