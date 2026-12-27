import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { AuthTextField } from '../components/auth/AuthTextField.tsx'
import { PasswordField } from '../components/auth/PasswordField.tsx'
import { FieldErrors } from '../components/EmptyState.tsx'
import { useSubmitGuard } from '../hooks/useSubmitGuard.ts'
import { confirmPasswordReset, fieldText, isApiError } from '../service/apiClient.ts'
import { AuthStageShell } from './AuthStageShell.tsx'

export function ResetPasswordScreen() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [token, setToken] = useState(params.get('token') ?? '')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const key = guard.claim(`${token}\n${password}`)
    if (!key) return
    setBusy(true)
    setError(null)
    try {
      const response = await confirmPasswordReset(token, password, key)
      setMessage(response.detail)
      window.setTimeout(() => navigate('/login', { replace: true }), 600)
    } catch (caught) {
      setError(caught)
    } finally {
      guard.release()
      setBusy(false)
    }
  }

  return (
    <AuthStageShell
      activeTab="reset"
      showTabs={false}
      bearStatus={{ busy, hasError: Boolean(error) }}
      onTab={(tab) => navigate(tab === 'signin' ? '/login' : `/${tab === 'forgot' ? 'forgot-password' : 'invite'}`)}
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-bold tracking-tight text-main">Choose a new password</h3>
          <p className="text-xs text-sub">Paste the reset token from your message and set a new password.</p>
        </div>
        <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-sub">Reset token</span>
            <AuthTextField
              className="crm-input w-full px-3 py-1.5 text-xs"
              value={token}
              onChange={setToken}
            />
            <FieldErrors messages={fieldText(error, 'token') ? [fieldText(error, 'token')] : []} />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-sub">New password</span>
            <PasswordField
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              inputClassName="crm-input w-full px-3 py-1.5 text-xs pr-12"
            />
            <FieldErrors messages={fieldText(error, 'password') ? [fieldText(error, 'password')] : []} />
          </label>
          {message ? <p className="text-xs text-sub">{message}</p> : null}
          {isApiError(error) ? <p className="text-xs text-sub">{error.detail}</p> : null}
          <Button type="submit" className="w-full px-3 py-1.5 text-xs" disabled={busy}>
            {busy ? 'Updating' : 'Update password'}
          </Button>
        </form>
        <Link to="/login" className="text-xs font-medium" style={{ color: 'var(--brand-text)' }}>
          Back to sign in
        </Link>
      </div>
    </AuthStageShell>
  )
}