import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Button } from '../components/Button.tsx'
import { useNetworkStatus } from '../hooks/useNetworkStatus.ts'
import { LiberianIdentifierField } from '../components/auth/LiberianIdentifierField.tsx'
import { PasswordField } from '../components/auth/PasswordField.tsx'
import { FieldErrors } from '../components/EmptyState.tsx'
import { GoogleSignInButton } from '../components/GoogleSignInButton.tsx'
import { googleSignInEnabled } from '../utils/google.ts'
import { fieldText, isApiError } from '../service/apiClient.ts'
import { normalizeLoginValue } from '../utils/auth.ts'
import { destinationFor } from './destinations.ts'
import { AuthStageShell } from './AuthStageShell.tsx'

export function LoginScreen() {
  const { status, user, config, login, loginGoogle } = useAuth()
  const { isOnline } = useNetworkStatus()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [loginValue, setLoginValue] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const next = params.get('next') ?? ''
  const schoolName = config?.school_name?.trim() || 'workspace'

  if (status === 'checking') {
    return (
      <AuthStageShell activeTab="signin" onTab={(tab) => navigate(authPath(tab))}>
        <p className="text-xs text-sub">Checking session.</p>
      </AuthStageShell>
    )
  }
  if (status === 'authenticated' && user) {
    if (user.password_change_required) return <Navigate to="/" replace />
    return <Navigate to={destinationFor(next, user.role)} replace />
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const signedIn = await login(normalizeLoginValue(loginValue), password)
      if (signedIn.password_change_required) {
        navigate('/', { replace: true })
        return
      }
      navigate(destinationFor(next, signedIn.role), { replace: true })
    } catch (caught) {
      setError(caught)
    } finally {
      setBusy(false)
    }
  }

  const detail = isApiError(error) ? error.detail : error ? 'Sign-in failed.' : ''

  return (
    <AuthStageShell
      activeTab="signin"
      onTab={(tab) => navigate(authPath(tab))}
      bearStatus={{ busy, hasError: Boolean(error) }}
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-bold tracking-tight text-main">Authenticate to your workspace</h3>
          <p className="text-xs text-sub">
            Sign in using your email, Liberian mobile, student ID, staff ID, or parent username.
          </p>
        </div>
        {!isOnline ? (
          <div className="crm-subtle border crm-border px-3.5 py-2.5 text-xs text-body" role="status">
            You are currently offline. The app shell is ready, and sign-in will resume automatically once your connection returns.
          </div>
        ) : null}
        <form className="space-y-3.5" onSubmit={(event) => void onSubmit(event)}>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-body" htmlFor="auth-login">
              Email, phone, student ID, staff ID, or username
            </label>
            <LiberianIdentifierField
              id="auth-login"
              value={loginValue}
              onChange={setLoginValue}
              placeholder="email, +231…, GI-…, STF-…, or username"
            />
            <FieldErrors messages={fieldText(error, 'login') ? [fieldText(error, 'login')] : []} />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-body" htmlFor="auth-password">
                Password
              </label>
              <button
                type="button"
                className="text-xs font-medium hover:underline"
                style={{ color: 'var(--brand-text)' }}
                onClick={() => navigate('/forgot-password')}
              >
                Forgot password?
              </button>
            </div>
            <PasswordField
              id="auth-password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />
            <FieldErrors messages={fieldText(error, 'password') ? [fieldText(error, 'password')] : []} />
          </div>
          {detail ? <p className="text-xs text-sub">{detail}</p> : null}
          <Button type="submit" className="flex w-full items-center justify-center gap-2 py-2.5 text-xs font-semibold" disabled={busy}>
            <span>{busy ? 'Signing in' : `Sign in to ${schoolName}`}</span>
          </Button>
        </form>
        {googleSignInEnabled(Boolean(config?.google_enabled)) ? (
          <>
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t crm-border" />
              <span className="mx-3 flex-shrink font-mono text-[10px] uppercase tracking-wider text-sub">
                or single sign-on
              </span>
              <div className="flex-grow border-t crm-border" />
            </div>
            <GoogleSignInButton
              onCredential={(idToken) => {
                setBusy(true)
                setError(null)
                void loginGoogle(idToken)
                  .then((signedIn) => {
                    if (signedIn.password_change_required) {
                      navigate('/', { replace: true })
                      return
                    }
                    navigate(destinationFor(next, signedIn.role), { replace: true })
                  })
                  .catch((caught: unknown) => setError(caught))
                  .finally(() => setBusy(false))
              }}
            />
          </>
        ) : null}
      </div>
    </AuthStageShell>
  )
}

function authPath(tab: 'signin' | 'forgot' | 'invite') {
  if (tab === 'forgot') return '/forgot-password'
  if (tab === 'invite') return '/invite'
  return '/login'
}