import type { Advanced } from '@/api/types'
import { translate, type Locale } from './i18n'
import { formatZoneNumber } from './i18n-data'

export const ranges = [
  { name: '影响因子', labelKey: 'advanced.if', min: 'min_if', max: 'max_if', limit: 10000, step: 'any' },
  { name: '年发文量', labelKey: 'advanced.articles', min: 'min_articles', max: 'max_articles', limit: 100000000, step: 1 },
  { name: '自引率 (%)', labelKey: 'advanced.selfCite', min: 'min_self', max: 'max_self', limit: 100, step: 'any' },
] as const

export const options = {
  sci_type: { SCIE: 'SCIE', ESCI: 'ESCI' },
  oa: { Yes: 'OA', No: '非 OA', Hybrid: 'Hybrid' },
  xinrui_zone: { '1区': '1区', '2区': '2区', '3区': '3区', '4区': '4区' },
}

export function advancedOptionLabel(key: keyof typeof options, value: string, locale: Locale = 'zh'): string {
  if (key === 'oa' && value === 'No') return locale === 'en' ? 'Non-OA' : '非 OA'
  if (key === 'xinrui_zone') return formatZoneNumber(value, locale)
  return options[key][value as keyof (typeof options)[typeof key]] || value
}

export const advancedKeys = [
  'sci_type', 'oa', 'xinrui_zone', 'publisher', 'subject', 'max_weeks',
  ...ranges.flatMap(r => [r.min, r.max]),
] as const

export function readAdvanced(params: URLSearchParams | FormData): Advanced {
  const result: Advanced = {}
  const get = (key: string) => String(params.get(key) || '').trim()
  for (const key of ['sci_type', 'oa', 'xinrui_zone'] as const) {
    if (Object.prototype.hasOwnProperty.call(options[key], get(key))) result[key] = get(key)
  }
  for (const key of ['publisher', 'subject'] as const) {
    if (get(key)) result[key] = get(key).slice(0, key === 'publisher' ? 150 : 200)
  }
  const weeks = Number(get('max_weeks'))
  if (weeks > 0 && weeks <= 10000) result.max_weeks = String(weeks)
  for (const { min, max, limit, step } of ranges) {
    for (const key of [min, max]) {
      const n = Number(get(key))
      if (get(key) && n >= 0 && n <= limit && (step === 'any' || Number.isInteger(n))) result[key] = String(n)
    }
    if (Number(result[min]) > Number(result[max])) {
      delete result[min]
      delete result[max]
    }
  }
  return result
}

export function advancedLabels(f: Advanced, locale: Locale = 'zh') {
  const labels: { label: string; keys: (keyof Advanced)[] }[] = []
  if (f.sci_type) labels.push({ label: f.sci_type, keys: ['sci_type'] })
  if (f.oa) labels.push({ label: advancedOptionLabel('oa', f.oa, locale), keys: ['oa'] })
  if (f.xinrui_zone) labels.push({ label: translate(locale, 'advanced.labelXinrui', { value: formatZoneNumber(f.xinrui_zone, locale) }), keys: ['xinrui_zone'] })
  if (f.publisher) labels.push({ label: translate(locale, 'advanced.labelPublisher', { value: f.publisher }), keys: ['publisher'] })
  if (f.subject) labels.push({ label: translate(locale, 'advanced.labelSubject', { value: f.subject }), keys: ['subject'] })
  if (f.max_weeks) labels.push({ label: translate(locale, 'advanced.labelMaxWeeks', { value: f.max_weeks }), keys: ['max_weeks'] })
  for (const { labelKey, min, max } of ranges) {
    const a = f[min], b = f[max]
    if (a || b) labels.push({ label: translate(locale, labelKey) + ' ' + (a && b ? a + '–' + b : a ? '≥ ' + a : '≤ ' + b), keys: [min, max] })
  }
  return labels
}
