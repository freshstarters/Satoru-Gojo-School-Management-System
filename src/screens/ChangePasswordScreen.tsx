import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { PasswordField } from '../components/auth/PasswordField.tsx'
import { FieldErrors } from '../components/EmptyState.tsx'
import { useAuth } from '../auth/useAuth.ts'
import { fieldText, isApiError } from '../service/apiClient.ts'

export function ChangePasswordScreen() {
  const { user, config, changePassword, logout } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const schoolName = config?.school_name?.trim() || 'your workspace'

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
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="crm-card w-full max-w-md space-y-4 rounded-2xl p-6 shadow-xl">
        <div>
          <p className="text-xs text-sub">{schoolName}</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-main">Choose a new password</h1>
          <p className="mt-2 text-xs text-sub">
            {user?.display_name
              ? `${user.display_name}, your office set a temporary password. Choose a new one before opening the workspace.`
              : 'Choose a new password before opening the workspace.'}
          </p>
        </div>
        <form className="space-y-3" onSubmit={(event) => void onSubmit(event)}>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-sub">Current password</span>
            <PasswordField
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
              inputClassName="crm-input w-full px-3 py-2 text-xs pr-12"
            />
            <FieldErrors
              messages={
                fieldText(error, 'current_password') ? [fieldText(error, 'current_password')] : []
              }
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-sub">New password</span>
            <PasswordField
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
              inputClassName="crm-input w-full px-3 py-2 text-xs pr-12"
            />
            <FieldErrors
              messages={fieldText(error, 'new_password') ? [fieldText(error, 'new_password')] : []}
            />
          </label>
          {detail ? <p className="text-xs text-sub">{detail}</p> : null}
          <Button type="submit" className="w-full px-3 py-2 text-xs" disabled={busy}>
            {busy ? 'Updating' : 'Update password'}
          </Button>
        </form>
        <Button
          variant="secondary"
          className="w-full px-3 py-2 text-xs"
          onClick={() => void logout().then(() => window.location.assign('/login'))}
        >
          Sign out
        </Button>
      </div>
    </div>
  )
}