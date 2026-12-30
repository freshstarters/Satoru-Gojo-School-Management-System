import { notifyAuditChanged } from '../components/audit/auditDrawerBus.ts'
import {
  beginSyncActivity,
  endSyncActivity,
  notifySynced,
  resetNetworkSyncState,
} from '../hooks/useNetworkStatus.ts'
import { pushToast } from '../hooks/useToasts.ts'
import {
  clearOfflineUser,
  isOfflineNow,
  persistGetResponse,
  readFromOfflineCache,
  registerNetworkTransport,
  revalidateGetInBackground,
  tryQueueOfflineMutation,
} from '../offline/syncEngine.ts'

export type FieldErrors = Record<string, string[]>

export class ApiError extends Error {
  status: number
  code: string
  detail: string
  fields: FieldErrors
  serverRecord?: unknown

  constructor(
    status: number,
    code: string,
    detail: string,
    fields: FieldErrors,
    serverRecord?: unknown,
  ) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.detail = detail
    this.fields = fields
    this.serverRecord = serverRecord
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

export function fieldText(error: unknown, name: string) {
  if (!isApiError(error)) return ''
  return error.fields[name]?.join(' ') ?? ''
}

export type PublicUser = {
  id: string
  email: string
  phone: string | null
  login_alias: string
  password_change_required: boolean
  app_scope: string
  tenant_slug: string
  role: string
  is_dev?: boolean
  display_name: string
  avatar_url?: string | null
  account: string
  campus_id: string | null
}

export type SessionPayload = {
  access: string
  expires_in: number
  token_type: string
  user: PublicUser
}

export type PrivacyNotice = {
  configured: boolean
  warning: string
  hosting_region: string
  data_controller_name: string
  sms_consent: string
}

export type AuthConfig = {
  google_enabled: boolean
  hosting_region: string
  data_controller_name: string
  csrf_token: string
  privacy_notice: PrivacyNotice
  school_name?: string
}

export type BrowserSession = {
  account: string
  id: string
  session_id: string
  email: string
  tenant_slug: string
  issued_at: string
}

const API_ORIGIN = String(import.meta.env.VITE_API_ORIGIN ?? '')
  .trim()
  .replace(/\/+$/, '')
const API_ROOT = `${API_ORIGIN}/api/demo/v1`

let accessToken: string | null = null
let csrfToken: string | null = null
let csrfTask: Promise<string> | null = null
let refreshTask: Promise<SessionPayload | null> | null = null
const passwordChangeListeners = new Set<() => void>()

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function onPasswordChangeRequired(listener: () => void) {
  passwordChangeListeners.add(listener)
  return () => {
    passwordChangeListeners.delete(listener)
  }
}

const responseCache = new Map<string, { data: unknown; expiresAt: number }>()
const inflightGets = new Map<string, Promise<unknown>>()
const inflightRevalidations = new Map<string, Promise<{ data: unknown; syncTimestamp: string | null }>>()

export function clearApiCache() {
  responseCache.clear()
  inflightGets.clear()
  inflightRevalidations.clear()
  resetNetworkSyncState()
}

function cacheTtlMs(path: string): number {
  if (path.startsWith('/auth/') || path.startsWith('/reports/jobs/')) return 0
  if (
    path.startsWith('/settings/') ||
    path.startsWith('/campuses/') ||
    path.startsWith('/grade-levels/') ||
    path.startsWith('/academic-years/') ||
    path.startsWith('/departments/')
  ) {
    return 5 * 60 * 1000
  }
  if (
    path.startsWith('/dashboard/') ||
    path.startsWith('/sms-wallet/') ||
    path.startsWith('/ai/assist/')
  ) {
    return 45 * 1000
  }
  return 25 * 1000
}

type RequestOptions = {
  method?: string
  body?: unknown
  auth?: boolean
  csrf?: boolean
  skipCache?: boolean
  idempotencyKey?: string
  ifUnmatchedSince?: string
  _retry?: boolean
  _csrfRetry?: boolean
}

function normalizeFields(value: unknown): FieldErrors {
  if (!value || typeof value !== 'object') return {}
  const fields: FieldErrors = {}
  for (const [key, messages] of Object.entries(value)) {
    if (Array.isArray(messages)) fields[key] = messages.map((item) => String(item))
    else if (messages != null) fields[key] = [String(messages)]
  }
  return fields
}

async function readError(response: Response) {
  try {
    const data = (await response.json()) as {
      code?: unknown
      detail?: unknown
      fields?: unknown
      server_record?: unknown
    }
    return new ApiError(
      response.status,
      String(data.code ?? 'error'),
      String(data.detail ?? 'Request failed.'),
      normalizeFields(data.fields),
      data.server_record,
    )
  } catch {
    return new ApiError(response.status, 'error', 'Request failed.', {})
  }
}

export function saveAccessToken(token: string | null) {
  if (!token) clearApiCache()
  accessToken = token
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'
  const unsafe = method !== 'GET' && method !== 'HEAD'
  const isCacheableGet =
    !unsafe && options.auth !== false && !path.startsWith('/auth/') && !path.startsWith('/reports/jobs/')
  const ttl = !unsafe && !options.skipCache ? cacheTtlMs(path) : 0
  const cacheKey = ttl > 0 ? `${options.auth === false ? 'pub' : 'auth'}:${path}` : ''

  if (unsafe && !path.startsWith('/auth/') && isOfflineNow()) {
    const queued = await tryQueueOfflineMutation({
      method,
      path,
      body: options.body,
      idempotencyKey: options.idempotencyKey,
      ifUnmatchedSince: options.ifUnmatchedSince,
    })
    if (queued.queued) {
      responseCache.clear()
      return queued.data as T
    }
    pushToast(queued.reason, 'warn')
    throw new ApiError(0, 'offline_blocked', queued.reason, {})
  }

  if (isCacheableGet && !options.skipCache) {
    const memCached = cacheKey ? responseCache.get(cacheKey) : null
    if (memCached && Date.now() < memCached.expiresAt) {
      return memCached.data as T
    }
    const idbCached = await readFromOfflineCache<T>(path)
    if (isOfflineNow()) {
      if (idbCached.hit) {
        if (idbCached.syncTimestamp) notifySynced(idbCached.syncTimestamp)
        return idbCached.data as T
      }
      throw new ApiError(
        0,
        'offline_uncached',
        'You are offline and this screen has not been cached yet.',
        {},
      )
    }
    if (idbCached.hit) {
      if (idbCached.syncTimestamp) notifySynced(idbCached.syncTimestamp)
      if (cacheKey && ttl > 0) {
        responseCache.set(cacheKey, { data: idbCached.data, expiresAt: Date.now() + ttl })
      }
      revalidateGetInBackground(
        path,
        idbCached.data,
        () => {
          const existingReval = cacheKey ? inflightRevalidations.get(cacheKey) : undefined
          if (existingReval) return existingReval
          const revalTask = fetchRaw(path, { ...options, method: 'GET' })
            .then((res) => ({ data: res.data, syncTimestamp: res.syncTimestamp }))
            .finally(() => {
              if (cacheKey) inflightRevalidations.delete(cacheKey)
            })
          if (cacheKey) inflightRevalidations.set(cacheKey, revalTask)
          return revalTask
        },
        (freshData) => {
          if (cacheKey && ttl > 0 && freshData !== null && freshData !== undefined) {
            responseCache.set(cacheKey, { data: freshData, expiresAt: Date.now() + ttl })
          }
        },
      )
      return idbCached.data as T
    }
  }

  if (cacheKey) {
    const existing = inflightGets.get(cacheKey)
    if (existing) {
      return existing as Promise<T>
    }
  }

  const execute = async (): Promise<T> => {
    const headers = new Headers()
    const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData
    if (options.body !== undefined && !isForm) headers.set('Content-Type', 'application/json')
    if (options.auth !== false && accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
    if (options.csrf ?? unsafe) headers.set('X-CSRFToken', await loadCsrf())
    if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey)
    if (options.ifUnmatchedSince) headers.set('If-Unmatched-Since', options.ifUnmatchedSince)

    const trackWrite = unsafe && !path.startsWith('/auth/')
    if (trackWrite) beginSyncActivity()
    let response: Response
    try {
      response = await fetch(`${API_ROOT}${path}`, {
        method,
        headers,
        credentials: 'include',
        body:
          options.body === undefined
            ? undefined
            : isForm
              ? (options.body as FormData)
              : JSON.stringify(options.body),
      })
    } catch {
      if (isCacheableGet) {
        const fallback = await readFromOfflineCache<T>(path)
        if (fallback.hit) return fallback.data as T
      }
      if (unsafe && !path.startsWith('/auth/')) {
        const queued = await tryQueueOfflineMutation({
          method,
          path,
          body: options.body,
          idempotencyKey: options.idempotencyKey,
          ifUnmatchedSince: options.ifUnmatchedSince,
        })
        if (queued.queued) {
          responseCache.clear()
          return queued.data as T
        }
        pushToast(queued.reason, 'warn')
        throw new ApiError(0, 'offline_blocked', queued.reason, {})
      }
      throw new ApiError(0, 'network_error', 'The server could not be reached.', {})
    } finally {
      if (trackWrite) endSyncActivity()
    }

    if (
      response.status === 401 &&
      options.auth !== false &&
      !options._retry &&
      path !== '/auth/refresh/'
    ) {
      const session = await refreshSession()
      if (session) return apiRequest(path, { ...options, _retry: true, skipCache: true })
      clearApiCache()
      void clearOfflineUser()
      throw await readError(response)
    }

    if (response.status === 403) {
      const error = await readError(response)
      if (!options._csrfRetry && error.code === 'csrf_failed') {
        csrfToken = null
        return apiRequest(path, { ...options, _csrfRetry: true, skipCache: true })
      }
      if (error.code === 'password_change_required') {
        for (const listener of passwordChangeListeners) listener()
      }
      throw error
    }

    if (response.status === 204) {
      if (!path.startsWith('/auth/')) {
        notifySynced(response.headers.get('X-Sync-Timestamp'))
      }
      if (unsafe && path !== '/auth/refresh/') {
        clearApiCache()
        notifyAuditChanged()
      }
      return undefined as T
    }
    if (!response.ok) {
    const err = await readError(response)
    if (response.status === 403 && err.code === 'password_change_required') {
      for (const listener of passwordChangeListeners) listener()
    }
    throw err
  }
    const syncTimestamp = response.headers.get('X-Sync-Timestamp')
    const payload = (await response.json()) as T
    if (!path.startsWith('/auth/')) {
      notifySynced(syncTimestamp)
    }
    if (unsafe && path !== '/auth/refresh/') {
      clearApiCache()
      notifyAuditChanged()
    } else if (cacheKey && ttl > 0) {
      responseCache.set(cacheKey, { data: payload, expiresAt: Date.now() + ttl })
    }
    if (isCacheableGet) {
      void persistGetResponse(path, payload, syncTimestamp)
    }
    return payload
  }

  if (!cacheKey) return execute()

  const task = execute().finally(() => {
    inflightGets.delete(cacheKey)
  })
  inflightGets.set(cacheKey, task)
  return task
}

async function fetchRaw(path: string, options: RequestOptions = {}) {
  const method = options.method ?? 'GET'
  const unsafe = method !== 'GET' && method !== 'HEAD'
  const headers = new Headers()
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData
  if (options.body !== undefined && !isForm) headers.set('Content-Type', 'application/json')
  if (options.auth !== false && accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (options.csrf ?? unsafe) headers.set('X-CSRFToken', await loadCsrf())
  if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey)
  if (options.ifUnmatchedSince) headers.set('If-Unmatched-Since', options.ifUnmatchedSince)

  const response = await fetch(`${API_ROOT}${path}`, {
    method,
    headers,
    credentials: 'include',
    body:
      options.body === undefined
        ? undefined
        : isForm
          ? (options.body as FormData)
          : JSON.stringify(options.body),
  })
  const syncTimestamp = response.headers.get('X-Sync-Timestamp')
  if (response.status === 204) {
    return { status: 204, data: undefined, syncTimestamp }
  }
  if (!response.ok) {
    const err = await readError(response)
    if (response.status === 403 && err.code === 'password_change_required') {
      for (const listener of passwordChangeListeners) listener()
    }
    return {
      status: response.status,
      data: null,
      syncTimestamp,
      code: err.code,
      detail: err.detail,
      serverRecord: err.serverRecord,
    }
  }
  const data = await response.json()
  return { status: response.status, data, syncTimestamp }
}

registerNetworkTransport(async ({ method, path, body, idempotencyKey, ifUnmatchedSince }) => {
  try {
    return await fetchRaw(path, {
      method,
      body,
      idempotencyKey,
      ifUnmatchedSince,
      skipCache: true,
    })
  } catch {
    return {
      status: 0,
      data: null,
      syncTimestamp: null,
      code: 'network_error',
      detail: 'The server could not be reached.',
    }
  }
})

async function loadCsrf() {
  if (csrfToken) return csrfToken
  if (!csrfTask) {
    csrfTask = apiRequest<AuthConfig>('/auth/config/', {
      method: 'GET',
      auth: false,
      csrf: false,
    })
      .then((config) => {
        csrfToken = config.csrf_token
        return config.csrf_token
      })
      .finally(() => {
        csrfTask = null
      })
  }
  return csrfTask
}

export function refreshSession() {
  if (!refreshTask) {
    refreshTask = apiRequest<SessionPayload>('/auth/refresh/', {
      method: 'POST',
      body: {},
      auth: false,
      _retry: true,
    })
      .then((session) => {
        accessToken = session.access
        return session
      })
      .catch((err) => {
        accessToken = null
        clearApiCache()
        if (err && typeof err === 'object' && 'status' in err) {
          const status = (err as { status: number }).status
          if (status === 401 || status === 403) {
            void clearOfflineUser()
          }
        }
        return null
      })
      .finally(() => {
        refreshTask = null
      })
  }
  return refreshTask
}

export async function fetchAuthConfig() {
  const config = await apiRequest<AuthConfig>('/auth/config/', {
    method: 'GET',
    auth: false,
    csrf: false,
  })
  csrfToken = config.csrf_token
  return config
}

export async function loginWithPassword(login: string, password: string) {
  const session = await apiRequest<SessionPayload>('/auth/login/', {
    method: 'POST',
    body: { login, password },
    auth: false,
  })
  accessToken = session.access
  return session
}

export async function loginWithGoogle(idToken: string) {
  const session = await apiRequest<SessionPayload>('/auth/google/', {
    method: 'POST',
    body: { id_token: idToken },
    auth: false,
  })
  accessToken = session.access
  return session
}

export async function logoutRequest() {
  try {
    await apiRequest<void>('/auth/logout/', {
      method: 'POST',
      body: {},
      auth: false,
      _retry: true,
    })
  } catch {
    // The local session still ends when the cookie is missing or already cleared.
  }
  accessToken = null
  clearApiCache()
}

export function fetchSessions() {
  return apiRequest<{ sessions: BrowserSession[] }>('/auth/sessions/', { method: 'GET' })
}

export function revokeSession(sessionId: string) {
  return apiRequest<void>(`/auth/sessions/${sessionId}/`, { method: 'DELETE' })
}

export function acceptInvite(
  body: { token: string; password?: string; id_token?: string; username?: string },
  idempotencyKey: string,
) {
  return apiRequest<SessionPayload>('/auth/invites/accept/', {
    method: 'POST',
    body,
    auth: false,
    idempotencyKey,
  }).then((session) => {
    accessToken = session.access
    return session
  })
}

export function requestPasswordReset(login: string, idempotencyKey: string) {
  return apiRequest<{ detail: string }>('/auth/password-reset/request/', {
    method: 'POST',
    body: { login },
    auth: false,
    idempotencyKey,
  })
}

export function confirmPasswordReset(token: string, password: string, idempotencyKey: string) {
  return apiRequest<{ detail: string }>('/auth/password-reset/confirm/', {
    method: 'POST',
    body: { token, password },
    auth: false,
    idempotencyKey,
  })
}

function parseFilename(header: string | null, fallback: string) {
  if (!header) return fallback
  const match = header.match(/filename="?([^"]+)"?/i)
  return match?.[1] || fallback
}

export async function apiDownloadBlob(
  path: string,
  fallbackFilename: string,
  _retry = false,
): Promise<{ blob: Blob; filename: string }> {
  const headers = new Headers()
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  let response: Response
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      method: 'GET',
      headers,
      credentials: 'include',
    })
  } catch {
    throw new ApiError(0, 'network_error', 'The server could not be reached.', {})
  }
  if (response.status === 401 && !_retry) {
    const session = await refreshSession()
    if (session) return apiDownloadBlob(path, fallbackFilename, true)
    throw await readError(response)
  }
  if (!response.ok) {
    const err = await readError(response)
    if (response.status === 403 && err.code === 'password_change_required') {
      for (const listener of passwordChangeListeners) listener()
    }
    throw err
  }
  const blob = await response.blob()
  const filename = parseFilename(response.headers.get('Content-Disposition'), fallbackFilename)
  return { blob, filename }
}

export function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
