import { useEffect, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { Drawer } from '../Drawer.tsx'
import { FieldErrors } from '../EmptyState.tsx'
import { ArrowRightIcon } from '../Icons.tsx'
import { Select } from '../Select.tsx'
import { Subtabs } from '../Subtabs.tsx'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  applyOrRefundCredit,
  downloadReceiptPdf,
  fetchInvoiceDetail,
  fetchInvoices,
  overrideExamClearance,
  updateInvoice,
  type OtherFeeItem,
  type PaymentReceiptRecord,
  type StudentInvoiceRecord,
} from '../../service/finance.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'
import { LoadingState } from '../LoadingState.tsx'

const LINE_LABELS: Record<string, string> = {
  tuition_lrd: 'Tuition',
  registration_id_lrd: 'Registration & ID',
  uniform_books_lrd: 'Uniform & Books',
  waec_exam_lrd: 'WAEC / Exam Fee',
  pta_activity_lrd: 'PTA / Activity Fee',
  lab_ict_lrd: 'Science Lab & ICT',
  medical_lrd: 'Medical / First-Aid',
}

function clearanceTone(status: string) {
  if (status === 'cleared') return 'success'
  if (status === 'conditional') return 'warn'
  return 'danger'
}

function invoiceTone(status: string) {
  if (status === 'paid' || status === 'waived') return 'success'
  if (status === 'partial') return 'info'
  if (status === 'overdue') return 'danger'
  return 'neutral'
}

export function InvoiceInspectorDrawer(props: {
  open: boolean
  invoiceId: string | null
  canWrite: boolean
  canVoid?: boolean
  activeFxRate: number
  onClose: () => void
  onRecordPayment: (invoice: StudentInvoiceRecord) => void
  onVoidReceipt: (receipt: PaymentReceiptRecord) => void
  onUpdated: () => void
}) {
  if (!props.open || !props.invoiceId) return null
  return (
    <InvoiceInspectorDrawerContent
      key={props.invoiceId}
      open={props.open}
      canVoid={props.canVoid ?? props.canWrite}
      invoiceId={props.invoiceId}
      canWrite={props.canWrite}
      activeFxRate={props.activeFxRate}
      onClose={props.onClose}
      onRecordPayment={props.onRecordPayment}
      onVoidReceipt={props.onVoidReceipt}
      onUpdated={props.onUpdated}
    />
  )
}

function InvoiceInspectorDrawerContent({
  open,
  invoiceId,
  canWrite,
  canVoid,
  activeFxRate,
  onClose,
  onRecordPayment,
  onVoidReceipt,
  onUpdated,
}: {
  open: boolean
  invoiceId: string
  canWrite: boolean
  canVoid: boolean
  activeFxRate: number
  onClose: () => void
  onRecordPayment: (invoice: StudentInvoiceRecord) => void
  onVoidReceipt: (receipt: PaymentReceiptRecord) => void
  onUpdated: () => void
}) {
  const { showUsd } = usePreferences()
  const [creditMode, setCreditMode] = useState<'carry_forward' | 'refund'>('refund')
  const [creditAmount, setCreditAmount] = useState('')
  const [creditNotes, setCreditNotes] = useState('')
  const [refundMethod, setRefundMethod] = useState('cash')
  const [targetInvoiceId, setTargetInvoiceId] = useState('')
  const [targetInvoices, setTargetInvoices] = useState<StudentInvoiceRecord[]>([])
  const [creditBusy, setCreditBusy] = useState(false)
  const [invoice, setInvoice] = useState<StudentInvoiceRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [discount, setDiscount] = useState('0')
  const [discountReason, setDiscountReason] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [discountBusy, setDiscountBusy] = useState(false)
  const [discountError, setDiscountError] = useState('')

  const [overrideStatus, setOverrideStatus] = useState<'cleared' | 'conditional' | 'hold' | 'auto'>('cleared')
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideExpires, setOverrideExpires] = useState('')
  const [overrideBusy, setOverrideBusy] = useState(false)
  const [overrideError, setOverrideError] = useState('')

  useEffect(() => {
    let cancelled = false
    void fetchInvoiceDetail(invoiceId)
      .then((row) => {
        if (cancelled) return
        setInvoice(row)
        setDiscount(String(row.manual_discount_lrd ?? row.discount_lrd ?? 0))
        setDiscountReason(row.discount_reason || '')
        setDueDate(row.due_date || '')
        setOverrideStatus(row.exam_clearance)
        setOverrideReason(row.exam_clearance_detail.override_reason || '')
        setOverrideExpires(
          row.exam_clearance_detail.expires_at
            ? row.exam_clearance_detail.expires_at.slice(0, 10)
            : '',
        )
        setDiscountError('')
        setOverrideError('')
        if ((row.credit_lrd ?? 0) > 0 && canWrite) {
          void fetchInvoices({ student_id: row.student_id, page_size: 50 })
            .then((res) => {
              if (cancelled) return
              const candidates = res.results.filter(
                (inv) =>
                  inv.id !== row.id &&
                  ['open', 'partial', 'overdue'].includes(inv.status) &&
                  (inv.balance_lrd ?? 0) > 0,
              )
              setTargetInvoices(candidates)
              setTargetInvoiceId((prev) =>
                prev && candidates.some((c) => c.id === prev) ? prev : (candidates[0]?.id ?? ''),
              )
            })
            .catch(() => {
              if (!cancelled) setTargetInvoices([])
            })
        } else {
          setTargetInvoices([])
        }
      })
      .catch((caught) => {
        if (!cancelled) {
          setError(isApiError(caught) ? caught.detail : 'Could not load invoice details.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, invoiceId, canWrite])

  async function saveDiscount(waive = false) {
    if (!invoice) return
    setDiscountBusy(true)
    setDiscountError('')
    try {
      const updated = await updateInvoice(invoice.id, {
        discount_lrd: waive ? undefined : discount,
        discount_reason: discountReason.trim(),
        due_date: dueDate || null,
        status: waive ? 'waived' : undefined,
      })
      setInvoice(updated)
      pushToast(waive ? 'Invoice waived.' : 'Updated invoice adjustments.', 'success')
      onUpdated()
    } catch (caught) {
      setDiscountError(
        fieldText(caught, 'discount_reason') ||
          fieldText(caught, 'discount_lrd') ||
          (isApiError(caught) ? caught.detail : 'Could not update invoice.'),
      )
    } finally {
      setDiscountBusy(false)
    }
  }

  async function submitClearanceOverride() {
    if (!invoice) return
    setOverrideBusy(true)
    setOverrideError('')
    try {
      const detail = await overrideExamClearance({
        student_id: invoice.student_id,
        marking_period_id: invoice.exam_clearance_detail.marking_period_id || undefined,
        status: overrideStatus,
        reason: overrideReason.trim(),
        expires_at: overrideExpires || null,
      })
      setInvoice((curr) =>
        curr
          ? { ...curr, exam_clearance: detail.status, exam_clearance_detail: detail }
          : curr,
      )
      pushToast(`Exam clearance set to ${detail.status_label}.`, 'success')
      onUpdated()
    } catch (caught) {
      setOverrideError(
        fieldText(caught, 'reason') ||
          (isApiError(caught) ? caught.detail : 'Could not update exam clearance.'),
      )
    } finally {
      setOverrideBusy(false)
    }
  }

  const itemizedEntries = invoice
    ? Object.entries(invoice.itemized || {}).filter(([k]) => k !== 'other_fees')
    : []
  const otherFees =
    invoice && Array.isArray(invoice.itemized?.other_fees)
      ? (invoice.itemized.other_fees as OtherFeeItem[])
      : []

  return (
    <Drawer
      open={open}
      title={invoice ? `${invoice.invoice_number} · ${invoice.student_name}` : 'Invoice Inspector'}
      onClose={onClose}
    >
      {loading ? <LoadingState variant="skeleton" rows={6} label="Loading invoice details..." /> : null}
      {error ? <FieldErrors messages={[error]} /> : null}
      {!loading && !error && invoice ? (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-sub">{invoice.student_code}</span>
            <Badge tone={invoiceTone(invoice.status)}>{invoice.status_label}</Badge>
            <Badge tone={clearanceTone(invoice.exam_clearance)}>
              {invoice.exam_clearance_detail.status_label}
              {invoice.is_staff_ward_protected ? ' (Staff-Backed)' : ''}
            </Badge>
            {invoice.staff_ward ? (
              <Badge
                tone={
                  invoice.staff_ward.status === 'STAFF_INACTIVE_REVIEW' ? 'warn' : 'info'
                }
              >
                Teacher&apos;s Ward
              </Badge>
            ) : null}
            {(invoice.scholarships ?? []).map((sch) => (
              <Badge key={sch.id} tone="success">
                {sch.program_name}
              </Badge>
            ))}
            {invoice.session_label ? <Badge tone="neutral">{invoice.session_label}</Badge> : null}
          </div>
          <p className="text-sub">
            {invoice.classroom_name || 'Unassigned'} · {invoice.campus_name} · AY{' '}
            {invoice.academic_year_label}
          </p>

          {invoice.total_lrd != null ? (
            <>
              <div className="space-y-1.5">
                <div className="font-semibold text-main">Itemized Breakdown</div>
                {itemizedEntries.map(([key, val]) => (
                  <div key={key} className="flex justify-between rounded p-2 crm-subtle">
                    <span className="text-body">{LINE_LABELS[key] || key}</span>
                    <span className="num-tabular font-semibold text-main">
                      {formatLrd(Number(val) || 0)}
                    </span>
                  </div>
                ))}
                {otherFees.map((item, idx) => (
                  <div key={idx} className="flex justify-between rounded p-2 crm-subtle">
                    <span className="text-body">{item.label}</span>
                    <span className="num-tabular font-semibold text-main">
                      {formatLrd(Number(item.amount_lrd) || 0)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-lg p-3 crm-subtle space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-sub">Gross Total</span>
                  <span className="num-tabular font-medium text-main">
                    {formatLrd(invoice.total_lrd)}
                  </span>
                </div>
                {(invoice.discount_lrd ?? 0) > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-sub">Discount / Scholarship</span>
                    <span className="num-tabular text-main">
                      - {formatLrd(invoice.discount_lrd ?? 0)}
                    </span>
                  </div>
                ) : null}
                {(invoice.credit_applied_lrd ?? 0) > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-sub">Credit Applied</span>
                    <span className="num-tabular font-semibold text-main">
                      {formatLrd(invoice.credit_applied_lrd ?? 0)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <span className="text-sub">Paid to Date</span>
                  <span className="num-tabular font-semibold text-main">
                    {formatLrd(invoice.paid_lrd ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between border-t crm-border pt-1.5">
                  <span className="font-semibold text-main">Balance Due</span>
                  <span className="num-tabular font-bold text-main">
                    {formatLrd(invoice.balance_lrd ?? 0)}
                    {showUsd ? (
                      <span className="ml-1 font-normal text-sub">
                        {formatUsdEquivalent(invoice.balance_lrd ?? 0, activeFxRate)}
                      </span>
                    ) : null}
                  </span>
                </div>
                {(invoice.credit_lrd ?? 0) > 0 ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex justify-between">
                      <span className="text-sub">Available Account Credit</span>
                      <span className="num-tabular font-semibold text-main">
                        {formatLrd(invoice.credit_lrd ?? 0)}
                      </span>
                    </div>
                    {canWrite ? (
                      <div className="rounded-lg p-2.5 crm-subtle space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-main">Manage Overpayment Credit</span>
                          <Subtabs
                            tabs={[
                              { id: 'refund', label: 'Refund' },
                              { id: 'carry_forward', label: 'Carry Forward' },
                            ]}
                            value={creditMode}
                            onChange={(val) => setCreditMode(val as 'carry_forward' | 'refund')}
                          />
                        </div>
                        {creditMode === 'carry_forward' ? (
                          targetInvoices.length > 0 ? (
                            <Select
                              ariaLabel="Target open invoice"
                              value={targetInvoiceId}
                              onChange={setTargetInvoiceId}
                              options={targetInvoices.map((cand) => ({
                                value: cand.id,
                                label: `${cand.invoice_number} (${cand.academic_year_label} · Bal ${formatLrd(cand.balance_lrd ?? 0)})`,
                              }))}
                            />
                          ) : (
                            <p className="text-[11px] text-sub">
                              No other open invoices with a positive balance exist for this student.
                            </p>
                          )
                        ) : (
                          <Select
                            ariaLabel="Refund method"
                            value={refundMethod}
                            onChange={setRefundMethod}
                            options={[
                              { value: 'cash', label: 'Campus Cash Desk' },
                              { value: 'bank_deposit', label: 'Bank Transfer / Deposit' },
                              { value: 'lonestar_mtn_momo', label: 'Lonestar Cell MTN MoMo' },
                              { value: 'orange_money', label: 'Orange Money Liberia' },
                            ]}
                          />
                        )}
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="crm-input num-tabular w-full px-2.5 py-1.5"
                          placeholder={`Amount (max ${(invoice.credit_lrd ?? 0).toFixed(2)})`}
                          value={creditAmount}
                          onChange={(e) => setCreditAmount(e.target.value)}
                        />
                        <input
                          className="crm-input w-full px-2.5 py-1.5"
                          placeholder={
                            creditMode === 'carry_forward'
                              ? 'Note (optional)'
                              : 'Refund reason / reference'
                          }
                          value={creditNotes}
                          onChange={(e) => setCreditNotes(e.target.value)}
                        />
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          loading={creditBusy}
                          disabled={creditMode === 'carry_forward' && !targetInvoiceId}
                          onClick={() => {
                            setCreditBusy(true)
                            void applyOrRefundCredit(
                              invoice.id,
                              creditMode === 'carry_forward'
                                ? {
                                    kind: 'carry_forward',
                                    amount_lrd: creditAmount || (invoice.credit_lrd ?? 0),
                                    target_invoice_id: targetInvoiceId,
                                    notes: creditNotes.trim() || 'Credit carried forward',
                                  }
                                : {
                                    kind: 'refund',
                                    amount_lrd: creditAmount || (invoice.credit_lrd ?? 0),
                                    refund_method: refundMethod,
                                    notes: creditNotes.trim() || 'Overpayment refund',
                                  },
                            )
                              .then(() => {
                                pushToast(
                                  creditMode === 'carry_forward'
                                    ? 'Carried overpayment credit forward to target invoice.'
                                    : 'Recorded overpayment credit refund.',
                                  'success',
                                )
                                setCreditAmount('')
                                setCreditNotes('')
                                onUpdated()
                                void fetchInvoiceDetail(invoice.id).then(setInvoice)
                              })
                              .catch((caught) => {
                                pushToast(
                                  isApiError(caught)
                                    ? caught.detail
                                    : 'Could not update credit balance.',
                                  'danger',
                                )
                              })
                              .finally(() => setCreditBusy(false))
                          }}
                        >
                          {creditMode === 'carry_forward'
                            ? 'Apply Credit Forward'
                            : 'Record Credit Refund'}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {(invoice.credit_events?.length ?? 0) > 0 ? (
                  <div className="space-y-1 border-t crm-border pt-2">
                    <div className="text-[11px] font-semibold uppercase text-sub">Credit History</div>
                    {invoice.credit_events?.map((ev) => (
                      <div key={ev.id} className="flex justify-between text-[11px] text-body">
                        <span className="inline-flex items-center">
                          {ev.kind_label}
                          {ev.target_invoice_number ? (
                            <>
                              <ArrowRightIcon className="mx-1 h-2.5 w-2.5 shrink-0" />
                              <span>{ev.target_invoice_number}</span>
                            </>
                          ) : null}
                        </span>
                        <span className="num-tabular">{formatLrd(ev.amount_lrd)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {canWrite && invoice.status !== 'void' && invoice.status !== 'waived' ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="px-3 py-1.5 text-xs"
                    onClick={() => onRecordPayment(invoice)}
                  >
                    Record Payment (LRD / USD)
                  </Button>
                </div>
              ) : null}

              <div className="space-y-2 border-t crm-border pt-3">
                <div className="font-semibold text-main">Payment Receipts</div>
                {!invoice.receipts?.length ? (
                  <p className="text-sub">No payments recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {invoice.receipts.map((rcp) => (
                      <div key={rcp.id} className="rounded-lg p-2.5 crm-subtle space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="num-tabular font-semibold text-main">
                            {rcp.receipt_number}
                          </span>
                          <Badge tone={rcp.status === 'voided' ? 'danger' : 'success'}>
                            {rcp.status_label}
                          </Badge>
                        </div>
                        <div className="num-tabular flex items-center gap-1 text-body">
                          <span>
                            {rcp.tendered_currency} {Number(rcp.tendered_amount ?? 0).toFixed(2)}
                          </span>
                          <ArrowRightIcon className="inline h-3 w-3 shrink-0 text-sub" />
                          <span>
                            {formatLrd(rcp.settled_amount_lrd ?? 0)} ({rcp.method_label})
                          </span>
                        </div>
                        {rcp.status === 'voided' && rcp.void_reason ? (
                          <div className="text-[11px] text-sub">Void reason: {rcp.void_reason}</div>
                        ) : null}
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            variant="secondary"
                            className="px-2.5 py-1 text-[11px]"
                            onClick={() =>
                              void downloadReceiptPdf(rcp.id, `${rcp.receipt_number}.pdf`)
                            }
                          >
                            PDF Receipt
                          </Button>
                          {canVoid && rcp.status !== 'voided' ? (
                            <Button
                              variant="danger"
                              className="px-2.5 py-1 text-[11px]"
                              onClick={() => onVoidReceipt(rcp)}
                            >
                              Void
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {canWrite && invoice.status !== 'void' ? (
                <div className="space-y-2.5 border-t crm-border pt-3">
                  <div className="font-semibold text-main">Discounts, Due Date &amp; Waiver</div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-sub">Discount (LRD)</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="crm-input num-tabular w-full px-2.5 py-1.5"
                        value={discount}
                        onChange={(event) => setDiscount(event.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sub">Due Date</span>
                      <DatePicker
                        value={dueDate}
                        onChange={setDueDate}
                        ariaLabel="Invoice due date"
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-sub">Scholarship / Waiver Reason</span>
                    <input
                      className="crm-input w-full px-2.5 py-1.5"
                      placeholder="Required when applying a discount or waiving"
                      value={discountReason}
                      onChange={(event) => setDiscountReason(event.target.value)}
                    />
                  </label>
                  {discountError ? <FieldErrors messages={[discountError]} /> : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      className="px-3 py-1.5 text-xs"
                      loading={discountBusy}
                      onClick={() => void saveDiscount(false)}
                    >
                      Save Adjustments
                    </Button>
                    {invoice.status !== 'waived' ? (
                      <Button
                        variant="secondary"
                        className="px-3 py-1.5 text-xs"
                        loading={discountBusy}
                        onClick={() => void saveDiscount(true)}
                      >
                        Waive Invoice
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <p className="rounded-lg p-3 crm-subtle text-sub">
              LRD fee totals and receipt ledger details are masked for your role.
            </p>
          )}

          {canWrite ? (
            <div className="space-y-2.5 border-t crm-border pt-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-main">Exam Clearance Override</span>
                {invoice.exam_clearance_detail.is_manual_override ? (
                  <Badge tone="info">Manual Override Active</Badge>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sub">Clearance Status</span>
                  <Select
                    ariaLabel="Exam clearance override status"
                    value={overrideStatus}
                    onChange={(v) =>
                      setOverrideStatus(v as 'cleared' | 'conditional' | 'hold' | 'auto')
                    }
                    options={[
                      { value: 'cleared', label: 'Cleared (Override)' },
                      { value: 'conditional', label: 'Conditional (Override)' },
                      { value: 'hold', label: 'Hold (Override)' },
                      { value: 'auto', label: 'Restore Auto Calculation' },
                    ]}
                  />
                </label>
                {overrideStatus !== 'auto' ? (
                  <label className="block">
                    <span className="mb-1 block text-sub">Expires On (optional)</span>
                    <DatePicker
                      value={overrideExpires}
                      onChange={setOverrideExpires}
                      ariaLabel="Override expiry date"
                    />
                  </label>
                ) : null}
              </div>
              {overrideStatus !== 'auto' ? (
                <label className="block">
                  <span className="mb-1 block text-sub">Override Reason</span>
                  <input
                    className="crm-input w-full px-2.5 py-1.5"
                    placeholder="e.g. Approved 30-day payment plan"
                    value={overrideReason}
                    onChange={(event) => setOverrideReason(event.target.value)}
                  />
                </label>
              ) : null}
              {overrideError ? <FieldErrors messages={[overrideError]} /> : null}
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                loading={overrideBusy}
                onClick={() => void submitClearanceOverride()}
              >
                Apply Clearance Setting
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  )
}
