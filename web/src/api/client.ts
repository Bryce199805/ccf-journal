import { downloadBlob } from '@/lib/download'
import type { Locale } from '@/lib/i18n'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`API ${status}`)
    this.status = status
  }
}

let sessionToken = localStorage.getItem('ccf_token')

export function setSessionToken(token: string | null) {
  sessionToken = token
  if (token) localStorage.setItem('ccf_token', token)
  else localStorage.removeItem('ccf_token')
}

export const SESSION_EXPIRED = 'ccf:session-expired'

async function requestResponse(url: URL, method: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  const token = sessionToken
  if (localStorage.getItem('ccf_token') !== token) throw new ApiError(409)
  const signIn = url.pathname === '/api/auth/login' || url.pathname === '/api/auth/register'
  const headers = new Headers()
  if (token && !signIn) headers.set('Authorization', `Bearer ${token}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  const res = await fetch(url, { method, headers, signal, body: JSON.stringify(body) })
  if (!res.ok) {
    // Ignore late failures from a previous account and invalid login attempts.
    if (res.status === 401 && token && token === sessionToken && !signIn) {
      window.dispatchEvent(new Event(SESSION_EXPIRED))
    }
    throw new ApiError(res.status)
  }
  return res
}

async function request<T>(url: URL, method: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await requestResponse(url, method, body, signal)
  return res.json()
}

type QueryParams = Record<string, string | number | boolean | undefined>

function apiUrl(path: string, params?: QueryParams) {
  const url = new URL('/api' + path, window.location.origin)
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== '' && value != null) url.searchParams.set(key, String(value))
  }
  return url
}

export async function downloadWorkbook(path: string, params: QueryParams, filename: string) {
  const token = sessionToken
  const response = await requestResponse(apiUrl(path, params), 'GET')
  const file = await response.blob()
  if (token !== sessionToken || token !== localStorage.getItem('ccf_token')) throw new ApiError(409)
  if (file.type !== 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || !file.size) throw new ApiError(502)
  downloadBlob(file, filename)
}

export function downloadFavorites(deviceId: string, locale: Locale = 'zh') {
  const filename = locale === 'en' ? 'ccf-favorites-en.xlsx' : 'ccf-favorites.xlsx'
  return downloadWorkbook('/favorites/export', {
    device_id: deviceId,
    lang: locale === 'en' ? 'en' : undefined,
  }, filename)
}

export function apiGet<T>(path: string, params?: QueryParams, signal?: AbortSignal): Promise<T> {
  return request<T>(apiUrl(path, params), 'GET', undefined, signal)
}

export function apiPost<T>(path: string, body: unknown) {
  return request<T>(new URL('/api' + path, window.location.origin), 'POST', body)
}

export function apiPut<T>(path: string, body: unknown) {
  return request<T>(new URL('/api' + path, window.location.origin), 'PUT', body)
}

export function apiDelete<T>(path: string, body: unknown) {
  return request<T>(new URL('/api' + path, window.location.origin), 'DELETE', body)
}
