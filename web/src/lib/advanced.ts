import type { Advanced } from '@/api/types'
import { ABBREVIATION_SOURCES, ZONES } from './constants'
import { translate, type Locale } from './i18n'
import { formatCASCategory, formatZoneNumber } from './i18n-data'

export const ranges = [
  { name: '影响因子', labelKey: 'advanced.if' as const, min: 'min_if' as const, max: 'max_if' as const, limit: 10000, step: 'any' as const },
  { name: '年发文量', labelKey: 'advanced.articles' as const, min: 'min_articles' as const, max: 'max_articles' as const, limit: 100000000, step: 1 as const },
  { name: '自引率 (%)', labelKey: 'advanced.selfCite' as const, min: 'min_self' as const, max: 'max_self' as const, limit: 100, step: 'any' as const },
] as const

export const options = {
  abbr_source: ABBREVIATION_SOURCES,
  sci_type: { SCIE: 'SCIE', SSCI: 'SSCI', AHCI: 'AHCI', ESCI: 'ESCI' },
  oa: { Yes: 'OA', No: '非 OA', Hybrid: 'Hybrid' },
  xinrui_zone: { '1区': '1区', '2区': '2区', '3区': '3区', '4区': '4区' },
  if_review: { reviewed: 'IF 发布版已核对', unverified: 'IF 发布版待核对', missing: '暂无 IF' },
}

export function getLocalizedOptions(locale: Locale) {
  if (locale === 'zh') return options
  return {
    abbr_source: {
      ccf: 'CCF Catalog',
      official: 'Official',
      community: 'Community',
      generated: 'Initialism',
    },
    sci_type: { SCIE: 'SCIE', SSCI: 'SSCI', AHCI: 'AHCI', ESCI: 'ESCI' },
    oa: { Yes: 'OA', No: 'Non-OA', Hybrid: 'Hybrid' },
    xinrui_zone: { '1区': 'Zone 1', '2区': 'Zone 2', '3区': 'Zone 3', '4区': 'Zone 4' },
    if_review: { reviewed: 'IF Edition Verified', unverified: 'IF Edition Pending', missing: 'No IF' },
  }
}

export function getAbbreviationSourceLabel(source: string, locale: Locale = 'zh'): string {
  const map = getLocalizedOptions(locale).abbr_source
  return map[source as keyof typeof map] || ''
}

const selectKeys = Object.keys(options) as (keyof typeof options)[]

export const advancedKeys = [
  ...selectKeys, 'publisher', 'subject', 'cas_subject', 'cas_subject_zone', 'max_weeks',
  ...ranges.flatMap(r => [r.min, r.max]),
] as const

export function readAdvanced(params: URLSearchParams | FormData): Advanced {
  const result: Advanced = {}
  const get = (key: string) => String(params.get(key) || '').trim()
  for (const key of selectKeys) {
    if (Object.prototype.hasOwnProperty.call(options[key], get(key))) result[key] = get(key)
  }
  for (const key of ['publisher', 'subject', 'cas_subject'] as const) {
    if (get(key)) result[key] = get(key).slice(0, key === 'publisher' ? 150 : 200)
  }
  if (result.cas_subject) {
    const selected = params.getAll('cas_subject_zone').flatMap(value => String(value).split(','))
    const zones = ZONES.map(z => z.key).filter(zone => selected.includes(zone))
    if (zones.length) result.cas_subject_zone = zones.join(',')
  }
  const weeks = Number(get('max_weeks'))
  if (weeks > 0 && weeks <= 10000) result.max_weeks = String(weeks)
  for (const { min, max, limit, step } of ranges) {
    if (min === 'min_if' && result.if_review === 'missing') continue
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

// Put the Chinese name first on narrow screens, keeping the original
// bilingual value (including any commas) for exact matching and sharing.
export function casSubjectLabel(subject: string, locale: Locale = 'zh') {
  if (locale === 'en') return formatCASCategory(subject, 'en')
  return subject.replace(/^([^\p{Script=Han}]+?)\s+(\p{Script=Han}.*)$/u, '$2 · $1')
}

export function advancedLabels(f: Advanced, locale: Locale = 'zh') {
  const opts = getLocalizedOptions(locale)
  const sep = locale === 'en' ? ', ' : '、'
  const labels: { label: string; keys: (keyof Advanced)[] }[] = []
  if (f.sci_type) labels.push({ label: f.sci_type, keys: ['sci_type'] })
  if (f.abbr_source) {
    const srcLabel = opts.abbr_source[f.abbr_source as keyof typeof opts.abbr_source]
    labels.push({ label: translate(locale, 'advanced.labelAbbrSource', { value: srcLabel }), keys: ['abbr_source'] })
  }
  if (f.oa) labels.push({ label: opts.oa[f.oa as keyof typeof opts.oa], keys: ['oa'] })
  if (f.xinrui_zone) labels.push({ label: translate(locale, 'advanced.labelXinrui', { value: formatZoneNumber(f.xinrui_zone, locale) }), keys: ['xinrui_zone'] })
  if (f.if_review) labels.push({ label: opts.if_review[f.if_review as keyof typeof opts.if_review], keys: ['if_review'] })
  if (f.publisher) labels.push({ label: translate(locale, 'advanced.labelPublisher', { value: f.publisher }), keys: ['publisher'] })
  if (f.subject) labels.push({ label: translate(locale, 'advanced.labelSubject', { value: f.subject }), keys: ['subject'] })
  if (f.cas_subject) {
    const zones = f.cas_subject_zone
      ? f.cas_subject_zone.split(',').map(z => formatZoneNumber(z, locale)).join(sep)
      : ''
    labels.push({
      label: [translate(locale, 'advanced.casSubject'), casSubjectLabel(f.cas_subject, locale), zones].filter(Boolean).join(' · '),
      keys: ['cas_subject', 'cas_subject_zone'],
    })
  }
  if (f.max_weeks) labels.push({ label: translate(locale, 'advanced.labelMaxWeeks', { value: f.max_weeks }), keys: ['max_weeks'] })
  for (const { labelKey, min, max } of ranges) {
    const a = f[min], b = f[max]
    if (a || b) labels.push({ label: translate(locale, labelKey) + ' ' + (a && b ? a + '–' + b : a ? '≥ ' + a : '≤ ' + b), keys: [min, max] })
  }
  return labels
}
