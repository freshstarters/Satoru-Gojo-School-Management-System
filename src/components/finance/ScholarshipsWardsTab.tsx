import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AsyncSelect, type AsyncSelectResult } from '../AsyncSelect.tsx'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { Checkbox } from '../Checkbox.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  createScholarshipProgram,
  createStaffWardAssignment,
  deleteScholarshipProgram,
  fetchScholarshipPrograms,
  fetchStaffWardAssignments,
  fetchStudentScholarships,
  grantStudentScholarship,
  resolveStaffWardAssignment,
  revokeStudentScholarship,
  updateScholarshipProgram,
  updateStaffWardPolicy,
  upsertStaffCompensation,
  type ConcessionType,
  type ScholarshipProgramRecord,
  type StaffWardAssignmentRecord,
  type StaffWardCapSummaryRecord,
  type StaffWardPolicyRecord,
  type StudentScholarshipRecord,
} from '../../service/finance.ts'
import { fetchStudents } from '../../service/students.ts'
import { fetchTeachers } from '../../service/teachers.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'

function wardTone(status: string) {
  if (status === 'ACTIVE') return 'success' as const
  if (status === 'STAFF_INACTIVE_REVIEW') return 'warn' as const
  if (status === 'COMPLETED') return 'info' as const
  return 'neutral' as const
}

function programValueLabel(program: ScholarshipProgramRecord) {
  if (program.concession_type === 'FIXED_LRD') return formatLrd(program.value)
  if (program.concession_type === 'PERCENT_TUITION') return `${program.value}% of Tuition`
  return `${program.value}% of Total`
}

export function ScholarshipsWardsTab({
  academicYearId,
  fxRate,
  showUsd,
  search,
  onChanged,
}: {
  academicYearId: string
  fxRate: number
  showUsd: boolean
  search: string
  onChanged: () => void
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const schStatusFilter = searchParams.get('sch_status') || ''
  const wardStatusFilter = searchParams.get('ward_status') || ''

  const patchSchParams = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(searchParams)
      for (const [key, value] of Object.entries(patch)) {
        if (!value) next.delete(key)
        else next.set(key, value)
      }
      setSearchParams(next, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [canWrite, setCanWrite] = useState(false)
  const [masked, setMasked] = useState(false)

  const [programs, setPrograms] = useState<ScholarshipProgramRecord[]>([])
  const [scholarships, setScholarships] = useState<StudentScholarshipRecord[]>([])
  const [policy, setPolicy] = useState<StaffWardPolicyRecord | null>(null)
  const [wards, setWards] = useState<StaffWardAssignmentRecord[]>([])
  const [staffSummaries, setStaffSummaries] = useState<StaffWardCapSummaryRecord[]>([])

  // Modals
  const [programModalOpen, setProgramModalOpen] = useState(false)
  const [editingProgram, setEditingProgram] = useState<ScholarshipProgramRecord | null>(null)
  const [grantModalOpen, setGrantModalOpen] = useState(false)
  const [revokingSch, setRevokingSch] = useState<StudentScholarshipRecord | null>(null)
  const [assignWardOpen, setAssignWardOpen] = useState(false)
  const [resolvingWard, setResolvingWard] = useState<StaffWardAssignmentRecord | null>(null)

  const loadAll = useCallback(async () => {
    setError('')
    try {
      const [progRes, schRes, wardRes] = await Promise.all([
        fetchScholarshipPrograms(),
        fetchStudentScholarships({
          academic_year_id: academicYearId || undefined,
          status: schStatusFilter || undefined,
          q: search.trim() || undefined,
        }),
        fetchStaffWardAssignments({
          academic_year_id: academicYearId || undefined,
          status: wardStatusFilter || undefined,
          q: search.trim() || undefined,
        }),
      ])
      setPrograms(progRes.results)
      setScholarships(schRes.results)
      setPolicy(wardRes.policy)
      setWards(wardRes.results)
      setStaffSummaries(wardRes.staff_summaries || [])
      setCanWrite(Boolean(schRes.can_write))
      setMasked(Boolean(schRes.financial_masked))
    } catch (caught) {
      setError(isApiError(caught) ? caught.detail : 'Could not load scholarships and wards.')
    } finally {
      setLoading(false)
    }
  }, [academicYearId, search, schStatusFilter, wardStatusFilter])

  useEffect(() => {
    let cancelled = false
    void Promise.all([
      fetchScholarshipPrograms(),
      fetchStudentScholarships({
        academic_year_id: academicYearId || undefined,
        status: schStatusFilter || undefined,
        q: search.trim() || undefined,
      }),
      fetchStaffWardAssignments({
        academic_year_id: academicYearId || undefined,
        status: wardStatusFilter || undefined,
        q: search.trim() || undefined,
      }),
    ])
      .then(([progRes, schRes, wardRes]) => {
        if (cancelled) return
        setError('')
        setPrograms(progRes.results)
        setScholarships(schRes.results)
        setPolicy(wardRes.policy)
        setWards(wardRes.results)
        setStaffSummaries(wardRes.staff_summaries || [])
        setCanWrite(Boolean(schRes.can_write))
        setMasked(Boolean(schRes.financial_masked))
      })
      .catch((caught) => {
        if (cancelled) return
        setError(isApiError(caught) ? caught.detail : 'Could not load scholarships and wards.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [academicYearId, search, schStatusFilter, wardStatusFilter])

  const reviewCount = useMemo(
    () => wards.filter((w) => w.status === 'STAFF_INACTIVE_REVIEW').length,
    [wards],
  )

  const moneyText = (lrd: number | null) => {
    if (lrd == null) return 'Masked'
    const base = formatLrd(lrd)
    return showUsd ? `${base} (${formatUsdEquivalent(lrd, fxRate)})` : base
  }

  async function handleRefresh() {
    await loadAll()
    onChanged()
  }

  if (loading) {
    return <LoadingState variant="skeleton" rows={6} label="Loading scholarships and wards..." />
  }
  if (error) {
    return <ErrorState onRetry={loadAll}>{error}</ErrorState>
  }

  return (
    <div className="space-y-5">
      {reviewCount > 0 ? (
        <button
          type="button"
          onClick={() =>
            patchSchParams({
              ward_status:
                wardStatusFilter === 'STAFF_INACTIVE_REVIEW' ? null : 'STAFF_INACTIVE_REVIEW',
            })
          }
          className="w-full rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-left text-xs text-amber-800 transition hover:bg-amber-500/15 dark:text-amber-200"
        >
          {reviewCount} Teacher&apos;s Ward assignment{reviewCount > 1 ? 's require' : ' requires'} billing review because the linked staff member is inactive.{' '}
          <span className="font-semibold underline">
            {wardStatusFilter === 'STAFF_INACTIVE_REVIEW'
              ? 'Show all statuses'
              : 'Filter flagged wards'}
          </span>
        </button>
      ) : null}

      {/* Scholarship Programs */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-main">Scholarship &amp; Concession Programs</h2>
            <p className="text-xs text-sub">
              Reusable fixed LRD or percentage concessions off Tuition or Total Fees.
            </p>
          </div>
          {canWrite ? (
            <Button
              className="px-3 py-1.5 text-xs"
              onClick={() => {
                setEditingProgram(null)
                setProgramModalOpen(true)
              }}
            >
              + New Program
            </Button>
          ) : null}
        </div>
        {programs.length === 0 ? (
          <EmptyState>
            No scholarship programs yet. Create a named scholarship or concession program to begin awarding students.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b crm-border text-[11px] uppercase text-sub">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Program</th>
                  <th className="py-2 pr-3">Concession</th>
                  <th className="py-2 pr-3">Active Grants</th>
                  <th className="py-2 pr-3">Status</th>
                  {canWrite ? <th className="py-2 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {programs.map((program) => (
                  <tr key={program.id} className="border-b crm-border last:border-b-0">
                    <td className="py-2.5 pr-3 font-medium text-main">{program.code}</td>
                    <td className="py-2.5 pr-3 text-body">{program.name}</td>
                    <td className="py-2.5 pr-3 num-tabular text-main">{programValueLabel(program)}</td>
                    <td className="py-2.5 pr-3 num-tabular text-body">{program.active_assignments_count ?? 0}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={program.is_active ? 'success' : 'neutral'}>
                        {program.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    {canWrite ? (
                      <td className="py-2.5 text-right space-x-2">
                        <Button
                          variant="secondary"
                          className="px-2 py-1 text-[11px]"
                          onClick={() => {
                            setEditingProgram(program)
                            setProgramModalOpen(true)
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          className="px-2 py-1 text-[11px] text-rose-600"
                          onClick={async () => {
                            try {
                              const res = await deleteScholarshipProgram(program.id)
                              pushToast(
                                res.deactivated
                                  ? `${program.name} deactivated.`
                                  : `${program.name} deleted.`,
                                'success',
                              )
                              await handleRefresh()
                            } catch (caught) {
                              pushToast(isApiError(caught) ? caught.detail : 'Could not update program.', 'danger')
                            }
                          }}
                        >
                          {program.active_assignments_count ? 'Deactivate' : 'Delete'}
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Student Scholarships */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-main">Student Scholarships</h2>
            <p className="text-xs text-sub">
              Awarded concessions apply immediately to the student&apos;s active invoice.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-36">
              <Select
                ariaLabel="Filter scholarships by status"
                value={schStatusFilter}
                onChange={(val) => patchSchParams({ sch_status: val || null })}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'REVOKED', label: 'Revoked' },
                ]}
              />
            </div>
            {canWrite ? (
              <Button className="px-3 py-1.5 text-xs" onClick={() => setGrantModalOpen(true)}>
                + Award Scholarship
              </Button>
            ) : null}
          </div>
        </div>
        {scholarships.length === 0 ? (
          <EmptyState>No student scholarships awarded yet.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b crm-border text-[11px] uppercase text-sub">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Program</th>
                  <th className="py-2 pr-3">Invoice</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Reason</th>
                  <th className="py-2 pr-3">Status</th>
                  {canWrite ? <th className="py-2 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {scholarships.map((row) => (
                  <tr key={row.id} className="border-b crm-border last:border-b-0">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-main">{row.student_name}</div>
                      <div className="text-[11px] text-sub">{row.student_code} · {row.campus_name}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-body">{row.program_name}</td>
                    <td className="py-2.5 pr-3 text-body">{row.invoice_number || '-'}</td>
                    <td className="py-2.5 pr-3 num-tabular font-medium text-main">
                      {moneyText(row.computed_amount_lrd)}
                    </td>
                    <td className="py-2.5 pr-3 max-w-xs truncate text-sub" title={row.reason}>
                      {row.reason}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={row.status === 'ACTIVE' ? 'success' : 'neutral'}>
                        {row.status_label}
                      </Badge>
                    </td>
                    {canWrite ? (
                      <td className="py-2.5 text-right">
                        {row.status === 'ACTIVE' ? (
                          <Button
                            variant="secondary"
                            className="px-2 py-1 text-[11px] text-rose-600"
                            onClick={() => setRevokingSch(row)}
                          >
                            Revoke
                          </Button>
                        ) : (
                          <span className="text-[11px] text-sub">Revoked</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Teacher's Ward Policy */}
      {policy ? (
        <WardPolicyCard policy={policy} canWrite={canWrite} onSaved={handleRefresh} />
      ) : null}

      {/* Teacher's Ward Assignments & Salary Cap Usage */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-main">Teacher&apos;s Ward Assignments</h2>
            <p className="text-xs text-sub">
              Salary-capped monthly payroll deductions with automatic staff-backed Exam Clearance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48">
              <Select
                ariaLabel="Filter wards by status"
                value={wardStatusFilter}
                onChange={(val) => patchSchParams({ ward_status: val || null })}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'STAFF_INACTIVE_REVIEW', label: 'Staff Inactive Review' },
                  { value: 'COMPLETED', label: 'Completed' },
                  { value: 'REVOKED', label: 'Revoked' },
                ]}
              />
            </div>
            {canWrite ? (
              <Button className="px-3 py-1.5 text-xs" onClick={() => setAssignWardOpen(true)}>
                + Assign Staff Ward
              </Button>
            ) : null}
          </div>
        </div>

        {!masked && staffSummaries.filter((s) => s.active_ward_count > 0).length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {staffSummaries
              .filter((s) => s.active_ward_count > 0)
              .map((summary) => (
                <div key={summary.staff_id} className="rounded-lg border crm-border p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium text-xs text-main truncate">{summary.staff_name}</div>
                    <Badge tone={summary.usage_pct >= 90 ? 'warn' : 'info'}>
                      {summary.active_ward_count}/{summary.max_wards_per_staff} wards
                    </Badge>
                  </div>
                  <div className="flex justify-between text-[11px] text-sub num-tabular">
                    <span>{formatLrd(summary.current_monthly_deduction_lrd)} / mo</span>
                    <span>Cap {formatLrd(summary.max_monthly_deduction_lrd)}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full crm-subtle overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        summary.usage_pct >= 90 ? 'bg-amber-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${Math.min(100, summary.usage_pct)}%` }}
                    />
                  </div>
                </div>
              ))}
          </div>
        ) : null}

        {wards.length === 0 ? (
          <EmptyState>No Teacher&apos;s Ward assignments yet.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b crm-border text-[11px] uppercase text-sub">
                  <th className="py-2 pr-3">Staff Member</th>
                  <th className="py-2 pr-3">Ward Student</th>
                  <th className="py-2 pr-3">Discount</th>
                  <th className="py-2 pr-3">Monthly / Mo</th>
                  <th className="py-2 pr-3">Remaining</th>
                  <th className="py-2 pr-3">Status</th>
                  {canWrite ? <th className="py-2 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {wards.map((row) => (
                  <tr key={row.id} className="border-b crm-border last:border-b-0">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-main">{row.staff_name}</div>
                      <div className="text-[11px] text-sub">{row.staff_code} · {row.staff_role_label}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-main">{row.student_name}</div>
                      <div className="text-[11px] text-sub">{row.student_code} · {row.invoice_number || '-'}</div>
                    </td>
                    <td className="py-2.5 pr-3 num-tabular text-body">
                      {moneyText(row.discount_amount_lrd)}
                    </td>
                    <td className="py-2.5 pr-3 num-tabular font-medium text-main">
                      {moneyText(row.monthly_installment_lrd)}
                    </td>
                    <td className="py-2.5 pr-3 num-tabular text-body">
                      {moneyText(row.remaining_covered_lrd)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={wardTone(row.status)}>{row.status_label}</Badge>
                    </td>
                    {canWrite ? (
                      <td className="py-2.5 text-right">
                        {row.status === 'ACTIVE' || row.status === 'STAFF_INACTIVE_REVIEW' ? (
                          <Button
                            variant="secondary"
                            className="px-2 py-1 text-[11px]"
                            onClick={() => setResolvingWard(row)}
                          >
                            {row.status === 'STAFF_INACTIVE_REVIEW' ? 'Resolve' : 'Manage'}
                          </Button>
                        ) : (
                          <span className="text-[11px] text-sub">{row.status_label}</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {programModalOpen ? (
        <ProgramModal
          program={editingProgram}
          onClose={() => setProgramModalOpen(false)}
          onSaved={async () => {
            setProgramModalOpen(false)
            await handleRefresh()
          }}
        />
      ) : null}

      {grantModalOpen ? (
        <GrantScholarshipModal
          academicYearId={academicYearId}
          programs={programs.filter((p) => p.is_active)}
          onClose={() => setGrantModalOpen(false)}
          onSaved={async () => {
            setGrantModalOpen(false)
            await handleRefresh()
          }}
        />
      ) : null}

      {revokingSch ? (
        <RevokeScholarshipModal
          scholarship={revokingSch}
          onClose={() => setRevokingSch(null)}
          onSaved={async () => {
            setRevokingSch(null)
            await handleRefresh()
          }}
        />
      ) : null}

      {assignWardOpen && policy ? (
        <AssignWardModal
          academicYearId={academicYearId}
          policy={policy}
          staffSummaries={staffSummaries}
          onClose={() => setAssignWardOpen(false)}
          onSalaryUpdated={(updated) => {
            setStaffSummaries((prev) => {
              const exists = prev.some((s) => s.staff_id === updated.staff_id)
              return exists
                ? prev.map((s) => (s.staff_id === updated.staff_id ? updated : s))
                : [...prev, updated]
            })
            void loadAll()
          }}
          onSaved={async () => {
            setAssignWardOpen(false)
            await handleRefresh()
          }}
        />
      ) : null}

      {resolvingWard ? (
        <ResolveWardModal
          ward={resolvingWard}
          onClose={() => setResolvingWard(null)}
          onSaved={async () => {
            setResolvingWard(null)
            await handleRefresh()
          }}
        />
      ) : null}
    </div>
  )
}

function WardPolicyCard({
  policy,
  canWrite,
  onSaved,
}: {
  policy: StaffWardPolicyRecord
  canWrite: boolean
  onSaved: () => Promise<void>
}) {
  const { isOnline } = useNetworkStatus()
  const [maxWards, setMaxWards] = useState(String(policy.max_wards_per_staff))
  const [maxPct, setMaxPct] = useState(String(policy.max_salary_deduction_pct))
  const [discPct, setDiscPct] = useState(String(policy.ward_discount_pct))
  const [scope, setScope] = useState<'TUITION_ONLY' | 'TOTAL_FEES'>(policy.discount_scope)
  const [months, setMonths] = useState(String(policy.installment_months))
  const [autoClear, setAutoClear] = useState(policy.auto_clear_exams)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function save() {
    setBusy(true)
    setErr('')
    try {
      await updateStaffWardPolicy({
        max_wards_per_staff: Number(maxWards),
        max_salary_deduction_pct: maxPct,
        ward_discount_pct: discPct,
        discount_scope: scope,
        installment_months: Number(months),
        auto_clear_exams: autoClear,
      })
      pushToast("Teacher's Ward policy updated.", 'success')
      await onSaved()
    } catch (caught) {
      setErr(isApiError(caught) ? caught.detail : 'Could not save policy.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-main">Teacher&apos;s Ward Policy Rules</h2>
        <p className="text-xs text-sub">
          Applies prospectively to new assignments. Toggling auto-clear exams updates active wards immediately.
        </p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
        <div>
          <label className="mb-1 block font-medium text-body">Max Wards / Staff</label>
          <input
            type="number"
            min={1}
            max={20}
            disabled={!canWrite}
            value={maxWards}
            onChange={(e) => setMaxWards(e.target.value)}
            className="crm-input w-full px-2.5 py-1.5 num-tabular"
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Max Deduction %</label>
          <input
            type="number"
            min={1}
            max={100}
            step="0.5"
            disabled={!canWrite}
            value={maxPct}
            onChange={(e) => setMaxPct(e.target.value)}
            className="crm-input w-full px-2.5 py-1.5 num-tabular"
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Ward Discount %</label>
          <input
            type="number"
            min={0}
            max={100}
            step="0.5"
            disabled={!canWrite}
            value={discPct}
            onChange={(e) => setDiscPct(e.target.value)}
            className="crm-input w-full px-2.5 py-1.5 num-tabular"
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Discount Scope</label>
          <Select
            ariaLabel="Ward discount scope"
            disabled={!canWrite}
            value={scope}
            onChange={(v) => setScope(v as 'TUITION_ONLY' | 'TOTAL_FEES')}
            options={[
              { value: 'TUITION_ONLY', label: 'Tuition Only' },
              { value: 'TOTAL_FEES', label: 'Total Fees' },
            ]}
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Installment Months</label>
          <input
            type="number"
            min={1}
            max={12}
            disabled={!canWrite}
            value={months}
            onChange={(e) => setMonths(e.target.value)}
            className="crm-input w-full px-2.5 py-1.5 num-tabular"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Checkbox
          disabled={!canWrite || !isOnline}
          checked={autoClear}
          onChange={setAutoClear}
          label={<span className="text-xs text-body">Auto-clear exams for active Teacher&apos;s Wards (staff-backed clearance)</span>}
        />
        {canWrite ? (
          <Button className="px-3 py-1.5 text-xs" loading={busy} disabled={!isOnline} onClick={save}>
            Save Policy
          </Button>
        ) : null}
      </div>
      {err ? <p className="text-xs text-rose-600">{err}</p> : null}
    </Card>
  )
}

function ProgramModal({
  program,
  onClose,
  onSaved,
}: {
  program: ScholarshipProgramRecord | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [name, setName] = useState(program?.name ?? '')
  const [code, setCode] = useState(program?.code ?? '')
  const [concessionType, setConcessionType] = useState<ConcessionType>(
    program?.concession_type ?? 'PERCENT_TUITION',
  )
  const [value, setValue] = useState(program ? String(program.value) : '')
  const [isActive, setIsActive] = useState(program?.is_active ?? true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    setBusy(true)
    setErr('')
    try {
      if (program) {
        await updateScholarshipProgram(program.id, {
          name: name.trim(),
          code: code.trim(),
          concession_type: concessionType,
          value,
          is_active: isActive,
        })
        pushToast('Scholarship program updated.', 'success')
      } else {
        await createScholarshipProgram({
          name: name.trim(),
          code: code.trim(),
          concession_type: concessionType,
          value,
          is_active: isActive,
        })
        pushToast('Scholarship program created.', 'success')
      }
      await onSaved()
    } catch (caught) {
      setErr(
        fieldText(caught, 'code') ||
          fieldText(caught, 'name') ||
          fieldText(caught, 'value') ||
          (isApiError(caught) ? caught.detail : 'Could not save scholarship program.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={program ? 'Edit Scholarship Program' : 'New Scholarship Program'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={submit}>
            {program ? 'Save Changes' : 'Create Program'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Program Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Academic Merit Scholarship"
              className="crm-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Code</label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="MERIT"
              className="crm-input w-full px-3 py-2"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Concession Type</label>
            <Select
              ariaLabel="Concession type"
              value={concessionType}
              onChange={(v) => setConcessionType(v as ConcessionType)}
              options={[
                { value: 'FIXED_LRD', label: 'Fixed LRD Amount' },
                { value: 'PERCENT_TUITION', label: '% of Tuition' },
                { value: 'PERCENT_TOTAL', label: '% of Total Fees' },
              ]}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">
              {concessionType === 'FIXED_LRD' ? 'Amount (LRD)' : 'Percentage (%)'}
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
        </div>
        <Checkbox
          checked={isActive}
          onChange={setIsActive}
          label="Active (available for new student awards)"
        />
        {err ? <p className="text-rose-600">{err}</p> : null}
      </div>
    </Modal>
  )
}

function GrantScholarshipModal({
  academicYearId,
  programs,
  onClose,
  onSaved,
}: {
  academicYearId: string
  programs: ScholarshipProgramRecord[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [studentId, setStudentId] = useState('')
  const [studentLabel, setStudentLabel] = useState('')
  const [programId, setProgramId] = useState(programs[0]?.id ?? '')
  const [customAmount, setCustomAmount] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const loadStudentOptions = useCallback(async (query: string): Promise<AsyncSelectResult> => {
    const res = await fetchStudents({
      q: query || undefined,
      page: 1,
      page_size: 25,
    })
    return {
      totalCount: res.count,
      options: res.results.map((s) => ({
        value: s.id,
        label: `${s.full_name} (${s.student_code})`,
        subtitle: [s.classroom_name, s.campus_name].filter(Boolean).join(' · '),
      })),
    }
  }, [])

  async function submit() {
    setBusy(true)
    setErr('')
    try {
      await grantStudentScholarship({
        student_id: studentId,
        program_id: programId,
        academic_year_id: academicYearId || undefined,
        custom_amount_lrd: customAmount.trim() || undefined,
        reason: reason.trim(),
      })
      pushToast('Scholarship awarded and invoice updated.', 'success')
      await onSaved()
    } catch (caught) {
      setErr(
        fieldText(caught, 'student_id') ||
          fieldText(caught, 'program_id') ||
          fieldText(caught, 'custom_amount_lrd') ||
          fieldText(caught, 'reason') ||
          (isApiError(caught) ? caught.detail : 'Could not award scholarship.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Award Student Scholarship"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={submit}>
            Award Scholarship
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div>
          <label className="mb-1 block font-medium text-body">Student</label>
          <AsyncSelect
            ariaLabel="Select student"
            value={studentId}
            selectedLabel={studentLabel}
            placeholder="Search student by name or ID..."
            searchPlaceholder="Type student name or GJS code..."
            loadOptions={loadStudentOptions}
            onChange={(val, opt) => {
              setStudentId(val)
              setStudentLabel(opt?.label ?? '')
            }}
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Program</label>
          <Select
            ariaLabel="Select scholarship program"
            value={programId}
            onChange={setProgramId}
            options={programs.map((p) => ({
              value: p.id,
              label: `${p.name} — ${programValueLabel(p)}`,
            }))}
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">
            Custom Amount Override (LRD, optional)
          </label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={customAmount}
            onChange={(e) => setCustomAmount(e.target.value)}
            placeholder="Leave blank to use program formula"
            className="crm-input w-full px-3 py-2 num-tabular"
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Approval Reason</label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Committee approval note or eligibility justification"
            className="crm-input w-full p-2.5"
          />
        </div>
        {err ? <p className="text-rose-600">{err}</p> : null}
      </div>
    </Modal>
  )
}

function RevokeScholarshipModal({
  scholarship,
  onClose,
  onSaved,
}: {
  scholarship: StudentScholarshipRecord
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit() {
    setBusy(true)
    setErr('')
    try {
      await revokeStudentScholarship(scholarship.id, reason.trim())
      pushToast('Scholarship revoked and invoice recalculated.', 'success')
      await onSaved()
    } catch (caught) {
      setErr(
        fieldText(caught, 'reason') ||
          (isApiError(caught) ? caught.detail : 'Could not revoke scholarship.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`Revoke ${scholarship.program_name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={submit}>
            Confirm Revoke
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <p className="text-sub">
          Revoking this scholarship for <span className="font-medium text-main">{scholarship.student_name}</span> will recalculate their invoice balance and exam clearance immediately.
        </p>
        <div>
          <label className="mb-1 block font-medium text-body">Revocation Reason</label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for revoking this concession"
            className="crm-input w-full p-2.5"
          />
        </div>
        {err ? <p className="text-rose-600">{err}</p> : null}
      </div>
    </Modal>
  )
}

function AssignWardModal({
  academicYearId,
  policy,
  staffSummaries,
  onClose,
  onSalaryUpdated,
  onSaved,
}: {
  academicYearId: string
  policy: StaffWardPolicyRecord
  staffSummaries: StaffWardCapSummaryRecord[]
  onClose: () => void
  onSalaryUpdated: (updated: StaffWardCapSummaryRecord) => void
  onSaved: () => Promise<void>
}) {
  const [staffId, setStaffId] = useState('')
  const [staffLabel, setStaffLabel] = useState('')
  const [studentId, setStudentId] = useState('')
  const [studentLabel, setStudentLabel] = useState('')
  const [monthlyOverride, setMonthlyOverride] = useState('')
  const [notes, setNotes] = useState('')
  const [baseSalaryInput, setBaseSalaryInput] = useState('')
  const [salaryBusy, setSalaryBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const loadStaffOptions = useCallback(async (query: string): Promise<AsyncSelectResult> => {
    const res = await fetchTeachers({
      q: query || undefined,
      employment_status: 'active',
      page: 1,
      page_size: 25,
    })
    return {
      totalCount: res.count,
      options: res.results.map((s) => ({
        value: s.id,
        label: `${s.full_name} (${s.staff_code})`,
        subtitle: [s.job_title || s.role_label, s.campus_name || 'School-wide'].filter(Boolean).join(' · '),
      })),
    }
  }, [])

  const loadStudentOptions = useCallback(async (query: string): Promise<AsyncSelectResult> => {
    const res = await fetchStudents({
      q: query || undefined,
      page: 1,
      page_size: 25,
    })
    return {
      totalCount: res.count,
      options: res.results.map((s) => ({
        value: s.id,
        label: `${s.full_name} (${s.student_code})`,
        subtitle: [s.classroom_name, s.campus_name].filter(Boolean).join(' · '),
      })),
    }
  }, [])

  const selectedSummary = useMemo(
    () => staffSummaries.find((s) => s.staff_id === staffId) ?? null,
    [staffSummaries, staffId],
  )

  const projectedMonthly =
    (selectedSummary?.current_monthly_deduction_lrd ?? 0) +
    (Number(monthlyOverride) > 0 ? Number(monthlyOverride) : 0)
  const ceiling = selectedSummary?.max_monthly_deduction_lrd ?? 0
  const projectedPct = ceiling > 0 ? Math.min(100, (projectedMonthly / ceiling) * 100) : 0

  async function saveBaseSalary() {
    if (!staffId || !baseSalaryInput) return
    setSalaryBusy(true)
    setErr('')
    try {
      const updated = await upsertStaffCompensation(staffId, {
        base_salary_lrd: baseSalaryInput,
        academic_year_id: academicYearId || undefined,
      })
      pushToast('Staff base salary saved.', 'success')
      setBaseSalaryInput('')
      onSalaryUpdated(updated)
    } catch (caught) {
      setErr(
        fieldText(caught, 'base_salary_lrd') ||
          (isApiError(caught) ? caught.detail : 'Could not save base salary.'),
      )
    } finally {
      setSalaryBusy(false)
    }
  }

  async function submit() {
    setBusy(true)
    setErr('')
    try {
      await createStaffWardAssignment({
        staff_id: staffId,
        student_id: studentId,
        academic_year_id: academicYearId || undefined,
        monthly_installment_lrd: monthlyOverride.trim() || undefined,
        notes: notes.trim(),
      })
      pushToast("Teacher's Ward assigned and invoice updated.", 'success')
      await onSaved()
    } catch (caught) {
      setErr(
        fieldText(caught, 'staff_id') ||
          fieldText(caught, 'student_id') ||
          fieldText(caught, 'monthly_installment_lrd') ||
          (isApiError(caught) ? caught.detail : "Could not assign Teacher's Ward."),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Assign Teacher's Ward"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={submit}>
            Assign Ward
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div>
          <label className="mb-1 block font-medium text-body">Staff Member (Active)</label>
          <AsyncSelect
            ariaLabel="Select staff member"
            value={staffId}
            selectedLabel={staffLabel}
            placeholder="Search active staff by name or ID..."
            searchPlaceholder="Type staff name or STF code..."
            loadOptions={loadStaffOptions}
            onChange={(val, opt) => {
              setStaffId(val)
              setStaffLabel(opt?.label ?? '')
            }}
          />
        </div>

        {staffId ? (
          <div className="rounded-lg border crm-border p-3 space-y-2">
            {selectedSummary?.has_compensation ? (
              <>
                <div className="flex justify-between text-[11px] text-sub num-tabular">
                  <span>Base Salary: {formatLrd(selectedSummary.base_salary_lrd)}</span>
                  <span>
                    Cap ({policy.max_salary_deduction_pct}%): {formatLrd(ceiling)}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-body num-tabular">
                  <span>
                    Wards: {selectedSummary.active_ward_count}/{policy.max_wards_per_staff}
                  </span>
                  <span>
                    Remaining: {formatLrd(selectedSummary.remaining_monthly_capacity_lrd)} / mo
                  </span>
                </div>
                <div className="h-2 w-full rounded-full crm-subtle overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      projectedMonthly > ceiling
                        ? 'bg-rose-600'
                        : projectedPct >= 90
                          ? 'bg-amber-500'
                          : 'bg-blue-600'
                    }`}
                    style={{ width: `${Math.min(100, projectedPct)}%` }}
                  />
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Base salary is not configured for this staff member. Set it to validate the salary deduction cap.
                </p>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    step="100"
                    value={baseSalaryInput}
                    onChange={(e) => setBaseSalaryInput(e.target.value)}
                    placeholder="Monthly base salary (LRD)"
                    className="crm-input flex-1 px-2.5 py-1.5 num-tabular"
                  />
                  <Button
                    variant="secondary"
                    className="px-2.5 py-1.5 text-xs"
                    loading={salaryBusy}
                    onClick={saveBaseSalary}
                  >
                    Set Salary
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}

        <div>
          <label className="mb-1 block font-medium text-body">Ward Student</label>
          <AsyncSelect
            ariaLabel="Select ward student"
            value={studentId}
            selectedLabel={studentLabel}
            placeholder="Search student by name or ID..."
            searchPlaceholder="Type student name or GJS code..."
            loadOptions={loadStudentOptions}
            onChange={(val, opt) => {
              setStudentId(val)
              setStudentLabel(opt?.label ?? '')
            }}
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">
            Monthly Installment Override (LRD, optional)
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={monthlyOverride}
            onChange={(e) => setMonthlyOverride(e.target.value)}
            placeholder={`Leave blank to auto-split over ${policy.installment_months} months`}
            className="crm-input w-full px-3 py-2 num-tabular"
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Relationship or approval note"
            className="crm-input w-full p-2.5"
          />
        </div>
        {err ? <p className="text-rose-600">{err}</p> : null}
      </div>
    </Modal>
  )
}

function ResolveWardModal({
  ward,
  onClose,
  onSaved,
}: {
  ward: StaffWardAssignmentRecord
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [action, setAction] = useState<'transition_guardian' | 'final_pay' | 'reactivate'>(
    'transition_guardian',
  )
  const [reason, setReason] = useState('')
  const [keepDiscount, setKeepDiscount] = useState(false)
  const [settlementAmount, setSettlementAmount] = useState(
    String(ward.remaining_covered_lrd ?? ward.invoice_balance_lrd ?? ''),
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const options = [
    { value: 'transition_guardian', label: 'Transition to Guardian Billing' },
    { value: 'final_pay', label: 'Settle via Final Pay (Payroll Receipt)' },
    ...(ward.status === 'STAFF_INACTIVE_REVIEW'
      ? [{ value: 'reactivate', label: 'Reactivate Ward Assignment' }]
      : []),
  ]

  async function submit() {
    setBusy(true)
    setErr('')
    try {
      await resolveStaffWardAssignment(ward.id, {
        action,
        reason: reason.trim() || undefined,
        keep_discount: action === 'transition_guardian' ? keepDiscount : undefined,
        settlement_amount_lrd: action === 'final_pay' ? settlementAmount : undefined,
      })
      pushToast("Teacher's Ward assignment updated.", 'success')
      await onSaved()
    } catch (caught) {
      setErr(
        fieldText(caught, 'reason') ||
          fieldText(caught, 'settlement_amount_lrd') ||
          fieldText(caught, 'action') ||
          (isApiError(caught) ? caught.detail : 'Could not update ward assignment.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`Resolve Ward: ${ward.student_name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={submit}>
            Apply Resolution
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <p className="text-sub">
          Staff sponsor: <span className="font-medium text-main">{ward.staff_name}</span> ({ward.status_label})
        </p>
        <div>
          <label className="mb-1 block font-medium text-body">Resolution Action</label>
          <Select
            ariaLabel="Resolution action"
            value={action}
            onChange={(v) =>
              setAction(v as 'transition_guardian' | 'final_pay' | 'reactivate')
            }
            options={options}
          />
        </div>
        {action === 'transition_guardian' ? (
          <Checkbox
            checked={keepDiscount}
            onChange={setKeepDiscount}
            label={`Keep previously applied ward discount (${formatLrd(ward.discount_amount_lrd ?? 0)})`}
          />
        ) : null}
        {action === 'final_pay' ? (
          <div>
            <label className="mb-1 block font-medium text-body">
              Final-Pay Settlement Amount (LRD)
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={settlementAmount}
              onChange={(e) => setSettlementAmount(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
        ) : null}
        {action !== 'reactivate' ? (
          <div>
            <label className="mb-1 block font-medium text-body">Reason / Audit Note</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain the billing transition or final-pay settlement"
              className="crm-input w-full p-2.5"
            />
          </div>
        ) : null}
        {err ? <p className="text-rose-600">{err}</p> : null}
      </div>
    </Modal>
  )
}
