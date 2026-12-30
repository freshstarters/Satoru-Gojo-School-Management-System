import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/useAuth.ts'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { useSchoolProfile } from '../../school/school-profile.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Drawer } from '../Drawer.tsx'
import { ArrowRightIcon } from '../Icons.tsx'
import { Select } from '../Select.tsx'
import { Subtabs } from '../Subtabs.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import { PortalAccountBlock } from '../account/PortalAccountBlock.tsx'
import { MyPayslipsCard } from './MyPayslipsCard.tsx'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'
import {
  deactivateTeacher,
  reactivateTeacher,
  saveTeacher,
  sendTeacherInvite,
  type StaffRecord,
} from '../../service/teachers.ts'
import type { CampusRecord } from '../../service/settings.ts'

const ROLE_OPTIONS = [
  { value: 'teacher', label: 'Teacher' },
  { value: 'support_staff', label: 'Support Staff' },
  { value: 'registrar', label: 'Registrar' },
  { value: 'business_manager', label: 'Business Manager' },
  { value: 'vice_principal_instruction', label: 'Vice Principal for Instruction' },
  { value: 'vice_principal_student_affairs', label: 'Vice Principal for Student Affairs' },
  { value: 'vice_principal_administration', label: 'Vice Principal for Administration' },
  { value: 'principal', label: 'Principal' },
]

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

export function TeacherInspectorDrawer({
  open,
  staff,
  tab,
  onTab,
  canEdit,
  canChangeRole = canEdit,
  canInvite = canEdit,
  campuses,
  divisions,
  onClose,
  onSaved,
}: {
  open: boolean
  staff: StaffRecord
  tab: string
  onTab: (id: string) => void
  canEdit: boolean
  canChangeRole?: boolean
  canInvite?: boolean
  campuses: CampusRecord[]
  divisions: { id: string; name: string }[]
  onClose: () => void
  onSaved: () => void
}) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const preferences = usePreferences()
  const profile = useSchoolProfile()
  const fxRate = profile.lrdPerUsd ?? 192
  const isSelf = Boolean(user && staff.user_id && user.id === staff.user_id)
  const [fullName, setFullName] = useState(staff.full_name)
  const [role, setRole] = useState(staff.role)
  const [jobTitle, setJobTitle] = useState(staff.job_title)
  const [divisionId, setDivisionId] = useState(staff.division_id ?? '')
  const [campusId, setCampusId] = useState(staff.campus_id ?? '')
  const [qualifications, setQualifications] = useState(staff.qualifications)
  const [phone, setPhone] = useState(staff.phone)
  const [email, setEmail] = useState(staff.email)
  const [portalOverride, setPortalOverride] = useState<{ id: string; value: string } | null>(null)
  const [employmentOverride, setEmploymentOverride] = useState<{ id: string; value: string } | null>(null)
  const portalStatus = portalOverride?.id === staff.id ? portalOverride.value : staff.portal_status
  const employmentStatus =
    employmentOverride?.id === staff.id ? employmentOverride.value : staff.employment_status
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function setPortalStatus(value: string) {
    setPortalOverride({ id: staff.id, value })
  }

  function setEmploymentStatus(value: string) {
    setEmploymentOverride({ id: staff.id, value })
  }

  async function save() {
    if (!canEdit) return
    setBusy(true)
    setError('')
    try {
      const body: Record<string, unknown> = {
        full_name: fullName.trim(),
        job_title: jobTitle.trim(),
        division_id: divisionId || null,
        campus_id: campusId || null,
        qualifications: qualifications.trim(),
        phone: phone.trim(),
        email: email.trim(),
      }
      if (canChangeRole) body.role = role
      const row = await saveTeacher(staff.id, body)
      setPortalStatus(row.portal_status)
      setEmploymentStatus(row.employment_status)
      pushToast('Saved staff member.', 'success')
      onSaved()
    } catch (err) {
      setError(
        fieldText(err, 'email') ||
          fieldText(err, 'phone') ||
          fieldText(err, 'full_name') ||
          fieldText(err, 'division_id') ||
          fieldText(err, 'campus_id') ||
          fieldText(err, 'role') ||
          (isApiError(err) ? err.detail : 'Could not save staff.'),
      )
    } finally {
      setBusy(false)
    }
  }

  async function deactivate() {
    if (!canEdit) return
    setBusy(true)
    setError('')
    try {
      const row = await deactivateTeacher(staff.id)
      setPortalStatus(row.portal_status)
      setEmploymentStatus(row.employment_status)
      pushToast('Staff deactivated.', 'success')
      onSaved()
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not deactivate staff.')
    } finally {
      setBusy(false)
    }
  }

  async function reactivate() {
    if (!canEdit) return
    setBusy(true)
    setError('')
    try {
      const row = await reactivateTeacher(staff.id)
      setPortalStatus(row.portal_status)
      setEmploymentStatus(row.employment_status)
      pushToast('Staff reactivated.', 'success')
      onSaved()
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not reactivate staff.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer open={open} title={staff.full_name} onClose={onClose}>
      <div className="space-y-4 p-4 text-xs">
        <div className="flex items-start justify-between gap-3 border-b crm-border pb-3">
          <div>
            <div className="text-xs text-sub">{staff.staff_code}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={portalTone(portalStatus)}>{portalLabel(portalStatus)}</Badge>
              {employmentStatus === 'inactive' ? <Badge tone="neutral">Employment Inactive</Badge> : null}
            </div>
          </div>
        </div>

        <Subtabs
          tabs={[
            { id: 'profile', label: 'Profile' },
            { id: 'assignments', label: 'Assignments' },
            { id: 'account', label: 'Account' },
          ]}
          value={tab}
          onChange={onTab}
        />

        {tab === 'profile' ? (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block font-medium text-body">Full Name</label>
              <input
                value={fullName}
                disabled={!canEdit}
                onChange={(event) => setFullName(event.target.value)}
                className="crm-input w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-body">Portal Role</label>
              <Select
                value={role}
                ariaLabel="Portal role"
                disabled={!canChangeRole}
                onChange={setRole}
                options={ROLE_OPTIONS}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-body">Job Title</label>
              <input
                value={jobTitle}
                disabled={!canEdit}
                onChange={(event) => setJobTitle(event.target.value)}
                className="crm-input w-full px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-body">Division</label>
                <Select
                  value={divisionId}
                  ariaLabel="Division"
                  disabled={!canEdit}
                  onChange={setDivisionId}
                  options={[{ value: '', label: 'Unassigned' }, ...divisions.map((row) => ({ value: row.id, label: row.name }))]}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-body">Campus</label>
                <Select
                  value={campusId}
                  ariaLabel="Campus"
                  disabled={!canEdit}
                  onChange={setCampusId}
                  options={[{ value: '', label: 'School-wide' }, ...campuses.map((row) => ({ value: row.id, label: row.name }))]}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-body">Qualifications</label>
              <textarea
                value={qualifications}
                disabled={!canEdit}
                onChange={(event) => setQualifications(event.target.value)}
                rows={3}
                className="crm-input w-full p-2.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-body">Phone</label>
              <input
                value={phone}
                disabled={!canEdit}
                onChange={(event) => setPhone(event.target.value)}
                className="crm-input w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-body">Email</label>
              <input
                value={email}
                disabled={!canEdit}
                onChange={(event) => setEmail(event.target.value)}
                className="crm-input w-full px-3 py-2"
              />
            </div>
            {canEdit ? (
              <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={save}>
                Save Staff
              </Button>
            ) : null}
          </div>
        ) : null}

        {tab === 'assignments' ? (
          <div className="space-y-4">
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase text-sub">Homerooms</div>
              {staff.homerooms.length === 0 ? (
                <p className="text-xs text-sub">No homeroom assignments.</p>
              ) : (
                <ul className="space-y-2">
                  {staff.homerooms.map((row) => (
                    <li key={row.id} className="rounded-lg border crm-border px-3 py-2">
                      <div className="font-medium text-main">{row.name}</div>
                      <div className="text-[11px] text-sub">{row.campus_name}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase text-sub">Subjects</div>
              {staff.subjects.length === 0 ? (
                <p className="text-xs text-sub">No subject assignments.</p>
              ) : (
                <ul className="space-y-2">
                  {staff.subjects.map((row) => (
                    <li key={row.id} className="rounded-lg border crm-border px-3 py-2">
                      <div className="font-medium text-main">{row.subject}</div>
                      <div className="text-[11px] text-sub">
                        {row.classroom} · {row.campus_name}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase text-sub">Linked Wards</div>
              {(staff.linked_wards ?? []).length === 0 ? (
                <p className="text-xs text-sub">No linked Teacher&apos;s Wards.</p>
              ) : (
                <ul className="space-y-2">
                  {(staff.linked_wards ?? []).map((ward) => (
                    <li key={ward.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onClose()
                          navigate(`/students/${ward.student_id}`)
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border crm-border px-3 py-2 text-left transition crm-hover"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 font-medium text-main">
                            <span className="truncate">{ward.student_name}</span>
                            <ArrowRightIcon className="h-3 w-3 shrink-0 text-sub" />
                          </div>
                          <div className="text-[11px] text-sub">
                            {ward.student_code}
                            {ward.monthly_installment_lrd != null ? (
                              <span className="num-tabular">
                                {` · ${formatLrd(ward.monthly_installment_lrd)} / mo`}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <Badge
                          tone={
                            ward.status === 'ACTIVE'
                              ? 'success'
                              : ward.status === 'STAFF_INACTIVE_REVIEW'
                                ? 'warn'
                                : 'neutral'
                          }
                        >
                          {ward.status_label}
                        </Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {staff.ward_deduction_summary &&
              staff.ward_deduction_summary.has_compensation ? (
                <div className="mt-2 rounded-lg border crm-border p-2.5 space-y-1">
                  <div className="flex justify-between text-[11px] text-sub num-tabular">
                    <span>
                      Monthly Deduction:{' '}
                      {formatLrd(staff.ward_deduction_summary.current_monthly_deduction_lrd)}
                    </span>
                    <span>
                      Cap: {formatLrd(staff.ward_deduction_summary.max_monthly_deduction_lrd)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full crm-subtle overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        staff.ward_deduction_summary.usage_pct >= 90
                          ? 'bg-amber-500'
                          : 'bg-blue-600'
                      }`}
                      style={{
                        width: `${Math.min(100, staff.ward_deduction_summary.usage_pct)}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
            <p className="text-xs text-sub">Assignments are managed in Classes &amp; Timetable.</p>
          </div>
        ) : null}

        {tab === 'account' ? (
          <div className="space-y-3">
            <PortalAccountBlock
              kind="staff"
              recordId={staff.id}
              fullName={fullName}
              email={email}
              phone={phone}
              portalStatus={portalStatus}
              userId={staff.user_id}
              loginHint={staff.staff_code}
              canEdit={canEdit}
              canInvite={canInvite}
              inactive={employmentStatus === 'inactive'}
              onInvite={async () => {
                const row = await sendTeacherInvite(staff.id)
                setPortalStatus(row.portal_status)
                pushToast('Portal invite sent.', 'success')
                onSaved()
              }}
              onSaved={onSaved}
            />
            {staff.compensation ? (
              <div className="rounded-lg border crm-border p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold uppercase text-sub">
                    Compensation Summary
                  </div>
                  <Button
                    variant="plain"
                    className="text-[11px]"
                    onClick={() => {
                      onClose()
                      navigate('/fees?tab=payroll')
                    }}
                  >
                    Manage Payroll
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs num-tabular">
                  <div>
                    <div className="text-[11px] text-sub">Base Salary</div>
                    <div className="font-semibold text-main">
                      {formatLrd(staff.compensation.base_salary_lrd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-sub">Allowances</div>
                    <div className="text-main">
                      {formatLrd(staff.compensation.allowances_lrd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-sub">LRA / NASSCORP</div>
                    <div className="text-main">
                      {formatLrd(
                        staff.compensation.flat_lra_tax_lrd +
                          staff.compensation.flat_nasscorp_lrd,
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-sub">Est. Net Pay</div>
                    <div className="font-semibold text-main">
                      {formatLrd(staff.compensation.estimated_net_pay_lrd)}
                      {preferences.showUsd ? (
                        <div className="text-[10px] font-normal text-sub">
                          {formatUsdEquivalent(staff.compensation.estimated_net_pay_lrd, fxRate)}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-t crm-border pt-2 text-[11px] text-sub">
                  <span>
                    Method: {staff.compensation.payment_method_label || 'Not specified'}
                    {staff.compensation.account_reference
                      ? ` · ${staff.compensation.account_reference}`
                      : ''}
                  </span>
                  {staff.compensation.effective_date ? (
                    <span className="num-tabular">
                      Effective {staff.compensation.effective_date}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
            {isSelf ? <MyPayslipsCard showUsd={preferences.showUsd} /> : null}
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                {employmentStatus === 'inactive' ? (
                  <Button variant="secondary" className="px-3 py-1.5 text-xs" disabled={busy} onClick={reactivate}>
                    Reactivate
                  </Button>
                ) : (
                  <Button variant="secondary" className="px-3 py-1.5 text-xs text-rose-600" disabled={busy} onClick={deactivate}>
                    Deactivate
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="text-xs text-rose-600">{error}</p> : null}
      </div>
    </Drawer>
  )
}
