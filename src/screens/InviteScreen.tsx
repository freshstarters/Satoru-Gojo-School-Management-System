import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Button } from '../components/Button.tsx'
import { AuthTextField } from '../components/auth/AuthTextField.tsx'
import { PasswordField } from '../components/auth/PasswordField.tsx'
import { FieldErrors } from '../components/EmptyState.tsx'
import { GoogleSignInButton } from '../components/GoogleSignInButton.tsx'
import { googleSignInEnabled } from '../utils/google.ts'
import { useSubmitGuard } from '../hooks/useSubmitGuard.ts'
import { acceptInvite, fieldText, isApiError } from '../service/apiClient.ts'
import { destinationFor } from './destinations.ts'
import { AuthStageShell } from './AuthStageShell.tsx'

export function InviteScreen() {
  const { config, adoptSession } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [token, setToken] = useState(params.get('token') ?? '')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()

  async function submitPassword(event: FormEvent) {
    event.preventDefault()
    const key = guard.claim(`password\n${token}\n${password}\n${username}`)
    if (!key) return
    setBusy(true)
    setError(null)
    try {
      const session = await acceptInvite(
        { token, password, ...(username.trim() ? { username: username.trim() } : {}) },
        key,
      )
      adoptSession(session.user)
      if (session.user.password_change_required) {
        navigate('/', { replace: true })
        return
      }
      navigate(destinationFor('', session.user.role), { replace: true })
    } catch (caught) {
      setError(caught)
    } finally {
      guard.release()
      setBusy(false)
    }
  }

  const detail = isApiError(error) ? error.detail : ''
  const formMessages = isApiError(error) ? (error.fields.non_field_errors ?? []) : []

  return (
    <AuthStageShell
      activeTab="invite"
      onTab={(tab) => navigate(authPath(tab))}
      bearStatus={{ busy, hasError: Boolean(error) }}
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-bold tracking-tight text-main">Accept campus invitation</h3>
          <p className="text-xs text-sub">
            Paste the token from your invite email, then set a password. Google can be used instead of a password.
          </p>
        </div>
        <form className="space-y-3" onSubmit={(event) => void submitPassword(event)}>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-sub">Invite token</span>
            <AuthTextField
              className="crm-input w-full px-3 py-1.5 text-xs"
              value={token}
              onChange={setToken}
            />
            <FieldErrors messages={fieldText(error, 'token') ? [fieldText(error, 'token')] : []} />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-sub">Parent username (parents only)</span>
            <AuthTextField
              className="crm-input w-full px-3 py-1.5 text-xs"
              value={username}
              onChange={setUsername}
              placeholder="e.g. helena.flomo"
            />
            <FieldErrors messages={fieldText(error, 'username') ? [fieldText(error, 'username')] : []} />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-sub">Password</span>
            <PasswordField
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              inputClassName="crm-input w-full px-3 py-1.5 text-xs pr-12"
            />
            <FieldErrors messages={fieldText(error, 'password') ? [fieldText(error, 'password')] : []} />
          </label>
          <FieldErrors messages={formMessages} />
          {detail ? <p className="text-xs text-sub">{detail}</p> : null}
          <Button type="submit" className="w-full px-3 py-1.5 text-xs" disabled={busy}>
            {busy ? 'Activating' : 'Complete setup'}
          </Button>
        </form>
        {googleSignInEnabled(Boolean(config?.google_enabled)) ? (
          <GoogleSignInButton
            onCredential={(idToken) => {
              const key = guard.claim(`google\n${token}\n${idToken}\n${username}`)
              if (!key) return
              setBusy(true)
              setError(null)
              void acceptInvite(
                {
                  token,
                  id_token: idToken,
                  ...(username.trim() ? { username: username.trim() } : {}),
                },
                key,
              )
                .then((session) => {
                  adoptSession(session.user)
                  if (session.user.password_change_required) {
                    navigate('/', { replace: true })
                    return
                  }
                  navigate(destinationFor('', session.user.role), { replace: true })
                })
                .catch((caught: unknown) => setError(caught))
                .finally(() => {
                  guard.release()
                  setBusy(false)
                })
            }}
          />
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