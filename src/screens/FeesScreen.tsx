import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Badge } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { ClearFiltersButton } from '../components/ClearFiltersButton.tsx'
import { EmptyState, ErrorState } from '../components/EmptyState.tsx'
import { BatchInvoiceModal } from '../components/finance/BatchInvoiceModal.tsx'
import { CashbookTab } from '../components/finance/CashbookTab.tsx'
import { FeeScheduleModal, type DivisionOption } from '../components/finance/FeeScheduleModal.tsx'
import { InvoiceInspectorDrawer } from '../components/finance/InvoiceInspectorDrawer.tsx'
import { PayrollTab } from '../components/finance/PayrollTab.tsx'
import { RecordPaymentModal } from '../components/finance/RecordPaymentModal.tsx'
import { ScholarshipsWardsTab } from '../components/finance/ScholarshipsWardsTab.tsx'
import { VoidReceiptModal } from '../components/finance/VoidReceiptModal.tsx'
import { Select } from '../components/Select.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { usePreferences } from '../hooks/usePreferences.ts'
import { useSchoolProfile } from '../school/school-profile.ts'
import { isApiError } from '../service/apiClient.ts'
import {
  downloadReceiptPdf,
  fetchFeeSchedules,
  fetchInvoices,
  fetchPayments,
  type FeeScheduleRecord,
  type InvoiceSummary,
  type PaymentReceiptRecord,
  type StudentInvoiceRecord,
} from '../service/finance.ts'
import { fetchCampuses, fetchGradeLevels, type CampusRecord } from '../service/settings.ts'
import { formatLrd, formatUsdEquivalent } from '../utils/money.ts'
import { LoadingState } from '../components/LoadingState.tsx'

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

export function FeesScreen() {
  const [searchParams, setSearchParams] = useSearchParams()
  const preferences = usePreferences()
  const profile = useSchoolProfile()

  const rawSubtab = searchParams.get('tab') || 'invoices'
  const subtab =
    rawSubtab === 'schedule' ||
    rawSubtab === 'ledger' ||
    rawSubtab === 'scholarships' ||
    rawSubtab === 'payroll' ||
    rawSubtab === 'cashbook'
      ? rawSubtab
      : 'invoices'

  const studentDeepLink = searchParams.get('student') || ''
  const invoiceDeepLink = searchParams.get('invoice') || ''

  const search = searchParams.get('q') || ''
  const campusId = searchParams.get('campus') || ''
  const session = searchParams.get('session') || ''
  const statusFilter = searchParams.get('status') || ''
  const clearanceFilter = searchParams.get('clearance') || ''
  const invoicePage = Math.max(1, Number(searchParams.get('page') || '1') || 1)
  const paymentPage = Math.max(1, Number(searchParams.get('ledger_page') || '1') || 1)

  const patchParams = useCallback(
    (patch: Record<string, string | number | null | undefined>) => {
      const next = new URLSearchParams(searchParams)
      for (const [key, value] of Object.entries(patch)) {
        if (
          value == null ||
          value === '' ||
          ((key === 'page' || key === 'ledger_page') && Number(value) <= 1)
        ) {
          next.delete(key)
        } else {
          next.set(key, String(value))
        }
      }
      setSearchParams(next, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  const [academicYearId, setAcademicYearId] = useState('')
  const [academicYearLabel, setAcademicYearLabel] = useState('')
  const [fxRate, setFxRate] = useState(profile.lrdPerUsd ?? 192)
  const [canWrite, setCanWrite] = useState(false)
  const [canVoid, setCanVoid] = useState(false)
  const [financialMasked, setFinancialMasked] = useState(false)
  const [summary, setSummary] = useState<InvoiceSummary | null>(null)
  const [invoices, setInvoices] = useState<StudentInvoiceRecord[]>([])
  const [invoiceTotalPages, setInvoiceTotalPages] = useState(1)
  const [invoiceCount, setInvoiceCount] = useState(0)
  const [schedules, setSchedules] = useState<FeeScheduleRecord[]>([])
  const [payments, setPayments] = useState<PaymentReceiptRecord[]>([])
  const [paymentTotalPages, setPaymentTotalPages] = useState(1)
  const [paymentCount, setPaymentCount] = useState(0)
  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [divisions, setDivisions] = useState<DivisionOption[]>([])

  const inspectedInvoiceId = invoiceDeepLink || null
  const setInspectedInvoiceId = useCallback(
    (nextId: string | null) => {
      patchParams({ invoice: nextId })
    },
    [patchParams],
  )
  const autoOpenedStudentRef = useRef('')
  const [payingInvoice, setPayingInvoice] = useState<StudentInvoiceRecord | null>(null)
  const [voidingReceipt, setVoidingReceipt] = useState<PaymentReceiptRecord | null>(null)
  const [editingSchedule, setEditingSchedule] = useState<FeeScheduleRecord | null>(null)
  const [creatingSchedule, setCreatingSchedule] = useState(false)
  const [batchOpen, setBatchOpen] = useState(false)

  function setSubtab(nextTab: string) {
    const next = new URLSearchParams(searchParams)
    // Prune unrelated tab-specific parameters while preserving shared q & tab.
    const tabSpecificKeys = [
      'status',
      'clearance',
      'page',
      'ledger_page',
      'invoice',
      'student',
      'sch_status',
      'ward_status',
      'payroll_section',
      'run',
      'payroll_campus',
      'payroll_status',
      'cb_preset',
      'cb_from',
      'cb_to',
      'cb_campus',
      'cb_category',
      'cb_status',
      'cb_page',
      'cb_voided_csv',
    ]
    for (const key of tabSpecificKeys) next.delete(key)
    if (nextTab === 'invoices') next.delete('tab')
    else next.set('tab', nextTab)
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    let cancelled = false
    void Promise.all([fetchCampuses(), fetchGradeLevels()])
      .then(([campusRows, gradeRows]) => {
        if (cancelled) return
        setCampuses(campusRows)
        const seen = new Map<string, DivisionOption>()
        for (const grade of gradeRows) {
          if (!seen.has(grade.division_id)) {
            seen.set(grade.division_id, { id: grade.division_id, name: grade.division })
          }
        }
        setDivisions(Array.from(seen.values()))
      })
      .catch(() => {
        if (!cancelled) setCampuses([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const loadData = useCallback(() => {
    setError('')
    void Promise.all([
      fetchInvoices({
        student_id: studentDeepLink || undefined,
        campus_id: campusId || undefined,
        session: session || undefined,
        status: statusFilter || undefined,
        clearance: clearanceFilter || undefined,
        q: search.trim() || undefined,
        page: invoicePage,
        page_size: 50,
      }),
      fetchFeeSchedules({
        campus_id: campusId || undefined,
        session: session || undefined,
      }),
    ])
      .then(async ([invRes, schRes]) => {
        setAcademicYearId(invRes.academic_year_id)
        setAcademicYearLabel(invRes.academic_year_label)
        setFxRate(invRes.lrd_per_usd)
        setCanWrite(invRes.can_write)
        setCanVoid(Boolean(invRes.can_void ?? invRes.can_write))
        setFinancialMasked(invRes.financial_masked)
        setSummary(invRes.summary)
        setInvoices(invRes.results)
        setInvoiceTotalPages(invRes.total_pages ?? 1)
        setInvoiceCount(invRes.count)
        setSchedules(schRes.results)

        if (studentDeepLink && invRes.results.length > 0 && autoOpenedStudentRef.current !== studentDeepLink) {
          autoOpenedStudentRef.current = studentDeepLink
          setInspectedInvoiceId(invRes.results[0].id)
        }

        if (!invRes.financial_masked) {
          try {
            const payRes = await fetchPayments({ q: search.trim() || undefined, page: paymentPage, page_size: 50 })
            setPayments(payRes.results)
            setPaymentTotalPages(payRes.total_pages ?? 1)
            setPaymentCount(payRes.count)
          } catch {
            setPayments([])
          }
        } else {
          setPayments([])
        }
        setReady(true)
      })
      .catch((caught) => {
        setError(isApiError(caught) ? caught.detail : 'Could not load tuition and fee data.')
        setReady(true)
      })
  }, [
    studentDeepLink,
    campusId,
    session,
    statusFilter,
    clearanceFilter,
    search,
    invoicePage,
    paymentPage,
    setInspectedInvoiceId,
  ])

  useEffect(() => {
    let cancelled = false
    void Promise.all([
      fetchInvoices({
        student_id: studentDeepLink || undefined,
        campus_id: campusId || undefined,
        session: session || undefined,
        status: statusFilter || undefined,
        clearance: clearanceFilter || undefined,
        q: search.trim() || undefined,
        page: invoicePage,
        page_size: 50,
      }),
      fetchFeeSchedules({
        campus_id: campusId || undefined,
        session: session || undefined,
      }),
    ])
      .then(async ([invRes, schRes]) => {
        if (cancelled) return
        setError('')
        setAcademicYearId(invRes.academic_year_id)
        setAcademicYearLabel(invRes.academic_year_label)
        setFxRate(invRes.lrd_per_usd)
        setCanWrite(invRes.can_write)
        setCanVoid(Boolean(invRes.can_void ?? invRes.can_write))
        setFinancialMasked(invRes.financial_masked)
        setSummary(invRes.summary)
        setInvoices(invRes.results)
        setInvoiceTotalPages(invRes.total_pages ?? 1)
        setInvoiceCount(invRes.count)
        setSchedules(schRes.results)

        if (studentDeepLink && invRes.results.length > 0 && autoOpenedStudentRef.current !== studentDeepLink) {
          autoOpenedStudentRef.current = studentDeepLink
          setInspectedInvoiceId(invRes.results[0].id)
        }

        if (!invRes.financial_masked) {
          try {
            const payRes = await fetchPayments({ q: search.trim() || undefined, page: paymentPage, page_size: 50 })
            if (!cancelled) {
              setPayments(payRes.results)
              setPaymentTotalPages(payRes.total_pages ?? 1)
              setPaymentCount(payRes.count)
            }
          } catch {
            if (!cancelled) setPayments([])
          }
        } else {
          setPayments([])
        }
        if (!cancelled) setReady(true)
      })
      .catch((caught) => {
        if (cancelled) return
        setError(isApiError(caught) ? caught.detail : 'Could not load tuition and fee data.')
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [
    studentDeepLink,
    campusId,
    session,
    statusFilter,
    clearanceFilter,
    search,
    invoicePage,
    paymentPage,
    setInspectedInvoiceId,
  ])

  const tabs = useMemo(() => {
    const base = [
      { id: 'invoices', label: 'Student Invoices' },
      { id: 'schedule', label: 'Fee Schedule' },
      { id: 'scholarships', label: 'Scholarships & Wards' },
    ]
    if (!financialMasked) {
      base.push({ id: 'ledger', label: 'Payment Ledger' })
      base.push({ id: 'payroll', label: 'Payroll' })
      base.push({ id: 'cashbook', label: 'Cashbook' })
    }
    return base
  }, [financialMasked])

  const hasFilters = Boolean(
    search || campusId || session || statusFilter || clearanceFilter || studentDeepLink,
  )

  function clearFilters() {
    patchParams({
      q: null,
      campus: null,
      session: null,
      status: null,
      clearance: null,
      page: null,
      ledger_page: null,
      student: null,
      invoice: null,
    })
  }

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b crm-border">
        <div>
          <h1 className="text-xl font-semibold text-main tracking-tight">
            Tuition, Fees &amp; Business Manager Clearance
          </h1>
          <p className="text-xs text-sub mt-0.5">
            Itemized Liberian Dollar (LRD) tuition billing, Morning/Evening fee schedules, LRD/USD
            receipts, and Exam Clearance permits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Subtabs tabs={tabs} value={subtab} onChange={setSubtab} />
          <GojoAiButton
            pane="fees"
            subtab={subtab}
            variant="secondary"
            tooltip={`Ask Gojo about ${subtab === 'cashbook' ? 'cashbook & cashflow' : subtab === 'payroll' ? 'payroll runs & adjustments' : subtab === 'scholarships' ? 'scholarships & staff wards' : 'fees & clearance'}`}
          />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              patchParams({
                q: event.target.value || null,
                page: null,
                ledger_page: null,
                cb_page: null,
              })
            }}
            placeholder={
              subtab === 'cashbook'
                ? 'Search payee, desc, or ref...'
                : 'Search student or receipt...'
            }
            className="crm-input px-3 py-1.5 text-xs w-44"
          />
          {canWrite && subtab === 'invoices' ? (
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => setBatchOpen(true)}
            >
              Generate Batch Invoices
            </Button>
          ) : null}
          {canWrite && subtab === 'schedule' ? (
            <Button
              className="px-3 py-1.5 text-xs"
              onClick={() => setCreatingSchedule(true)}
            >
              + Add Fee Schedule
            </Button>
          ) : null}
        </div>
      </div>

      {summary && subtab !== 'cashbook' ? (
        summary.financial_masked ? (
          <Card className="p-4 text-xs text-sub">
            Financial revenue summaries and receipt cash totals are masked under your current role.
            Student Exam Clearance statuses and published Fee Schedules remain visible.
          </Card>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <SummaryCard
                label={`Total Billed (AY ${academicYearLabel})`}
                lrd={summary.total_billed_lrd ?? 0}
                fxRate={fxRate}
                showUsd={preferences.showUsd}
              />
              <SummaryCard
                label="Collected to Date"
                lrd={summary.total_collected_lrd ?? 0}
                fxRate={fxRate}
                showUsd={preferences.showUsd}
              />
              <SummaryCard
                label="Outstanding Arrears"
                lrd={summary.total_outstanding_lrd ?? 0}
                fxRate={fxRate}
                showUsd={preferences.showUsd}
              />
              <Card className="p-4">
                <div className="text-xs text-sub">Cleared for Exams</div>
                <div className="text-base font-bold text-main num-tabular mt-1">
                  {summary.cleared_count} / {summary.total_students_count}
                </div>
              </Card>
            </div>
            {(summary.total_credit_lrd ?? 0) > 0 ||
            (summary.total_waived_lrd ?? 0) > 0 ||
            (summary.total_refunded_lrd ?? 0) > 0 ? (
              <div className="rounded-lg crm-subtle px-3.5 py-2 text-[11px] text-sub flex flex-wrap gap-x-5 gap-y-1 num-tabular">
                {(summary.total_credit_lrd ?? 0) > 0 ? (
                  <span>Available Account Credit: {formatLrd(summary.total_credit_lrd ?? 0)}</span>
                ) : null}
                {(summary.total_waived_lrd ?? 0) > 0 ? (
                  <span>Waived Invoices: {formatLrd(summary.total_waived_lrd ?? 0)}</span>
                ) : null}
                {(summary.total_refunded_lrd ?? 0) > 0 ? (
                  <span>Overpayment Refunds: {formatLrd(summary.total_refunded_lrd ?? 0)}</span>
                ) : null}
              </div>
            ) : null}
          </div>
        )
      ) : null}

      {subtab !== 'cashbook' ? (
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-44">
          <Select
            ariaLabel="Filter by campus"
            value={campusId}
            onChange={(val) => patchParams({ campus: val || null, page: null })}
            options={[
              { value: '', label: 'All Campuses' },
              ...campuses.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        </div>
        <div className="w-36">
          <Select
            ariaLabel="Filter by session"
            value={session}
            onChange={(val) => patchParams({ session: val || null, page: null })}
            options={[
              { value: '', label: 'All Sessions' },
              { value: 'morning', label: 'Morning' },
              { value: 'evening', label: 'Evening' },
            ]}
          />
        </div>
        {subtab === 'invoices' ? (
          <>
            <div className="w-36">
              <Select
                ariaLabel="Filter by invoice status"
                value={statusFilter}
                onChange={(val) => patchParams({ status: val || null, page: null })}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'open', label: 'Open' },
                  { value: 'partial', label: 'Partial' },
                  { value: 'overdue', label: 'Overdue' },
                  { value: 'paid', label: 'Paid' },
                  { value: 'waived', label: 'Waived' },
                ]}
              />
            </div>
            <div className="w-40">
              <Select
                ariaLabel="Filter by exam clearance"
                value={clearanceFilter}
                onChange={(val) => patchParams({ clearance: val || null, page: null })}
                options={[
                  { value: '', label: 'All Clearance' },
                  { value: 'cleared', label: 'Cleared' },
                  { value: 'conditional', label: 'Conditional' },
                  { value: 'hold', label: 'Hold' },
                ]}
              />
            </div>
          </>
        ) : null}
        <ClearFiltersButton visible={hasFilters} onClick={clearFilters} />
      </div>
      ) : null}

      {error ? <ErrorState onRetry={loadData}>{error}</ErrorState> : null}
      {!error && !ready && subtab !== 'cashbook' ? <LoadingState variant="table" rows={6} label="Loading tuition and fee records..." /> : null}

      {!error && ready && subtab === 'invoices' ? (
        <Card className="overflow-hidden">
          {invoices.length === 0 ? (
            <div className="p-6">
              <EmptyState>No student invoices match your current filters.</EmptyState>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                    <th className="py-3 px-4">Invoice &amp; Student</th>
                    <th className="py-3 px-4">Class &amp; Session</th>
                    <th className="py-3 px-4">Total (LRD)</th>
                    <th className="py-3 px-4">Paid / Progress</th>
                    <th className="py-3 px-4">Exam Clearance</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y crm-border text-xs">
                  {invoices.map((inv) => (
                    <tr
                      key={inv.id}
                      className="crm-hover cursor-pointer"
                      onClick={() => setInspectedInvoiceId(inv.id)}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-main">{inv.student_name}</div>
                        <div className="text-[11px] text-sub num-tabular">
                          {inv.invoice_number} · {inv.student_code}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-body">
                        <div>{inv.classroom_name || inv.campus_name}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {inv.session_label ? (
                            <Badge tone="neutral">{inv.session_label}</Badge>
                          ) : null}
                          <Badge tone={invoiceTone(inv.status)}>{inv.status_label}</Badge>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold num-tabular text-main">
                        {inv.net_total_lrd != null ? (
                          <div>
                            <div>{formatLrd(inv.net_total_lrd)}</div>
                            {preferences.showUsd ? (
                              <div className="text-[11px] font-normal text-sub">
                                {formatUsdEquivalent(inv.net_total_lrd, fxRate)}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="w-24 h-1.5 rounded-full crm-subtle overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full"
                            style={{ width: `${inv.payment_progress_pct}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-sub num-tabular mt-0.5">
                          {inv.payment_progress_pct}% paid
                          {inv.balance_lrd != null && inv.balance_lrd > 0
                            ? ` · Bal ${formatLrd(inv.balance_lrd)}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge tone={clearanceTone(inv.exam_clearance)}>
                          {inv.exam_clearance_detail.status_label}
                        </Badge>
                      </td>
                      <td
                        className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {canWrite && inv.status !== 'void' && inv.status !== 'waived' ? (
                          <Button
                            className="px-2.5 py-1 text-[11px]"
                            onClick={() => setPayingInvoice(inv)}
                          >
                            Record Payment
                          </Button>
                        ) : null}
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          onClick={() => setInspectedInvoiceId(inv.id)}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {invoiceTotalPages > 1 ? (
                <div className="flex items-center justify-between border-t crm-border px-4 py-2.5 text-xs text-sub">
                  <span className="num-tabular">
                    Page {invoicePage} of {invoiceTotalPages} ({invoiceCount} invoices)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      className="px-2.5 py-1 text-[11px]"
                      disabled={invoicePage <= 1}
                      onClick={() => patchParams({ page: Math.max(1, invoicePage - 1) })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      className="px-2.5 py-1 text-[11px]"
                      disabled={invoicePage >= invoiceTotalPages}
                      onClick={() => patchParams({ page: Math.min(invoiceTotalPages, invoicePage + 1) })}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </Card>
      ) : null}

      {!error && ready && subtab === 'schedule' ? (
        <Card className="overflow-hidden">
          {schedules.length === 0 ? (
            <div className="p-6">
              <EmptyState>No fee schedules configured for the selected filters.</EmptyState>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                    <th className="py-3 px-4">Campus &amp; Division</th>
                    <th className="py-3 px-4">Session</th>
                    <th className="py-3 px-4">Tuition</th>
                    <th className="py-3 px-4">Reg &amp; ID</th>
                    <th className="py-3 px-4">Uniform &amp; Books</th>
                    <th className="py-3 px-4">WAEC / PTA</th>
                    <th className="py-3 px-4">Lab &amp; Medical</th>
                    <th className="py-3 px-4 text-right">Full Annual Total</th>
                    {canWrite ? <th className="py-3 px-4 text-right">Action</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y crm-border text-xs">
                  {schedules.map((row) => (
                    <tr key={row.id} className="crm-hover">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-main">{row.division_name}</div>
                        <div className="text-[11px] text-sub">{row.campus_name}</div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge tone={row.session === 'evening' ? 'info' : 'neutral'}>
                          {row.session_label}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 num-tabular">{formatLrd(row.tuition_lrd)}</td>
                      <td className="py-3 px-4 num-tabular">{formatLrd(row.registration_id_lrd)}</td>
                      <td className="py-3 px-4 num-tabular">{formatLrd(row.uniform_books_lrd)}</td>
                      <td className="py-3 px-4 num-tabular">{formatLrd(row.waec_pta_lrd)}</td>
                      <td className="py-3 px-4 num-tabular">
                        {formatLrd(row.lab_ict_lrd + row.medical_lrd)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold num-tabular text-main">
                        <div>{formatLrd(row.total_lrd)}</div>
                        {preferences.showUsd ? (
                          <div className="text-[11px] font-normal text-sub">
                            {formatUsdEquivalent(row.total_lrd, fxRate)}
                          </div>
                        ) : null}
                      </td>
                      {canWrite ? (
                        <td className="py-3 px-4 text-right">
                          <Button
                            variant="secondary"
                            className="px-2.5 py-1 text-[11px]"
                            onClick={() => setEditingSchedule(row)}
                          >
                            Edit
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
      ) : null}

      {!error && ready && subtab === 'ledger' && !financialMasked ? (
        <Card className="overflow-hidden">
          {payments.length === 0 ? (
            <div className="p-6">
              <EmptyState>No payment receipts recorded yet.</EmptyState>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                    <th className="py-3 px-4">Receipt ID</th>
                    <th className="py-3 px-4">Student &amp; Invoice</th>
                    <th className="py-3 px-4">Method &amp; Reference</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Amount (Settled LRD)</th>
                    <th className="py-3 px-4 text-right">Status / Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y crm-border text-xs">
                  {payments.map((rcp) => (
                    <tr key={rcp.id} className="crm-hover">
                      <td className="py-3 px-4 font-semibold text-main num-tabular">
                        {rcp.receipt_number}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-main font-medium">{rcp.student_name}</div>
                        <div className="text-[11px] text-sub num-tabular">{rcp.invoice_number}</div>
                      </td>
                      <td className="py-3 px-4 text-body">
                        <div>{rcp.method_label}</div>
                        {rcp.reference_number ? (
                          <div className="text-[11px] text-sub num-tabular">
                            {rcp.bank_name ? `${rcp.bank_name} · ` : ''}
                            {rcp.reference_number}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 num-tabular text-sub">
                        {rcp.paid_at.slice(0, 10)}
                      </td>
                      <td
                        className={`py-3 px-4 font-semibold num-tabular ${
                          rcp.status === 'voided' ? 'line-through text-sub' : 'text-main'
                        }`}
                      >
                        <div>{formatLrd(rcp.settled_amount_lrd ?? 0)}</div>
                        {rcp.tendered_currency === 'USD' ? (
                          <div className="text-[11px] font-normal text-sub">
                            USD {Number(rcp.tendered_amount ?? 0).toFixed(2)} @{' '}
                            {rcp.fx_rate_lrd_per_usd.toFixed(2)}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <Badge
                          tone={
                            rcp.status === 'voided'
                              ? 'danger'
                              : rcp.id.startsWith('offline-')
                                ? 'warn'
                                : 'success'
                          }
                        >
                          {rcp.status_label}
                        </Badge>
                        {rcp.id.startsWith('offline-') ? (
                          <span
                            className="inline-block px-2 py-0.5 text-[11px] text-sub"
                            data-tooltip="PDF receipt is available once synced online."
                          >
                            Pending sync
                          </span>
                        ) : (
                          <Button
                            variant="secondary"
                            className="px-2 py-0.5 text-[11px]"
                            onClick={() =>
                              void downloadReceiptPdf(rcp.id, `${rcp.receipt_number}.pdf`)
                            }
                          >
                            PDF
                          </Button>
                        )}
                        {canVoid && rcp.status !== 'voided' && !rcp.id.startsWith('offline-') ? (
                          <Button
                            variant="danger"
                            className="px-2 py-0.5 text-[11px]"
                            onClick={() => setVoidingReceipt(rcp)}
                          >
                            Void
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {paymentTotalPages > 1 ? (
                <div className="flex items-center justify-between border-t crm-border px-4 py-2.5 text-xs text-sub">
                  <span className="num-tabular">
                    Page {paymentPage} of {paymentTotalPages} ({paymentCount} receipts)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      className="px-2.5 py-1 text-[11px]"
                      disabled={paymentPage <= 1}
                      onClick={() => patchParams({ ledger_page: Math.max(1, paymentPage - 1) })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      className="px-2.5 py-1 text-[11px]"
                      disabled={paymentPage >= paymentTotalPages}
                      onClick={() => patchParams({ ledger_page: Math.min(paymentTotalPages, paymentPage + 1) })}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </Card>
      ) : null}

      {subtab === 'scholarships' ? (
        <ScholarshipsWardsTab
          academicYearId={academicYearId}
          fxRate={fxRate}
          showUsd={preferences.showUsd}
          search={search}
          onChanged={loadData}
        />
      ) : null}

      {subtab === 'payroll' && !financialMasked ? (
        <PayrollTab
          campuses={campuses}
          fxRate={fxRate}
          showUsd={preferences.showUsd}
          search={search}
          onChanged={loadData}
        />
      ) : null}

      {subtab === 'cashbook' && !financialMasked ? (
        <CashbookTab
          academicYearId={academicYearId}
          campuses={campuses}
          fxRate={fxRate}
          showUsd={preferences.showUsd}
          search={search}
          onClearSearch={() => patchParams({ q: null })}
          onChanged={loadData}
        />
      ) : null}

      <InvoiceInspectorDrawer
        open={inspectedInvoiceId !== null}
        invoiceId={inspectedInvoiceId}
        canWrite={canWrite}
        canVoid={canVoid}
        activeFxRate={fxRate}
        onClose={() => setInspectedInvoiceId(null)}
        onRecordPayment={(inv) => setPayingInvoice(inv)}
        onVoidReceipt={(rcp) => setVoidingReceipt(rcp)}
        onUpdated={loadData}
      />

      <RecordPaymentModal
        open={payingInvoice !== null}
        invoice={payingInvoice}
        activeFxRate={fxRate}
        onClose={() => setPayingInvoice(null)}
        onRecorded={() => {
          loadData()
          if (inspectedInvoiceId) {
            const current = inspectedInvoiceId
            setInspectedInvoiceId(null)
            setTimeout(() => setInspectedInvoiceId(current), 0)
          }
        }}
      />

      <VoidReceiptModal
        open={voidingReceipt !== null}
        receipt={voidingReceipt}
        onClose={() => setVoidingReceipt(null)}
        onVoided={() => {
          loadData()
          if (inspectedInvoiceId) {
            const current = inspectedInvoiceId
            setInspectedInvoiceId(null)
            setTimeout(() => setInspectedInvoiceId(current), 0)
          }
        }}
      />

      <FeeScheduleModal
        open={creatingSchedule || editingSchedule !== null}
        schedule={editingSchedule}
        academicYearId={academicYearId}
        campuses={campuses}
        divisions={divisions}
        activeFxRate={fxRate}
        onClose={() => {
          setCreatingSchedule(false)
          setEditingSchedule(null)
        }}
        onSaved={loadData}
      />

      <BatchInvoiceModal
        open={batchOpen}
        academicYearId={academicYearId}
        academicYearLabel={academicYearLabel}
        campuses={campuses}
        onClose={() => setBatchOpen(false)}
        onCompleted={loadData}
      />
    </div>
  )
}

function SummaryCard({
  label,
  lrd,
  fxRate,
  showUsd,
}: {
  label: string
  lrd: number
  fxRate: number
  showUsd: boolean
}) {
  return (
    <Card className="p-4">
      <div className="text-xs text-sub">{label}</div>
      <div className="text-base font-bold text-main num-tabular mt-1">{formatLrd(lrd)}</div>
      {showUsd ? (
        <div className="text-[11px] text-sub num-tabular mt-0.5">
          {formatUsdEquivalent(lrd, fxRate)}
        </div>
      ) : null}
    </Card>
  )
}
