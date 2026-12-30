import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { ConfirmDialog } from '../ConfirmDialog.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { Subtabs } from '../Subtabs.tsx'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  approvePayrollRun,
  createPayrollRun,
  deletePayrollLine,
  deletePayrollRun,
  downloadPayslipPdf,
  fetchPayrollCompensations,
  fetchPayrollRun,
  fetchPayrollRuns,
  markPayrollRunPaid,
  reopenPayrollRun,
  updatePayrollCompensation,
  updatePayrollLine,
  type PayrollCompensationRow,
  type PayrollLineRecord,
  type PayrollMethodOption,
  type PayrollPaymentMethod,
  type PayrollRunRecord,
  type SkippedUnconfiguredStaff,
} from '../../service/payroll.ts'
import type { CampusRecord } from '../../service/settings.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'

function runTone(status: string) {
  if (status === 'PAID') return 'success' as const
  if (status === 'APPROVED') return 'info' as const
  return 'warn' as const
}

function defaultPayMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function PayrollTab({
  campuses,
  fxRate,
  showUsd,
  search,
  onChanged,
}: {
  campuses: CampusRecord[]
  fxRate: number
  showUsd: boolean
  search: string
  onChanged: () => void
}) {
  const { isOnline } = useNetworkStatus()
  const [section, setSection] = useState<'runs' | 'compensation'>('runs')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [runs, setRuns] = useState<PayrollRunRecord[]>([])
  const [selectedRun, setSelectedRun] = useState<PayrollRunRecord | null>(null)
  const [skippedWarning, setSkippedWarning] = useState<SkippedUnconfiguredStaff[]>([])

  const [compensations, setCompensations] = useState<PayrollCompensationRow[]>([])
  const [methodOptions, setMethodOptions] = useState<PayrollMethodOption[]>([])
  const [liveFx, setLiveFx] = useState(fxRate)

  const [createOpen, setCreateOpen] = useState(false)
  const [editingLine, setEditingLine] = useState<PayrollLineRecord | null>(null)
  const [editingComp, setEditingComp] = useState<PayrollCompensationRow | null>(null)
  const [confirmAction, setConfirmAction] = useState<
    null | { kind: 'approve' | 'reopen' | 'paid' | 'delete_run'; run: PayrollRunRecord } | { kind: 'delete_line'; run: PayrollRunRecord; line: PayrollLineRecord }
  >(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [downloadingLineId, setDownloadingLineId] = useState<string | null>(null)

  const loadRuns = useCallback(async (keepSelectedId?: string | null) => {
    const res = await fetchPayrollRuns()
    setRuns(res.results)
    setLiveFx(res.lrd_per_usd || fxRate)
    const targetId = keepSelectedId ?? selectedRun?.id ?? res.results[0]?.id ?? null
    if (targetId) {
      try {
        const detail = await fetchPayrollRun(targetId)
        setSelectedRun(detail.run)
      } catch {
        setSelectedRun(null)
      }
    } else {
      setSelectedRun(null)
    }
  }, [fxRate, selectedRun?.id])

  const loadCompensations = useCallback(async () => {
    const res = await fetchPayrollCompensations({ q: search.trim() || undefined })
    setCompensations(res.results)
    setMethodOptions(res.payment_methods)
    setLiveFx(res.lrd_per_usd || fxRate)
  }, [search, fxRate])

  const loadAll = useCallback(async () => {
    setError('')
    try {
      await Promise.all([loadRuns(), loadCompensations()])
    } catch (caught) {
      setError(isApiError(caught) ? caught.detail : 'Could not load payroll data.')
    } finally {
      setLoading(false)
    }
  }, [loadRuns, loadCompensations])

  useEffect(() => {
    void loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const campusOptions = useMemo(
    () => [
      { value: 'schoolwide', label: 'School-wide (Central Staff)' },
      ...campuses.map((c) => ({ value: c.id, label: c.name })),
    ],
    [campuses],
  )

  async function selectRun(runId: string) {
    try {
      const res = await fetchPayrollRun(runId)
      setSelectedRun(res.run)
      setSkippedWarning([])
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Could not load pay run details.', 'danger')
    }
  }

  async function handleConfirm() {
    if (!confirmAction) return
    setActionBusy(true)
    try {
      if (confirmAction.kind === 'approve') {
        const updated = await approvePayrollRun(confirmAction.run.id)
        setSelectedRun(updated)
        pushToast(`Approved payroll run for ${updated.pay_month}.`, 'success')
        await loadRuns(updated.id)
      } else if (confirmAction.kind === 'reopen') {
        const updated = await reopenPayrollRun(confirmAction.run.id)
        setSelectedRun(updated)
        pushToast(`Reopened payroll run for ${updated.pay_month} to draft.`, 'success')
        await loadRuns(updated.id)
      } else if (confirmAction.kind === 'paid') {
        const updated = await markPayrollRunPaid(confirmAction.run.id)
        setSelectedRun(updated)
        pushToast(`Marked ${updated.pay_month} payroll PAID and settled ward deductions.`, 'success')
        await loadRuns(updated.id)
        await loadCompensations()
        onChanged()
      } else if (confirmAction.kind === 'delete_run') {
        await deletePayrollRun(confirmAction.run.id)
        pushToast('Draft payroll run deleted.', 'success')
        setSelectedRun(null)
        await loadRuns(null)
      } else if (confirmAction.kind === 'delete_line') {
        const updated = await deletePayrollLine(confirmAction.run.id, confirmAction.line.id)
        setSelectedRun(updated)
        pushToast(`Removed ${confirmAction.line.staff_name} from draft run.`, 'success')
        await loadRuns(updated.id)
      }
      setConfirmAction(null)
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Payroll action failed.', 'danger')
    } finally {
      setActionBusy(false)
    }
  }

  async function handleDownloadPdf(line: PayrollLineRecord) {
    setDownloadingLineId(line.id)
    try {
      await downloadPayslipPdf(line.id, `PAYSLIP-${line.staff_code}-${line.pay_month}`)
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Could not download payslip PDF.', 'danger')
    } finally {
      setDownloadingLineId(null)
    }
  }

  if (loading) {
    return <LoadingState variant="table" rows={5} label="Loading staff payroll..." />
  }
  if (error) {
    return <ErrorState onRetry={() => void loadAll()}>{error}</ErrorState>
  }

  const effectiveFx = liveFx || fxRate

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Subtabs
          tabs={[
            { id: 'runs', label: 'Monthly Pay Runs' },
            { id: 'compensation', label: 'Compensation Roster' },
          ]}
          value={section}
          onChange={(id) => setSection(id === 'compensation' ? 'compensation' : 'runs')}
        />
        {section === 'runs' ? (
          <Button className="px-3 py-1.5 text-xs" onClick={() => setCreateOpen(true)}>
            + Generate Pay Run
          </Button>
        ) : null}
      </div>

      {skippedWarning.length > 0 ? (
        <Card className="p-3 border border-amber-500/40 bg-amber-500/5 text-xs text-main">
          <div className="font-semibold">
            {skippedWarning.length} active staff member(s) skipped (base salary not configured):
          </div>
          <div className="mt-1 text-sub">
            {skippedWarning.map((s) => `${s.full_name} (${s.staff_code})`).join(', ')}. Configure
            their salary in the Compensation Roster tab to include them in future runs.
          </div>
        </Card>
      ) : null}

      {section === 'runs' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className="xl:col-span-4 overflow-hidden">
            <div className="border-b crm-border px-4 py-3 text-xs font-semibold text-main">
              Pay Runs
            </div>
            {runs.length === 0 ? (
              <div className="p-5">
                <EmptyState>No payroll runs generated yet.</EmptyState>
              </div>
            ) : (
              <div className="divide-y crm-border">
                {runs.map((run) => {
                  const active = selectedRun?.id === run.id
                  return (
                    <button
                      key={run.id}
                      type="button"
                      onClick={() => void selectRun(run.id)}
                      className={`w-full text-left px-4 py-3 crm-hover transition ${
                        active ? 'crm-subtle' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-main num-tabular">{run.pay_month}</span>
                        <Badge tone={runTone(run.status)}>{run.status_label}</Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-sub">
                        {run.campus_name} · {run.line_count} staff
                      </div>
                      <div className="mt-1 text-xs font-semibold text-main num-tabular">
                        Net {formatLrd(run.total_net_lrd)}
                        {showUsd ? (
                          <span className="ml-1.5 font-normal text-sub">
                            ({formatUsdEquivalent(run.total_net_lrd, effectiveFx)})
                          </span>
                        ) : null}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </Card>

          <Card className="xl:col-span-8 overflow-hidden">
            {!selectedRun ? (
              <div className="p-6">
                <EmptyState>Select a payroll run or generate a new draft.</EmptyState>
              </div>
            ) : (
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b crm-border p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-main num-tabular">
                        {selectedRun.pay_month} — {selectedRun.campus_name}
                      </h2>
                      <Badge tone={runTone(selectedRun.status)}>{selectedRun.status_label}</Badge>
                    </div>
                    <div className="mt-1 text-[11px] text-sub num-tabular">
                      Gross {formatLrd(selectedRun.total_gross_lrd)} · Deductions{' '}
                      {formatLrd(selectedRun.total_deductions_lrd)} · Net{' '}
                      <span className="font-semibold text-main">
                        {formatLrd(selectedRun.total_net_lrd)}
                      </span>
                      {showUsd ? ` (${formatUsdEquivalent(selectedRun.total_net_lrd, effectiveFx)})` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedRun.status === 'DRAFT' ? (
                      <>
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-xs text-rose-600"
                          disabled={!isOnline}
                          onClick={() => setConfirmAction({ kind: 'delete_run', run: selectedRun })}
                        >
                          Delete Draft
                        </Button>
                        <Button
                          className="px-3 py-1 text-xs"
                          disabled={!isOnline}
                          onClick={() => setConfirmAction({ kind: 'approve', run: selectedRun })}
                        >
                          Approve Run
                        </Button>
                      </>
                    ) : null}
                    {selectedRun.status === 'APPROVED' ? (
                      <>
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-xs"
                          disabled={!isOnline}
                          onClick={() => setConfirmAction({ kind: 'reopen', run: selectedRun })}
                        >
                          Reopen to Draft
                        </Button>
                        <Button
                          className="px-3 py-1 text-xs"
                          disabled={!isOnline}
                          onClick={() => setConfirmAction({ kind: 'paid', run: selectedRun })}
                        >
                          Mark Paid &amp; Settle Wards
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>

                {selectedRun.has_inactive_staff && selectedRun.status !== 'PAID' ? (
                  <div className="border-b crm-border bg-amber-500/10 px-4 py-2 text-xs text-main">
                    One or more staff members in this run are now Inactive. Remove them while in
                    Draft before approving or marking paid.
                  </div>
                ) : null}

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                        <th className="py-2.5 px-4">Staff</th>
                        <th className="py-2.5 px-3 text-right">Gross</th>
                        <th className="py-2.5 px-3 text-right">Ward Ded.</th>
                        <th className="py-2.5 px-3 text-right">Other Ded.</th>
                        <th className="py-2.5 px-3 text-right">Net Pay</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y crm-border text-xs">
                      {(selectedRun.lines ?? []).map((line) => {
                        const otherDed =
                          line.custom_deductions_lrd + line.flat_lra_tax_lrd + line.flat_nasscorp_lrd
                        return (
                          <tr key={line.id}>
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-main">{line.staff_name}</div>
                              <div className="text-[11px] text-sub">
                                {line.staff_code} · {line.staff_role_label}
                                {line.staff_employment_status === 'inactive' ? (
                                  <span className="ml-1.5 text-rose-600 font-semibold">Inactive</span>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right num-tabular text-body">
                              {formatLrd(line.gross_pay_lrd)}
                            </td>
                            <td className="py-2.5 px-3 text-right num-tabular text-body">
                              {formatLrd(line.ward_deduction_lrd)}
                              {line.ward_deduction_capped ? (
                                <div className="text-[10px] text-amber-600">Capped</div>
                              ) : null}
                              {line.ward_deduction_breakdown.length > 0 ? (
                                <div className="text-[10px] text-sub">
                                  {line.ward_deduction_breakdown.length} ward(s)
                                </div>
                              ) : null}
                            </td>
                            <td className="py-2.5 px-3 text-right num-tabular text-body">
                              {formatLrd(otherDed)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold num-tabular text-main">
                              {formatLrd(line.net_pay_lrd)}
                              {showUsd ? (
                                <div className="text-[10px] font-normal text-sub">
                                  {formatUsdEquivalent(line.net_pay_lrd, effectiveFx)}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                              {selectedRun.status === 'DRAFT' ? (
                                <>
                                  <Button
                                    variant="secondary"
                                    className="px-2 py-1 text-[11px]"
                                    onClick={() => setEditingLine(line)}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    className="px-2 py-1 text-[11px] text-rose-600"
                                    onClick={() =>
                                      setConfirmAction({
                                        kind: 'delete_line',
                                        run: selectedRun,
                                        line,
                                      })
                                    }
                                  >
                                    Remove
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  variant="secondary"
                                  className="px-2.5 py-1 text-[11px]"
                                  loading={downloadingLineId === line.id}
                                  onClick={() => void handleDownloadPdf(line)}
                                >
                                  {selectedRun.status === 'APPROVED' ? 'Preview PDF' : 'Payslip PDF'}
                                </Button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <Card className="overflow-hidden">
          {compensations.length === 0 ? (
            <div className="p-6">
              <EmptyState>No staff members match your search.</EmptyState>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                    <th className="py-3 px-4">Staff</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Base Salary</th>
                    <th className="py-3 px-3 text-right">Allowances</th>
                    <th className="py-3 px-3 text-right">LRA / NASSCORP</th>
                    <th className="py-3 px-3 text-right">Est. Net Pay</th>
                    <th className="py-3 px-3">Method</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y crm-border text-xs">
                  {compensations.map((row) => (
                    <tr key={row.staff_id}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-main">{row.full_name}</div>
                        <div className="text-[11px] text-sub">
                          {row.staff_code} · {row.campus_name}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={row.employment_status === 'active' ? 'success' : 'neutral'}>
                          {row.employment_status_label}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right num-tabular text-main">
                        {row.has_compensation ? formatLrd(row.base_salary_lrd) : 'Not set'}
                      </td>
                      <td className="py-3 px-3 text-right num-tabular text-body">
                        {formatLrd(row.allowances_lrd)}
                      </td>
                      <td className="py-3 px-3 text-right num-tabular text-sub">
                        {formatLrd(row.flat_lra_tax_lrd + row.flat_nasscorp_lrd)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold num-tabular text-main">
                        {formatLrd(row.estimated_net_pay_lrd)}
                        {showUsd ? (
                          <div className="text-[10px] font-normal text-sub">
                            {formatUsdEquivalent(row.estimated_net_pay_lrd, effectiveFx)}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-3 text-sub">
                        {row.payment_method_label || '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          onClick={() => setEditingComp(row)}
                        >
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {createOpen ? (
        <GeneratePayRunModal
          open
          campusOptions={campusOptions}
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setCreateOpen(false)
            setSelectedRun(created)
            setSkippedWarning(created.skipped_unconfigured_staff ?? [])
            void loadRuns(created.id)
          }}
        />
      ) : null}

      {editingLine && selectedRun ? (
        <EditPayrollLineModal
          open
          runId={selectedRun.id}
          line={editingLine}
          onClose={() => setEditingLine(null)}
          onSaved={(updatedRun) => {
            setEditingLine(null)
            setSelectedRun(updatedRun)
            void loadRuns(updatedRun.id)
          }}
        />
      ) : null}

      {editingComp ? (
        <EditCompensationModal
          open
          row={editingComp}
          methodOptions={methodOptions}
          onClose={() => setEditingComp(null)}
          onSaved={() => {
            setEditingComp(null)
            void loadCompensations()
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction?.kind === 'approve'
            ? 'Approve Payroll Run'
            : confirmAction?.kind === 'reopen'
              ? 'Reopen Payroll Run'
              : confirmAction?.kind === 'paid'
                ? 'Mark Paid & Settle Ward Deductions'
                : confirmAction?.kind === 'delete_run'
                  ? 'Delete Draft Payroll Run'
                  : 'Remove Staff Line'
        }
        message={
          confirmAction?.kind === 'approve'
            ? `Lock ${confirmAction.run.pay_month} payroll (${confirmAction.run.campus_name}) for ${confirmAction.run.line_count} staff member(s)?`
            : confirmAction?.kind === 'reopen'
              ? `Return ${confirmAction.run.pay_month} payroll to Draft so lines can be edited or removed?`
              : confirmAction?.kind === 'paid'
                ? `Finalize ${confirmAction.run.pay_month} payroll (${formatLrd(confirmAction.run.total_net_lrd)} net)? This atomically posts confirmed Payroll Deduction receipts onto linked Teacher's Ward invoices and cannot be undone.`
                : confirmAction?.kind === 'delete_run'
                  ? `Permanently delete the draft payroll run for ${confirmAction.run.pay_month}?`
                  : confirmAction?.kind === 'delete_line'
                    ? `Remove ${confirmAction.line.staff_name} from the ${confirmAction.run.pay_month} draft run?`
                    : ''
        }
        confirmLabel={
          confirmAction?.kind === 'paid'
            ? 'Confirm Paid & Settle'
            : confirmAction?.kind === 'delete_run' || confirmAction?.kind === 'delete_line'
              ? 'Remove'
              : 'Confirm'
        }
        busy={actionBusy}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => void handleConfirm()}
      />
    </div>
  )
}

function GeneratePayRunModal({
  open,
  campusOptions,
  onClose,
  onCreated,
}: {
  open: boolean
  campusOptions: { value: string; label: string }[]
  onClose: () => void
  onCreated: (run: PayrollRunRecord) => void
}) {
  const [campusId, setCampusId] = useState(campusOptions[1]?.value ?? campusOptions[0]?.value ?? 'schoolwide')
  const [payMonth, setPayMonth] = useState(defaultPayMonth())
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const created = await createPayrollRun({
        campus_id: campusId === 'schoolwide' ? null : campusId,
        pay_month: payMonth.trim(),
        notes: notes.trim(),
      })
      pushToast(`Generated draft payroll run for ${created.pay_month}.`, 'success')
      onCreated(created)
    } catch (caught) {
      setError(
        fieldText(caught, 'pay_month') ||
          fieldText(caught, 'campus_id') ||
          (isApiError(caught) ? caught.detail : 'Could not generate payroll run.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Generate Draft Payroll Run"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={() => void submit()}>
            Generate Draft
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div>
          <label className="mb-1 block font-medium text-body">Scope / Campus</label>
          <Select value={campusId} ariaLabel="Payroll campus" onChange={setCampusId} options={campusOptions} />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Pay Month (YYYY-MM)</label>
          <input
            value={payMonth}
            onChange={(e) => setPayMonth(e.target.value)}
            placeholder="2026-12"
            className="crm-input w-full px-3 py-2 num-tabular"
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Notes (optional)</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="crm-input w-full p-2.5 text-xs"
          />
        </div>
        {error ? <p className="text-xs text-rose-600">{error}</p> : null}
      </div>
    </Modal>
  )
}

function EditPayrollLineModal({
  open,
  runId,
  line,
  onClose,
  onSaved,
}: {
  open: boolean
  runId: string
  line: PayrollLineRecord
  onClose: () => void
  onSaved: (run: PayrollRunRecord) => void
}) {
  const [allowances, setAllowances] = useState(String(line.allowances_lrd))
  const [customDed, setCustomDed] = useState(String(line.custom_deductions_lrd))
  const [customNote, setCustomNote] = useState(line.custom_deduction_note)
  const [lraTax, setLraTax] = useState(String(line.flat_lra_tax_lrd))
  const [nasscorp, setNasscorp] = useState(String(line.flat_nasscorp_lrd))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setBusy(true)
    setError('')
    try {
      const res = await updatePayrollLine(runId, line.id, {
        allowances_lrd: allowances,
        custom_deductions_lrd: customDed,
        custom_deduction_note: customNote,
        flat_lra_tax_lrd: lraTax,
        flat_nasscorp_lrd: nasscorp,
      })
      pushToast(`Updated ${line.staff_name} payroll line.`, 'success')
      onSaved(res.run)
    } catch (caught) {
      setError(
        fieldText(caught, 'custom_deductions_lrd') ||
          fieldText(caught, 'allowances_lrd') ||
          (isApiError(caught) ? caught.detail : 'Could not update payroll line.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={`Adjust Payroll — ${line.staff_name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={() => void save()}>
            Save Adjustment
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="rounded-lg border crm-border p-2.5 text-sub num-tabular">
          Base Salary: <strong className="text-main">{formatLrd(line.base_salary_lrd)}</strong> ·
          Teacher&apos;s Ward Deduction:{' '}
          <strong className="text-main">{formatLrd(line.ward_deduction_lrd)}</strong>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Allowances (LRD)</label>
            <input
              value={allowances}
              onChange={(e) => setAllowances(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Custom Deduction (LRD)</label>
            <input
              value={customDed}
              onChange={(e) => setCustomDed(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Custom Deduction Note</label>
          <input
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="e.g. Salary advance recovery"
            className="crm-input w-full px-3 py-2"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Flat LRA Tax (LRD)</label>
            <input
              value={lraTax}
              onChange={(e) => setLraTax(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Flat NASSCORP (LRD)</label>
            <input
              value={nasscorp}
              onChange={(e) => setNasscorp(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
        </div>
        {error ? <p className="text-xs text-rose-600">{error}</p> : null}
      </div>
    </Modal>
  )
}

function EditCompensationModal({
  open,
  row,
  methodOptions,
  onClose,
  onSaved,
}: {
  open: boolean
  row: PayrollCompensationRow
  methodOptions: PayrollMethodOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const [baseSalary, setBaseSalary] = useState(String(row.base_salary_lrd || ''))
  const [allowances, setAllowances] = useState(String(row.allowances_lrd || 0))
  const [lraTax, setLraTax] = useState(String(row.flat_lra_tax_lrd || 0))
  const [nasscorp, setNasscorp] = useState(String(row.flat_nasscorp_lrd || 0))
  const [method, setMethod] = useState<string>(row.payment_method || '')
  const [accountRef, setAccountRef] = useState(row.account_reference || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setBusy(true)
    setError('')
    try {
      await updatePayrollCompensation(row.staff_id, {
        base_salary_lrd: baseSalary,
        allowances_lrd: allowances,
        flat_lra_tax_lrd: lraTax,
        flat_nasscorp_lrd: nasscorp,
        payment_method: method as PayrollPaymentMethod,
        account_reference: accountRef.trim(),
      })
      pushToast(`Saved compensation for ${row.full_name}.`, 'success')
      onSaved()
    } catch (caught) {
      setError(
        fieldText(caught, 'base_salary_lrd') ||
          fieldText(caught, 'payment_method') ||
          (isApiError(caught) ? caught.detail : 'Could not save compensation.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={`Compensation — ${row.full_name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-3 py-1.5 text-xs" loading={busy} onClick={() => void save()}>
            Save Compensation
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Base Monthly Salary (LRD)</label>
            <input
              value={baseSalary}
              onChange={(e) => setBaseSalary(e.target.value)}
              placeholder="72000.00"
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Allowances (LRD)</label>
            <input
              value={allowances}
              onChange={(e) => setAllowances(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Flat LRA Tax (LRD)</label>
            <input
              value={lraTax}
              onChange={(e) => setLraTax(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Flat NASSCORP (LRD)</label>
            <input
              value={nasscorp}
              onChange={(e) => setNasscorp(e.target.value)}
              className="crm-input w-full px-3 py-2 num-tabular"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Payment Method</label>
            <Select
              value={method}
              ariaLabel="Payment method"
              onChange={setMethod}
              options={[
                { value: '', label: 'Not specified' },
                ...methodOptions.map((m) => ({ value: m.value, label: m.label })),
              ]}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Account / Reference</label>
            <input
              value={accountRef}
              onChange={(e) => setAccountRef(e.target.value)}
              placeholder="Bank account or MoMo number"
              className="crm-input w-full px-3 py-2"
            />
          </div>
        </div>
        {error ? <p className="text-xs text-rose-600">{error}</p> : null}
      </div>
    </Modal>
  )
}
