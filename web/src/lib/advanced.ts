import type { Advanced } from '@/api/types'

export const ranges = [
  { name: '影响因子', min: 'min_if', max: 'max_if', limit: 10000, step: 'any' },
  { name: '年发文量', min: 'min_articles', max: 'max_articles', limit: 100000000, step: 1 },
  { name: '自引率 (%)', min: 'min_self', max: 'max_self', limit: 100, step: 'any' },
] as const

export const options = {
  sci_type: { SCIE: 'SCIE', SSCI: 'SSCI', AHCI: 'AHCI', ESCI: 'ESCI' },
  oa: { Yes: 'OA', No: '非 OA', Hybrid: 'Hybrid' },
  xinrui_zone: { '1区': '1区', '2区': '2区', '3区': '3区', '4区': '4区' },
  if_review: { reviewed: 'IF 发布版已核对', unverified: 'IF 发布版待核对', missing: '暂无 IF' },
}

const selectKeys = Object.keys(options) as (keyof typeof options)[]

export const advancedKeys = [
  ...selectKeys, 'publisher', 'subject', 'max_weeks',
  ...ranges.flatMap(r => [r.min, r.max]),
] as const

export function readAdvanced(params: URLSearchParams | FormData): Advanced {
  const result: Advanced = {}
  const get = (key: string) => String(params.get(key) || '').trim()
  for (const key of selectKeys) {
    if (Object.prototype.hasOwnProperty.call(options[key], get(key))) result[key] = get(key)
  }
  for (const key of ['publisher', 'subject'] as const) {
    if (get(key)) result[key] = get(key).slice(0, key === 'publisher' ? 150 : 200)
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

export function advancedLabels(f: Advanced) {
  const labels: { label: string; keys: (keyof Advanced)[] }[] = []
  if (f.sci_type) labels.push({ label: f.sci_type, keys: ['sci_type'] })
  if (f.oa) labels.push({ label: options.oa[f.oa as keyof typeof options.oa], keys: ['oa'] })
  if (f.xinrui_zone) labels.push({ label: '新锐 ' + f.xinrui_zone, keys: ['xinrui_zone'] })
  if (f.if_review) labels.push({ label: options.if_review[f.if_review as keyof typeof options.if_review], keys: ['if_review'] })
  if (f.publisher) labels.push({ label: '出版商 ' + f.publisher, keys: ['publisher'] })
  if (f.subject) labels.push({ label: 'JIF ' + f.subject, keys: ['subject'] })
  if (f.max_weeks) labels.push({ label: '审稿 ≤ ' + f.max_weeks + ' 周', keys: ['max_weeks'] })
  for (const { name, min, max } of ranges) {
    const a = f[min], b = f[max]
    if (a || b) labels.push({ label: name + ' ' + (a && b ? a + '–' + b : a ? '≥ ' + a : '≤ ' + b), keys: [min, max] })
  }
  return labels
}
