import { type EntryRef } from '@/lib/entry-ref'
import type { Locale } from '@/lib/i18n'
import { apiGet, downloadWorkbook } from './client'
import type { PaginatedResponse, EntryDetailResponse, FilterState } from './types'

export function entryParams(f: FilterState, deviceId: string) {
  return {
    ...f.advanced,
    type: f.type,
    catalog: f.catalog === 'all' ? undefined : f.catalog,
    domain: f.domains.length > 0 ? f.domains.join(',') : undefined,
    level: f.levels.length > 0 ? f.levels.join(',') : undefined,
    cas_zone: f.casZones.length > 0 ? f.casZones.join(',') : undefined,
    wos_zone: f.wosZones.length > 0 ? f.wosZones.join(',') : undefined,
    q: f.query || undefined,
    abbr_only: f.abbrOnly && f.query.trim() ? '1' : undefined,
    sort: f.sort || undefined,
    order: f.sort ? f.order : undefined,
    page: f.page,
    per_page: f.perPage,
    device_id: deviceId,
    favorites: f.favOnly ? '1' : undefined,
    top: f.topOnly ? '1' : undefined,
    status: f.type === 'journal' ? f.status || undefined : undefined,
    has_note: f.hasNote ? '1' : undefined,
    tag: f.favOnly ? f.tag || undefined : undefined,
  }
}

export function fetchEntries(params: ReturnType<typeof entryParams>, signal?: AbortSignal) {
  return apiGet<PaginatedResponse>('/entries', params, signal)
}

export function downloadResults(filter: FilterState, deviceId: string, locale: Locale = 'zh') {
  const personal = filter.favOnly || filter.hasNote || filter.status
  const params = entryParams(filter, personal ? deviceId : '')
  const filename = locale === 'en' ? 'ccf-results-en.xlsx' : 'ccf-results.xlsx'
  return downloadWorkbook('/entries/export', {
    ...params,
    page: undefined,
    per_page: undefined,
    lang: locale === 'en' ? 'en' : undefined,
  }, filename)
}

export function fetchEntryDetail(id: EntryRef, deviceId: string, signal?: AbortSignal) {
  return apiGet<EntryDetailResponse>(`/entries/${id}`, { device_id: deviceId }, signal)
}
