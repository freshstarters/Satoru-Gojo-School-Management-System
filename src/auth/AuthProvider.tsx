import { useEffect, useState, type ReactNode } from 'react'
import {
  apiRequest,
  fetchAuthConfig,
  loginWithGoogle,
  loginWithPassword,
  logoutRequest,
  onPasswordChangeRequired,
  refreshSession,
  setAccessToken,
  type AuthConfig,
  type PublicUser,
  type SessionPayload,
} from '../service/apiClient.ts'
import { changePassword as changePasswordRequest } from '../service/authAccounts.ts'
import { runTwoWavePrefetch } from '../offline/prefetch.ts'
import { bindOfflineUser, clearOfflineUser } from '../offline/syncEngine.ts'
import { AuthContext, type AuthStatus } from './auth-context.ts'

const SESSION_HINT_KEY = 'gojo_has_session'

function setSessionHint(active: boolean) {
  try {
    if (active) window.localStorage.setItem(SESSION_HINT_KEY, '1')
    else window.localStorage.removeItem(SESSION_HINT_KEY)
  } catch {
    // ignore storage errors
  }
}

function hasSessionHint() {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1'
  } catch {
    return true
  }
}

let bootTask: Promise<{ config: AuthConfig | null; session: SessionPayload | null }> | null = null

function bootSession() {
  if (!bootTask) {
    bootTask = (async () => {
      try {
        const config = await fetchAuthConfig()
        const session = hasSessionHint() ? await refreshSession() : null
        if (!session) setSessionHint(false)
        return { config, session }
      } catch {
        return { config: null, session: null }
      }
    })().finally(() => {
      bootTask = null
    })
  }
  return bootTask
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking')
  const [user, setUser] = useState<PublicUser | null>(null)
  const [config, setConfig] = useState<AuthConfig | null>(null)
  const [configError, setConfigError] = useState('')

  async function loadConfig() {
    setConfigError('')
    try {
      const next = await fetchAuthConfig()
      setConfig(next)
      return next
    } catch {
      setConfigError('The sign-in service could not be reached.')
      return null
    }
  }

  async function hydrateOffline(nextUser: PublicUser) {
    await bindOfflineUser(nextUser)
    void runTwoWavePrefetch(nextUser.role, (path) => apiRequest(path))
  }

  useEffect(() => {
    let cancelled = false
    void bootSession().then((result) => {
      if (cancelled) return
      setConfig(result.config)
      setConfigError(result.config ? '' : 'The sign-in service could not be reached.')
      const nextUser = result.session?.user ?? null
      setUser(nextUser)
      setStatus(result.session ? 'authenticated' : 'anonymous')
      if (nextUser && !nextUser.password_change_required) void hydrateOffline(nextUser)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return onPasswordChangeRequired(() => {
      setUser((prev) => (prev ? { ...prev, password_change_required: true } : prev))
    })
  }, [])

  async function login(loginValue: string, password: string) {
    const session = await loginWithPassword(loginValue, password)
    setSessionHint(true)
    setUser(session.user)
    setStatus('authenticated')
    if (!session.user.password_change_required) void hydrateOffline(session.user)
    return session.user
  }

  async function loginGoogle(idToken: string) {
    const session = await loginWithGoogle(idToken)
    setSessionHint(true)
    setUser(session.user)
    setStatus('authenticated')
    if (!session.user.password_change_required) void hydrateOffline(session.user)
    return session.user
  }

  function adoptSession(next: PublicUser) {
    setSessionHint(true)
    setUser(next)
    setStatus('authenticated')
    if (!next.password_change_required) void hydrateOffline(next)
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    const response = await changePasswordRequest(currentPassword, newPassword)
    if (response.access) setAccessToken(response.access)
    setUser(response.user)
    if (!response.user.password_change_required) void hydrateOffline(response.user)
    return response.user
  }

  async function logout() {
    await clearOfflineUser()
    await logoutRequest()
    setSessionHint(false)
    setUser(null)
    setStatus('anonymous')
  }

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        config,
        configError,
        reloadConfig: loadConfig,
        login,
        loginGoogle,
        adoptSession,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
