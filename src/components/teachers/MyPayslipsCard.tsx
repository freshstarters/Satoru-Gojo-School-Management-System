import { useCallback, useEffect, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  downloadPayslipPdf,
  fetchMyPayslips,
  type MyPayslipsResponse,
  type PayrollLineRecord,
} from '../../service/payroll.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'

function wardStatusTone(status: string) {
  if (status === 'ACTIVE') return 'success' as const
  if (status === 'STAFF_INACTIVE_REVIEW') return 'warn' as const
  if (status === 'COMPLETED') return 'info' as const
  return 'neutral' as const
}

export function MyPayslipsCard({ showUsd }: { showUsd: boolean }) {
  const [data, setData] = useState<MyPayslipsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [showAll, setShowAll] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const loadPayslips = useCallback(async () => {
    setError('')
    try {
      const res = await fetchMyPayslips({
        page: showAll ? 1 : page,
        page_size: 12,
        show_all: showAll,
      })
      setData(res)
    } catch (caught) {
      setError(isApiError(caught) ? caught.detail : 'Could not load your payslips.')
    } finally {
      setLoading(false)
    }
  }, [page, showAll])

  useEffect(() => {
    let cancelled = false
    void fetchMyPayslips({
      page: showAll ? 1 : page,
      page_size: 12,
      show_all: showAll,
    })
      .then((res) => {
        if (cancelled) return
        setError('')
        setData(res)
      })
      .catch((caught) => {
        if (cancelled) return
        setError(isApiError(caught) ? caught.detail : 'Could not load your payslips.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page, showAll])

  async function handleDownload(row: PayrollLineRecord) {
    setDownloadingId(row.id)
    try {
      await downloadPayslipPdf(row.id, `PAYSLIP-${row.staff_code}-${row.pay_month}`)
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Could not download payslip PDF.', 'danger')
    } finally {
      setDownloadingId(null)
    }
  }

  if (loading) {
    return (
      <Card className="p-4">
        <LoadingState variant="table" rows={3} label="Loading your payslips..." />
      </Card>
    )
  }

  if (error) {
    return (
      <Card className="p-4">
        <ErrorState onRetry={() => void loadPayslips()}>{error}</ErrorState>
      </Card>
    )
  }

  if (!data || !data.has_staff_profile) {
    return null
  }

  const fxRate = data.lrd_per_usd || 192
  const rows = data.results
  const ownWards = data.own_wards ?? []
  const wardSummary = data.own_wards_summary
  const offCycle = data.off_cycle_adjustments ?? []

  return (
    <Card className="p-4 space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-main">My Payslips &amp; Own-Wards Hub</h2>
            <p className="text-[11px] text-sub">
              Finalized monthly pay statements, deduction breakdowns, and linked Teacher&apos;s Ward balances.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={data.count > 0 ? 'success' : 'neutral'}>{data.count} paid</Badge>
            {data.count > 12 ? (
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-[11px]"
                onClick={() => {
                  setShowAll((prev) => !prev)
                  setPage(1)
                }}
              >
                {showAll ? 'Paginate (12/page)' : `Show all (${data.count})`}
              </Button>
            ) : null}
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState>
            No finalized payslips yet. Once a monthly payroll run is marked paid, your statements and itemized deductions will appear here.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="py-2 pr-3">Pay Month</th>
                  <th className="py-2 pr-3 text-right">Gross</th>
                  <th className="py-2 pr-3 text-right">Allowances</th>
                  <th className="py-2 pr-3 text-right">Ward Ded.</th>
                  <th className="py-2 pr-3 text-right">LRA</th>
                  <th className="py-2 pr-3 text-right">NASSCORP</th>
                  <th className="py-2 pr-3 text-right">Other / Adj.</th>
                  <th className="py-2 pr-3 text-right">Net Pay</th>
                  <th className="py-2 text-right">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {rows.map((row) => {
                  const adjNet = row.adjustment_net_lrd ?? 0
                  const otherNet = adjNet - row.custom_deductions_lrd
                  return (
                    <tr key={row.id} className="crm-hover">
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="font-medium text-main num-tabular">{row.pay_month}</div>
                        <div className="text-[10px] text-sub">{row.campus_name}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right num-tabular text-body whitespace-nowrap">
                        {formatLrd(row.gross_pay_lrd)}
                      </td>
                      <td className="py-2.5 pr-3 text-right num-tabular text-body whitespace-nowrap">
                        {formatLrd(row.allowances_lrd)}
                      </td>
                      <td className="py-2.5 pr-3 text-right num-tabular text-body whitespace-nowrap">
                        {formatLrd(row.ward_deduction_lrd)}
                        {row.ward_deduction_capped ? (
                          <div className="text-[10px] text-amber-600">Capped</div>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 text-right num-tabular text-sub whitespace-nowrap">
                        {formatLrd(row.flat_lra_tax_lrd)}
                      </td>
                      <td className="py-2.5 pr-3 text-right num-tabular text-sub whitespace-nowrap">
                        {formatLrd(row.flat_nasscorp_lrd)}
                      </td>
                      <td className="py-2.5 pr-3 text-right num-tabular text-body whitespace-nowrap">
                        {otherNet === 0
                          ? '—'
                          : `${otherNet > 0 ? '+' : '-'}${formatLrd(Math.abs(otherNet))}`}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-main num-tabular whitespace-nowrap">
                        <div>{formatLrd(row.net_pay_lrd)}</div>
                        {showUsd ? (
                          <div className="text-[10px] font-normal text-sub">
                            {formatUsdEquivalent(row.net_pay_lrd, fxRate)}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          loading={downloadingId === row.id}
                          onClick={() => void handleDownload(row)}
                        >
                          Download PDF
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {!showAll && data.total_pages > 1 ? (
              <div className="flex items-center justify-between border-t crm-border pt-2.5 mt-2 text-xs text-sub">
                <span className="num-tabular">
                  Page {data.page} of {data.total_pages} ({data.count} payslips)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    className="px-2.5 py-1 text-[11px]"
                    disabled={!data.has_previous}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    className="px-2.5 py-1 text-[11px]"
                    disabled={!data.has_next}
                    onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Off-Cycle Adjustments */}
      {offCycle.length > 0 ? (
        <div className="border-t crm-border pt-4 space-y-2">
          <h3 className="text-xs font-semibold text-main">Off-Cycle Payroll Adjustments</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="py-1.5 pr-3">Date</th>
                  <th className="py-1.5 pr-3">Type</th>
                  <th className="py-1.5 pr-3">Reason</th>
                  <th className="py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {offCycle.map((adj) => (
                  <tr key={adj.id}>
                    <td className="py-2 pr-3 num-tabular text-sub whitespace-nowrap">
                      {adj.effective_date}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <Badge tone={adj.adjustment_type === 'PAYOUT' ? 'success' : 'warn'}>
                        {adj.adjustment_type_label}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 text-body">{adj.reason}</td>
                    <td className="py-2 text-right font-semibold num-tabular text-main whitespace-nowrap">
                      {adj.adjustment_type === 'PAYOUT' ? '+' : '-'}
                      {formatLrd(adj.amount_lrd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Own Teacher's Wards Summary */}
      <div className="border-t crm-border pt-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-main">
              My Linked Teacher&apos;s Wards
              {data.academic_year_label ? ` (AY ${data.academic_year_label})` : ''}
            </h3>
            <p className="text-[11px] text-sub">
              Your own active ward tuition coverage and monthly payroll installments.
            </p>
          </div>
          {wardSummary && ownWards.length > 0 ? (
            <div className="flex flex-wrap gap-3 text-[11px] text-sub num-tabular">
              <span>
                Active: <strong className="text-main">{wardSummary.active_count}</strong>
              </span>
              <span>
                Monthly:{' '}
                <strong className="text-main">
                  {formatLrd(wardSummary.total_monthly_installment_lrd)}
                </strong>
              </span>
              <span>
                Settled:{' '}
                <strong className="text-main">
                  {formatLrd(wardSummary.total_settled_lrd)}
                </strong>
              </span>
              <span>
                Remaining:{' '}
                <strong className="text-main">
                  {formatLrd(wardSummary.total_remaining_lrd)}
                </strong>
              </span>
            </div>
          ) : null}
        </div>

        {ownWards.length === 0 ? (
          <EmptyState>No Teacher&apos;s Wards linked to your staff profile this academic year.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="py-1.5 pr-3">Ward Student</th>
                  <th className="py-1.5 pr-3">Invoice</th>
                  <th className="py-1.5 pr-3 text-right">Monthly Installment</th>
                  <th className="py-1.5 pr-3 text-right">Settled via Payroll</th>
                  <th className="py-1.5 pr-3 text-right">Remaining</th>
                  <th className="py-1.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {ownWards.map((ward) => (
                  <tr key={ward.id}>
                    <td className="py-2 pr-3">
                      <div className="font-medium text-main">{ward.student_name}</div>
                      <div className="text-[10px] text-sub num-tabular">{ward.student_code}</div>
                    </td>
                    <td className="py-2 pr-3 text-sub num-tabular">
                      {ward.invoice_number || '—'}
                    </td>
                    <td className="py-2 pr-3 text-right num-tabular font-medium text-main whitespace-nowrap">
                      {formatLrd(ward.monthly_installment_lrd)} / mo
                    </td>
                    <td className="py-2 pr-3 text-right num-tabular text-body whitespace-nowrap">
                      {formatLrd(ward.settled_via_payroll_lrd)}
                    </td>
                    <td className="py-2 pr-3 text-right num-tabular text-main whitespace-nowrap">
                      {formatLrd(ward.remaining_covered_lrd)}
                      {showUsd ? (
                        <div className="text-[10px] font-normal text-sub">
                          {formatUsdEquivalent(ward.remaining_covered_lrd, fxRate)}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <Badge tone={wardStatusTone(ward.status)}>{ward.status_label}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  )
}
