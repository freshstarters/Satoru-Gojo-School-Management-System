import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { PasswordField } from '../components/auth/PasswordField.tsx'
import { FieldErrors } from '../components/EmptyState.tsx'
import { useAuth } from '../auth/useAuth.ts'
import { fieldText, isApiError } from '../service/apiClient.ts'
import { AuthStageShell } from './AuthStageShell.tsx'

export function ChangePasswordScreen() {
  const { user, changePassword, logout } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await changePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
    } catch (caught) {
      setError(caught)
    } finally {
      setBusy(false)
    }
  }

  const detail = isApiError(error) ? error.detail : ''

  return (
    <AuthStageShell
      activeTab="change-password"
      showTabs={false}
      bearStatus={{ busy, hasError: Boolean(error) }}
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-bold tracking-tight text-main">Choose a new password</h3>
          <p className="text-xs text-sub">
            {user?.display_name
              ? `${user.display_name}, your office set a temporary password. Choose a new one before opening the workspace.`
              : 'Choose a new password before opening the workspace.'}
          </p>
        </div>
        <form className="space-y-3.5" onSubmit={(event) => void onSubmit(event)}>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-body">Current password</span>
            <PasswordField
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
              inputClassName="crm-input w-full px-3 py-2 text-xs pr-12 font-medium"
            />
            <FieldErrors
              messages={
                fieldText(error, 'current_password') ? [fieldText(error, 'current_password')] : []
              }
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-body">New password</span>
            <PasswordField
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
              inputClassName="crm-input w-full px-3 py-2 text-xs pr-12 font-medium"
            />
            <FieldErrors
              messages={fieldText(error, 'new_password') ? [fieldText(error, 'new_password')] : []}
            />
          </label>
          {detail ? <p className="text-xs text-sub">{detail}</p> : null}
          <Button type="submit" className="w-full py-2.5 text-xs font-semibold" disabled={busy}>
            {busy ? 'Updating' : 'Update password'}
          </Button>
        </form>
        <Button
          variant="secondary"
          className="w-full py-2 text-xs font-medium"
          onClick={() => void logout().then(() => window.location.assign('/login'))}
        >
          Sign out
        </Button>
      </div>
    </AuthStageShell>
  )
}