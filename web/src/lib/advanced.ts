import type { Advanced } from '@/api/types'
import { ABBREVIATION_SOURCES, ZONES } from './constants'

export const ranges = [
  { name: '影响因子', min: 'min_if', max: 'max_if', limit: 10000, step: 'any' },
  { name: '年发文量', min: 'min_articles', max: 'max_articles', limit: 100000000, step: 1 },
  { name: '自引率 (%)', min: 'min_self', max: 'max_self', limit: 100, step: 'any' },
] as const

export const options = {
  abbr_source: ABBREVIATION_SOURCES,
  sci_type: { SCIE: 'SCIE', SSCI: 'SSCI', AHCI: 'AHCI', ESCI: 'ESCI' },
  oa: { Yes: 'OA', No: '非 OA', Hybrid: 'Hybrid' },
  xinrui_zone: { '1区': '1区', '2区': '2区', '3区': '3区', '4区': '4区' },
  if_review: { reviewed: 'IF 发布版已核对', unverified: 'IF 发布版待核对', missing: '暂无 IF' },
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
export function casSubjectLabel(subject: string) {
  return subject.replace(/^([^\p{Script=Han}]+?)\s+(\p{Script=Han}.*)$/u, '$2 · $1')
}

export function advancedLabels(f: Advanced) {
  const labels: { label: string; keys: (keyof Advanced)[] }[] = []
  if (f.sci_type) labels.push({ label: f.sci_type, keys: ['sci_type'] })
  if (f.abbr_source) labels.push({ label: '简称来源 · ' + options.abbr_source[f.abbr_source as keyof typeof options.abbr_source], keys: ['abbr_source'] })
  if (f.oa) labels.push({ label: options.oa[f.oa as keyof typeof options.oa], keys: ['oa'] })
  if (f.xinrui_zone) labels.push({ label: '新锐 ' + f.xinrui_zone, keys: ['xinrui_zone'] })
  if (f.if_review) labels.push({ label: options.if_review[f.if_review as keyof typeof options.if_review], keys: ['if_review'] })
  if (f.publisher) labels.push({ label: '出版商 ' + f.publisher, keys: ['publisher'] })
  if (f.subject) labels.push({ label: 'JIF ' + f.subject, keys: ['subject'] })
  if (f.cas_subject) {
    const zones = f.cas_subject_zone?.replaceAll(',', '、')
    labels.push({ label: ['中科院小类', casSubjectLabel(f.cas_subject), zones].filter(Boolean).join(' · '),
      keys: ['cas_subject', 'cas_subject_zone'] })
  }
  if (f.max_weeks) labels.push({ label: '审稿 ≤ ' + f.max_weeks + ' 周', keys: ['max_weeks'] })
  for (const { name, min, max } of ranges) {
    const a = f[min], b = f[max]
    if (a || b) labels.push({ label: name + ' ' + (a && b ? a + '–' + b : a ? '≥ ' + a : '≤ ' + b), keys: [min, max] })
  }
  return labels
}
