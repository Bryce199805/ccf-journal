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

export async function downloadFavorites(deviceId: string, locale: 'zh' | 'en' = 'zh') {
  const url = new URL('/api/favorites/export', window.location.origin)
  url.searchParams.set('device_id', deviceId)
  if (locale === 'en') url.searchParams.set('lang', 'en')
  const token = sessionToken
  const response = await requestResponse(url, 'GET')
  const file = await response.blob()
  if (token !== sessionToken || token !== localStorage.getItem('ccf_token')) throw new ApiError(409)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = locale === 'en' ? 'ccf-favorites-en.xlsx' : 'ccf-favorites.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}

export function apiGet<T>(path: string, params?: Record<string, string | number | boolean | undefined>, signal?: AbortSignal): Promise<T> {
  const url = new URL('/api' + path, window.location.origin)
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== '' && value != null) url.searchParams.set(key, String(value))
  }
  return request<T>(url, 'GET', undefined, signal)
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
