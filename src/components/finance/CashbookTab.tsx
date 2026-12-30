import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { Checkbox } from '../Checkbox.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'
import { Select } from '../Select.tsx'
import { Subtabs } from '../Subtabs.tsx'
import { RecordExpenseModal } from './RecordExpenseModal.tsx'
import { VoidExpenseModal } from './VoidExpenseModal.tsx'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  downloadCashbookCsv,
  fetchCashbookSummary,
  fetchExpenses,
  type CashbookSummaryResponse,
  type ExpenseCategory,
  type ExpenseEntryRecord,
} from '../../service/cashbook.ts'
import type { CampusRecord } from '../../service/settings.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'

function categoryTone(category: ExpenseCategory) {
  switch (category) {
    case 'STAFF_PAYROLL':
      return 'info' as const
    case 'UTILITIES_FUEL':
      return 'warn' as const
    case 'TRANSPORT_FUEL':
      return 'success' as const
    case 'SUPPLIES_LAB':
      return 'info' as const
    case 'MAINTENANCE':
      return 'warn' as const
    default:
      return 'neutral' as const
  }
}

function monthBounds(offsetMonths: number): { from: string; to: string } {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + offsetMonths
  const start = new Date(Date.UTC(year, month, 1))
  const end = new Date(Date.UTC(year, month + 1, 0))
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  }
}

export function CashbookTab({
  academicYearId,
  campuses,
  fxRate,
  showUsd,
  search,
  onClearSearch,
  onChanged,
}: {
  academicYearId: string
  campuses: CampusRecord[]
  fxRate: number
  showUsd: boolean
  search: string
  onClearSearch?: () => void
  onChanged?: () => void
}) {
  const { isOnline } = useNetworkStatus()
  const [searchParams, setSearchParams] = useSearchParams()

  const rawPreset = searchParams.get('cb_preset') || 'all'
  const preset: 'all' | 'this_month' | 'last_month' | 'custom' =
    rawPreset === 'this_month' || rawPreset === 'last_month' || rawPreset === 'custom'
      ? rawPreset
      : 'all'
  const dateFrom = searchParams.get('cb_from') || ''
  const dateTo = searchParams.get('cb_to') || ''
  const campusFilter = searchParams.get('cb_campus') || ''
  const categoryFilter = searchParams.get('cb_category') || ''
  const statusFilter = searchParams.get('cb_status') || ''
  const includeVoidedCsv = searchParams.get('cb_voided_csv') === 'true'
  const page = Math.max(1, Number(searchParams.get('cb_page') || '1') || 1)

  const patchCashbookParams = useCallback(
    (patch: Record<string, string | number | boolean | null | undefined>) => {
      const next = new URLSearchParams(searchParams)
      for (const [key, value] of Object.entries(patch)) {
        if (
          value == null ||
          value === '' ||
          value === false ||
          (key === 'cb_preset' && value === 'all') ||
          (key === 'cb_page' && Number(value) <= 1)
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

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState<CashbookSummaryResponse | null>(null)
  const [expenses, setExpenses] = useState<ExpenseEntryRecord[]>([])
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [liveFx, setLiveFx] = useState(fxRate)

  const [recordOpen, setRecordOpen] = useState(false)
  const [voidingExpense, setVoidingExpense] = useState<ExpenseEntryRecord | null>(null)
  const [exporting, setExporting] = useState(false)

  const filterParams = useMemo(
    () => ({
      academic_year_id: academicYearId || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      campus_id: campusFilter || undefined,
      category: categoryFilter || undefined,
      status: statusFilter || undefined,
      q: search.trim() || undefined,
      page,
      page_size: 50,
    }),
    [academicYearId, dateFrom, dateTo, campusFilter, categoryFilter, statusFilter, search, page],
  )

  const fetchAll = useCallback(async () => {
    const [sumRes, expRes] = await Promise.all([
      fetchCashbookSummary({
        academic_year_id: academicYearId || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        campus_id: campusFilter || undefined,
      }),
      fetchExpenses(filterParams),
    ])
    return { sumRes, expRes }
  }, [academicYearId, dateFrom, dateTo, campusFilter, filterParams])

  const loadData = useCallback(async () => {
    setError('')
    try {
      const { sumRes, expRes } = await fetchAll()
      setSummary(sumRes)
      setExpenses(expRes.results)
      setTotalPages(expRes.total_pages || 1)
      setTotalCount(expRes.count)
      setLiveFx(sumRes.lrd_per_usd || expRes.lrd_per_usd || fxRate)
    } catch (caught) {
      setError(isApiError(caught) ? caught.detail : 'Could not load operational cashbook.')
    } finally {
      setLoading(false)
    }
  }, [fetchAll, fxRate])

  useEffect(() => {
    let cancelled = false
    void fetchAll()
      .then(({ sumRes, expRes }) => {
        if (cancelled) return
        setError('')
        setSummary(sumRes)
        setExpenses(expRes.results)
        setTotalPages(expRes.total_pages || 1)
        setTotalCount(expRes.count)
        setLiveFx(sumRes.lrd_per_usd || expRes.lrd_per_usd || fxRate)
        setLoading(false)
      })
      .catch((caught) => {
        if (cancelled) return
        setError(isApiError(caught) ? caught.detail : 'Could not load operational cashbook.')
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [fetchAll, fxRate])

  function applyPreset(next: 'all' | 'this_month' | 'last_month') {
    if (next === 'all') {
      patchCashbookParams({ cb_preset: 'all', cb_from: null, cb_to: null, cb_page: null })
    } else if (next === 'this_month') {
      const b = monthBounds(0)
      patchCashbookParams({ cb_preset: 'this_month', cb_from: b.from, cb_to: b.to, cb_page: null })
    } else {
      const b = monthBounds(-1)
      patchCashbookParams({ cb_preset: 'last_month', cb_from: b.from, cb_to: b.to, cb_page: null })
    }
  }

  function clearFilters() {
    patchCashbookParams({
      cb_preset: 'all',
      cb_from: null,
      cb_to: null,
      cb_campus: null,
      cb_category: null,
      cb_status: null,
      cb_page: null,
      q: null,
    })
    onClearSearch?.()
  }

  async function handleExportCsv() {
    if (!isOnline) {
      pushToast('Exporting CSV requires an active online connection.', 'warn')
      return
    }
    setExporting(true)
    try {
      await downloadCashbookCsv({
        academic_year_id: academicYearId || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        campus_id: campusFilter || undefined,
        category: categoryFilter || undefined,
        include_voided: includeVoidedCsv,
      })
      pushToast('Cashbook ledger CSV downloaded.', 'success')
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Could not export cashbook CSV.', 'danger')
    } finally {
      setExporting(false)
    }
  }

  const hasFilters = Boolean(
    dateFrom || dateTo || campusFilter || categoryFilter || statusFilter || search.trim(),
  )

  const campusOptions = useMemo(
    () => [
      { value: '', label: 'All Campuses' },
      { value: 'schoolwide', label: 'School-wide (Central)' },
      ...campuses.map((c) => ({ value: c.id, label: c.name })),
    ],
    [campuses],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Subtabs
            tabs={[
              { id: 'all', label: 'All Dates' },
              { id: 'this_month', label: 'This Month' },
              { id: 'last_month', label: 'Last Month' },
            ]}
            value={preset === 'custom' ? '' : preset}
            onChange={(val) => applyPreset(val as 'all' | 'this_month' | 'last_month')}
          />
          <div className="w-36">
            <DatePicker
              ariaLabel="Cashbook start date"
              value={dateFrom}
              onChange={(val) => {
                patchCashbookParams({ cb_from: val || null, cb_preset: 'custom', cb_page: null })
              }}
            />
          </div>
          <span className="text-xs text-sub">to</span>
          <div className="w-36">
            <DatePicker
              ariaLabel="Cashbook end date"
              value={dateTo}
              onChange={(val) => {
                patchCashbookParams({ cb_to: val || null, cb_preset: 'custom', cb_page: null })
              }}
            />
          </div>
          <div className="w-44">
            <Select
              ariaLabel="Filter cashbook by campus"
              value={campusFilter}
              onChange={(val) => {
                patchCashbookParams({ cb_campus: val || null, cb_page: null })
              }}
              options={campusOptions}
            />
          </div>
          <div className="w-48">
            <Select
              ariaLabel="Filter expenses by category"
              value={categoryFilter}
              onChange={(val) => {
                patchCashbookParams({ cb_category: val || null, cb_page: null })
              }}
              options={[
                { value: '', label: 'All Categories' },
                { value: 'UTILITIES_FUEL', label: 'Utilities & Generator Fuel' },
                { value: 'SUPPLIES_LAB', label: 'Supplies & Lab' },
                { value: 'MAINTENANCE', label: 'Maintenance & Repairs' },
                { value: 'TRANSPORT_FUEL', label: 'Transport & Fuel' },
                { value: 'STAFF_PAYROLL', label: 'Staff Payroll' },
                { value: 'ADMIN_MISC', label: 'Admin & Misc' },
              ]}
            />
          </div>
          <div className="w-36">
            <Select
              ariaLabel="Filter expenses by status"
              value={statusFilter}
              onChange={(val) => {
                patchCashbookParams({ cb_status: val || null, cb_page: null })
              }}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'CONFIRMED', label: 'Confirmed' },
                { value: 'VOIDED', label: 'Voided' },
              ]}
            />
          </div>
          <ClearFiltersButton visible={hasFilters} onClick={clearFilters} />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Checkbox
            checked={includeVoidedCsv}
            onChange={(checked) => patchCashbookParams({ cb_voided_csv: checked })}
            label={<span className="text-[11px] text-sub">Include voided in CSV</span>}
          />
          <Button
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            loading={exporting}
            disabled={!isOnline}
            onClick={() => void handleExportCsv()}
          >
            Export CSV
          </Button>
          <Button
            className="px-3 py-1.5 text-xs"
            disabled={!isOnline}
            onClick={() => setRecordOpen(true)}
          >
            + Record Expense
          </Button>
        </div>
      </div>

      {error ? <ErrorState onRetry={() => void loadData()}>{error}</ErrorState> : null}
      {!error && loading ? (
        <LoadingState variant="table" rows={6} label="Loading operational cashbook..." />
      ) : null}

      {!error && !loading && summary ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-4">
              <div className="text-xs text-sub">Cash-In (Tuition Receipts)</div>
              <div className="text-lg font-bold text-main num-tabular mt-1">
                {formatLrd(summary.cash_in_lrd)}
              </div>
              {showUsd ? (
                <div className="text-[11px] text-sub num-tabular mt-0.5">
                  {formatUsdEquivalent(summary.cash_in_lrd, liveFx)}
                </div>
              ) : null}
              <div className="text-[11px] text-sub num-tabular mt-1">
                {summary.cash_in_count} confirmed receipt(s)
              </div>
            </Card>

            <Card className="p-4">
              <div className="text-xs text-sub">Cash-Out (Payroll + Expenses)</div>
              <div className="text-lg font-bold text-main num-tabular mt-1">
                {formatLrd(summary.cash_out_lrd)}
              </div>
              {showUsd ? (
                <div className="text-[11px] text-sub num-tabular mt-0.5">
                  {formatUsdEquivalent(summary.cash_out_lrd, liveFx)}
                </div>
              ) : null}
              <div className="text-[11px] text-sub num-tabular mt-1">
                Payroll {formatLrd(summary.payroll_out_lrd)} · Ops{' '}
                {formatLrd(summary.operational_out_lrd)}
                {summary.refunded_credits_lrd > 0
                  ? ` · Refunds ${formatLrd(summary.refunded_credits_lrd)}`
                  : ''}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-sub">Net Cashflow</div>
                <Badge tone={summary.net_cashflow_lrd >= 0 ? 'success' : 'danger'}>
                  {summary.net_cashflow_lrd >= 0 ? 'Surplus' : 'Deficit'}
                </Badge>
              </div>
              <div className="text-lg font-bold text-main num-tabular mt-1">
                {formatLrd(summary.net_cashflow_lrd)}
              </div>
              {showUsd ? (
                <div className="text-[11px] text-sub num-tabular mt-0.5">
                  {formatUsdEquivalent(summary.net_cashflow_lrd, liveFx)}
                </div>
              ) : null}
              <div className="text-[11px] text-sub num-tabular mt-1">
                {summary.voided_expenses_count} voided entry(ies) excluded (
                {formatLrd(summary.voided_expenses_lrd)})
              </div>
            </Card>
          </div>

          {summary.payroll_ward_offsets_lrd > 0 ||
          summary.refunded_credits_lrd > 0 ||
          (summary.payroll_clawbacks_in_lrd ?? 0) > 0 ? (
            <div className="rounded-lg crm-subtle px-3.5 py-2 text-[11px] text-sub flex flex-wrap gap-x-5 gap-y-1 num-tabular">
              {summary.payroll_ward_offsets_lrd > 0 ? (
                <span>
                  Non-cash Teacher&apos;s Ward payroll offsets (excluded from Cash-In; already netted
                  from Staff Payroll Cash-Out): {formatLrd(summary.payroll_ward_offsets_lrd)}
                </span>
              ) : null}
              {(summary.payroll_clawbacks_in_lrd ?? 0) > 0 ? (
                <span>
                  Off-cycle Payroll Clawback Recoveries included in Cash-In:{' '}
                  {formatLrd(summary.payroll_clawbacks_in_lrd ?? 0)}
                </span>
              ) : null}
              {summary.refunded_credits_lrd > 0 ? (
                <span>
                  Tuition overpayment cash refunds included in Cash-Out (reconciled 1:1 with cash on
                  hand): {formatLrd(summary.refunded_credits_lrd)}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-xs font-semibold text-main">Cash-Out Category Breakdown</h2>
                  <p className="text-[11px] text-sub">
                    Confirmed outflows across operational categories and paid payroll runs
                  </p>
                </div>
                <span className="text-[11px] text-sub num-tabular">
                  {summary.cash_out_count} entries
                </span>
              </div>
              <div className="space-y-2.5">
                {summary.category_breakdown.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge tone={categoryTone(cat.category)}>{cat.category_label}</Badge>
                        <span className="text-[11px] text-sub num-tabular">({cat.count})</span>
                      </div>
                      <div className="text-right num-tabular whitespace-nowrap">
                        <span className="font-semibold text-main">{formatLrd(cat.total_lrd)}</span>
                        <span className="text-[11px] text-sub ml-1.5">
                          {cat.share_pct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full crm-subtle overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(0, cat.share_pct))}%`,
                          backgroundColor: 'var(--brand-primary)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-4 overflow-hidden">
              <div className="mb-3">
                <h2 className="text-xs font-semibold text-main">Monthly Cashflow Summary</h2>
                <p className="text-[11px] text-sub">
                  Strict cash-basis Cash-In vs. Payroll and Operational Cash-Out
                </p>
              </div>
              {summary.monthly_series.length === 0 ? (
                <EmptyState>No cashflow activity recorded for the selected period.</EmptyState>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                        <th className="py-2 pr-3">Month</th>
                        <th className="py-2 px-2 text-right">Cash-In</th>
                        <th className="py-2 px-2 text-right">Payroll</th>
                        <th className="py-2 px-2 text-right">Expenses</th>
                        <th className="py-2 pl-2 text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y crm-border text-xs num-tabular">
                      {summary.monthly_series.map((pt) => (
                        <tr key={pt.month} className="crm-hover">
                          <td className="py-2 pr-3 font-medium text-main">{pt.month}</td>
                          <td className="py-2 px-2 text-right text-body">
                            {formatLrd(pt.cash_in_lrd)}
                          </td>
                          <td className="py-2 px-2 text-right text-body">
                            {formatLrd(pt.payroll_out_lrd)}
                          </td>
                          <td className="py-2 px-2 text-right text-body">
                            {formatLrd(pt.operational_out_lrd)}
                          </td>
                          <td className="py-2 pl-2 text-right font-semibold text-main">
                            {formatLrd(pt.net_cashflow_lrd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b crm-border">
              <div>
                <h2 className="text-xs font-semibold text-main">Expense &amp; Payroll Outflow Ledger</h2>
                <p className="text-[11px] text-sub">
                  Immutable cash-out records. Payroll rows auto-post when a Payroll Run is marked PAID.
                </p>
              </div>
              <span className="text-[11px] text-sub num-tabular">{totalCount} entries</span>
            </div>
            {expenses.length === 0 ? (
              <div className="p-6">
                <EmptyState>No cashbook expenses match your current filters.</EmptyState>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Payee &amp; Description</th>
                      <th className="py-3 px-4">Campus</th>
                      <th className="py-3 px-4">Method &amp; Ref</th>
                      <th className="py-3 px-4 text-right">Amount (Settled LRD)</th>
                      <th className="py-3 px-4 text-right">Status / Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y crm-border text-xs">
                    {expenses.map((row) => (
                      <tr key={row.id} className="crm-hover">
                        <td className="py-3 px-4 num-tabular text-sub whitespace-nowrap">
                          {row.expense_date}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Badge tone={categoryTone(row.category)}>{row.category_label}</Badge>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-semibold text-main">{row.payee}</div>
                          <div className="text-[11px] text-sub">{row.description}</div>
                          {row.status === 'VOIDED' && row.void_reason ? (
                            <div
                              className="text-[11px] mt-0.5"
                              style={{ color: 'var(--badge-danger-text)' }}
                            >
                              Void reason: {row.void_reason}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 text-body whitespace-nowrap">
                          {row.campus_name}
                        </td>
                        <td className="py-3 px-4 text-body">
                          <div>{row.payment_method_label}</div>
                          {row.reference_number ? (
                            <div className="text-[11px] text-sub num-tabular">
                              {row.reference_number}
                            </div>
                          ) : null}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold num-tabular whitespace-nowrap ${
                            row.status === 'VOIDED' ? 'line-through text-sub' : 'text-main'
                          }`}
                        >
                          <div>{formatLrd(row.settled_amount_lrd)}</div>
                          {row.tendered_currency === 'USD' ? (
                            <div className="text-[11px] font-normal text-sub">
                              USD {row.tendered_amount.toFixed(2)} @{' '}
                              {row.fx_rate_lrd_per_usd.toFixed(2)}
                            </div>
                          ) : showUsd ? (
                            <div className="text-[11px] font-normal text-sub">
                              {formatUsdEquivalent(row.settled_amount_lrd, liveFx)}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <Badge tone={row.status === 'VOIDED' ? 'danger' : 'success'}>
                            {row.status_label}
                          </Badge>
                          {row.is_payroll_linked ? (
                            <span
                              className="inline-block px-2 py-0.5 text-[11px] text-sub"
                              data-tooltip="Auto-posted from a paid payroll run. Managed via Payroll."
                            >
                              Payroll-linked
                            </span>
                          ) : row.status === 'CONFIRMED' ? (
                            <Button
                              variant="danger"
                              className="px-2 py-0.5 text-[11px]"
                              disabled={!isOnline}
                              onClick={() => setVoidingExpense(row)}
                            >
                              Void
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {totalPages > 1 ? (
                  <div className="flex items-center justify-between border-t crm-border px-4 py-2.5 text-xs text-sub">
                    <span className="num-tabular">
                      Page {page} of {totalPages} ({totalCount} entries)
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        className="px-2.5 py-1 text-[11px]"
                        disabled={page <= 1}
                        onClick={() => patchCashbookParams({ cb_page: Math.max(1, page - 1) })}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        className="px-2.5 py-1 text-[11px]"
                        disabled={page >= totalPages}
                        onClick={() => patchCashbookParams({ cb_page: Math.min(totalPages, page + 1) })}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </Card>
        </>
      ) : null}

      <RecordExpenseModal
        open={recordOpen}
        academicYearId={academicYearId}
        campuses={campuses}
        activeFxRate={liveFx}
        onClose={() => setRecordOpen(false)}
        onCreated={() => {
          void loadData()
          onChanged?.()
        }}
      />

      <VoidExpenseModal
        open={voidingExpense !== null}
        expense={voidingExpense}
        onClose={() => setVoidingExpense(null)}
        onVoided={() => {
          void loadData()
          onChanged?.()
        }}
      />
    </div>
  )
}
