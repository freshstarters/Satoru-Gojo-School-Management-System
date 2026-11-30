import { useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  openParentAccount,
  openStaffAccount,
  openStudentAccount,
  resetParentPassword,
  resetStaffPassword,
  resetStudentPassword,
  type ResetPasswordMode,
} from '../../service/authAccounts.ts'
import { copyToClipboard, generateOfficePassword, suggestUsername } from '../../utils/auth.ts'

function portalTone(status: string) {
  if (status === 'active') return 'success' as const
  if (status === 'invited') return 'info' as const
  if (status === 'inactive') return 'neutral' as const
  return 'warn' as const
}

function portalLabel(status: string) {
  if (status === 'not_invited') return 'Not Invited'
  if (status === 'invited') return 'Invited'
  if (status === 'inactive') return 'Inactive'
  return 'Active'
}

type EntityKind = 'staff' | 'student' | 'parent'

export function PortalAccountBlock({
  kind,
  recordId,
  fullName,
  email,
  phone,
  portalStatus,
  userId,
  loginHint,
  portalUsername = '',
  canEdit,
  canInvite,
  inactive,
  onInvite,
  onSaved,
}: {
  kind: EntityKind
  recordId: string
  fullName: string
  email: string
  phone: string
  portalStatus: string
  userId: string | null
  loginHint?: string
  portalUsername?: string
  canEdit: boolean
  canInvite: boolean
  inactive: boolean
  onInvite: () => Promise<void>
  onSaved: () => void
}) {
  const [password, setPassword] = useState('')
  const [usernameOverride, setUsernameOverride] = useState<{ key: string; value: string } | null>(null)
  const usernameKey = `${portalUsername}|${fullName}`
  const username =
    usernameOverride?.key === usernameKey
      ? usernameOverride.value
      : portalUsername || suggestUsername(fullName)

  function setUsername(value: string) {
    setUsernameOverride({ key: usernameKey, value })
  }
  const [resetMode, setResetMode] = useState<ResetPasswordMode>('password')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const passwordAlreadySet = Boolean(userId) && portalStatus === 'active'
  const invitePending = portalStatus === 'invited'
  const isParent = kind === 'parent'

  const showSetPassword = canEdit && !invitePending && (!passwordAlreadySet || isParent)
  const showReset = canEdit && Boolean(userId) && portalStatus !== 'not_invited'
  const showSendInvite =
    canInvite &&
    email.trim() !== '' &&
    (isParent || (!passwordAlreadySet && !invitePending))

  async function runInvite() {
    setBusy(true)
    setError('')
    try {
      await onInvite()
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not send invite.')
    } finally {
      setBusy(false)
    }
  }

  async function openAccount() {
    if (!password.trim()) {
      setError('Enter a password to set.')
      return
    }
    if (isParent && !username.trim()) {
      setError('Enter a parent username.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (kind === 'staff') await openStaffAccount(recordId, password.trim())
      else if (kind === 'student') await openStudentAccount(recordId, password.trim())
      else await openParentAccount(recordId, password.trim(), username.trim())
      pushToast('Portal password set.', 'success')
      setPassword('')
      onSaved()
    } catch (err) {
      setError(
        fieldText(err, 'password') ||
          fieldText(err, 'username') ||
          (isApiError(err) ? err.detail : 'Could not set password.'),
      )
    } finally {
      setBusy(false)
    }
  }

  async function resetAccount() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      let result:
        | Awaited<ReturnType<typeof resetStaffPassword>>
        | Awaited<ReturnType<typeof resetStudentPassword>>
        | Awaited<ReturnType<typeof resetParentPassword>>
      if (kind === 'staff') result = await resetStaffPassword(recordId, resetMode, password.trim())
      else if (kind === 'student') {
        result = await resetStudentPassword(recordId, resetMode, password.trim())
      } else {
        result = await resetParentPassword(recordId, resetMode, password.trim(), username.trim())
      }
      if (resetMode === 'link' && result && 'detail' in result) {
        setMessage(result.detail)
        pushToast('Reset link sent.', 'success')
      } else {
        pushToast('Password reset.', 'success')
        setPassword('')
        onSaved()
      }
    } catch (err) {
      setError(
        fieldText(err, 'password') ||
          fieldText(err, 'login') ||
          (isApiError(err) ? err.detail : 'Could not reset password.'),
      )
    } finally {
      setBusy(false)
    }
  }

  function generatePassword() {
    const next = generateOfficePassword()
    setPassword(next)
  }

  async function copyPassword() {
    if (!password) return
    try {
      await copyToClipboard(password)
      pushToast('Password copied.', 'success')
    } catch {
      pushToast('Could not copy password.', 'danger')
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border crm-border p-3">
        <div className="text-[11px] uppercase text-sub">Portal status</div>
        <div className="mt-1">
          <Badge tone={portalTone(portalStatus)}>{portalLabel(portalStatus)}</Badge>
        </div>
        {loginHint ? (
          <p className="mt-2 font-mono text-[11px] text-sub">Sign-in ID: {loginHint}</p>
        ) : null}
        {phone ? <p className="mt-1 text-[11px] text-sub">Phone: {phone}</p> : null}
        {isParent && portalUsername ? (
          <p className="mt-1 font-mono text-[11px] text-sub">Username: {portalUsername}</p>
        ) : null}
      </div>

      {showSetPassword ? (
        <div className="space-y-2 rounded-lg border crm-border p-3">
          <div className="text-[11px] font-semibold uppercase text-sub">Set portal password</div>
          {isParent ? (
            <div>
              <label className="mb-1 block font-medium text-body">Parent username</label>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="crm-input w-full px-3 py-2"
                placeholder="e.g. helena.flomo"
              />
            </div>
          ) : null}
          <PasswordToolsRow
            password={password}
            onPassword={setPassword}
            onGenerate={generatePassword}
            onCopy={() => void copyPassword()}
          />
          <Button className="px-3 py-1.5 text-xs" disabled={busy} onClick={() => void openAccount()}>
            Set password
          </Button>
        </div>
      ) : null}

      {showReset ? (
        <div className="space-y-2 rounded-lg border crm-border p-3">
          <div className="text-[11px] font-semibold uppercase text-sub">Reset portal access</div>
          <Select
            value={resetMode}
            ariaLabel="Reset mode"
            onChange={(value) => setResetMode(value as ResetPasswordMode)}
            options={[
              { value: 'password', label: 'Set new password (office)' },
              { value: 'link', label: 'Send reset link' },
            ]}
          />
          {resetMode === 'password' ? (
            <PasswordToolsRow
              password={password}
              onPassword={setPassword}
              onGenerate={generatePassword}
              onCopy={() => void copyPassword()}
            />
          ) : (
            <p className="text-xs text-sub">Sends the same recovery message as forgot-password.</p>
          )}
          <Button
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            disabled={busy}
            onClick={() => void resetAccount()}
          >
            {resetMode === 'link' ? 'Send reset link' : 'Reset password'}
          </Button>
        </div>
      ) : null}

      {showSendInvite ? (
        <Button
          className="px-3 py-1.5 text-xs"
          disabled={busy || inactive || !email.trim()}
          onClick={() => void runInvite()}
        >
          Send portal invite
        </Button>
      ) : null}

      {message ? <p className="text-xs text-sub">{message}</p> : null}
      {error ? <p className="text-xs text-rose-600">{error}</p> : null}
    </div>
  )
}

function PasswordToolsRow({
  password,
  onPassword,
  onGenerate,
  onCopy,
}: {
  password: string
  onPassword: (value: string) => void
  onGenerate: () => void
  onCopy: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        value={password}
        onChange={(event) => onPassword(event.target.value)}
        className="crm-input min-w-0 flex-1 px-3 py-2"
        autoComplete="off"
      />
      <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onGenerate}>
        Generate
      </Button>
      <Button variant="secondary" className="px-3 py-1.5 text-xs" disabled={!password} onClick={onCopy}>
        Copy
      </Button>
    </div>
  )
}