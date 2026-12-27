import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../components/Button.tsx'
import { LiberianIdentifierField } from '../components/auth/LiberianIdentifierField.tsx'
import { FieldErrors } from '../components/EmptyState.tsx'
import { useSubmitGuard } from '../hooks/useSubmitGuard.ts'
import { fieldText, isApiError, requestPasswordReset } from '../service/apiClient.ts'
import { normalizeLoginValue } from '../utils/auth.ts'
import { AuthStageShell } from './AuthStageShell.tsx'

export function ForgotPasswordScreen() {
  const navigate = useNavigate()
  const [loginValue, setLoginValue] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const normalized = normalizeLoginValue(loginValue)
    const key = guard.claim(normalized)
    if (!key) return
    setBusy(true)
    setError(null)
    setMessage('')
    try {
      const response = await requestPasswordReset(normalized, key)
      setMessage(response.detail)
    } catch (caught) {
      setError(caught)
    } finally {
      guard.release()
      setBusy(false)
    }
  }

  return (
    <AuthStageShell
      activeTab="forgot"
      onTab={(tab) => navigate(authPath(tab))}
      bearStatus={{ busy, hasError: Boolean(error) }}
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-bold tracking-tight text-main">Recover your account</h3>
          <p className="text-xs text-sub">Enter your registered email or Liberian mobile number.</p>
        </div>
        <form className="space-y-3.5" onSubmit={(event) => void onSubmit(event)}>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-body">Email or Liberian mobile</label>
            <LiberianIdentifierField value={loginValue} onChange={setLoginValue} />
            <FieldErrors messages={fieldText(error, 'login') ? [fieldText(error, 'login')] : []} />
          </div>
          {message ? <p className="text-xs text-sub">{message}</p> : null}
          {isApiError(error) ? <p className="text-xs text-sub">{error.detail}</p> : null}
          <Button type="submit" className="w-full py-2.5 text-xs font-semibold" disabled={busy}>
            {busy ? 'Sending' : 'Send reset link'}
          </Button>
        </form>
        <Link to="/reset-password" className="text-xs font-medium" style={{ color: 'var(--brand-text)' }}>
          I already have a token
        </Link>
      </div>
    </AuthStageShell>
  )
}

function authPath(tab: 'signin' | 'forgot' | 'invite') {
  if (tab === 'forgot') return '/forgot-password'
  if (tab === 'invite') return '/invite'
  return '/login'
}