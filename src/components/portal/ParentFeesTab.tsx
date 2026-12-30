import { useEffect, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { downloadReceiptPdf } from '../../service/finance.ts'
import { fetchChildFees, type PortalChildFees } from '../../service/parentPortal.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { formatLrd } from '../../utils/money.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { ClearanceBadge, DualMoney } from './portalShared.tsx'
import { LoadingState } from '../LoadingState.tsx'

export function ParentFeesTab({
  studentId,
  showUsd,
}: {
  studentId: string
  showUsd: boolean
}) {
  const [data, setData] = useState<PortalChildFees | null>(null)
  const [downloadingId, setDownloadingId] = useState('')
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const loading = loadedId !== studentId

  useEffect(() => {
    let cancelled = false
    void fetchChildFees(studentId)
      .then((res) => {
        if (!cancelled) {
          setError('')
          setData(res)
          setLoadedId(studentId)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load fee ledger.')
          setLoadedId(studentId)
        }
      })
    return () => {
      cancelled = true
    }
  }, [studentId])

  async function handleReceiptPdf(receiptId: string, receiptNumber: string) {
    setDownloadingId(receiptId)
    try {
      await downloadReceiptPdf(receiptId, `${receiptNumber}.pdf`)
      pushToast(`Downloaded ${receiptNumber}.pdf`, 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to download receipt PDF.', 'danger')
    } finally {
      setDownloadingId('')
    }
  }

  if (loading) {
    return <LoadingState variant="card" label="Loading tuition and receipts..." />
  }
  if (error) {
    return <ErrorState>{error}</ErrorState>
  }
  if (!data) {
    return <EmptyState>No fee records found for this child.</EmptyState>
  }

  const { summary, clearance, invoices, receipts, lrd_per_usd } = data

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Total Billed</div>
          <DualMoney lrd={summary.total_billed_lrd} lrdPerUsd={lrd_per_usd} showUsd={showUsd} />
        </Card>
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Total Paid</div>
          <DualMoney
            lrd={summary.total_paid_lrd}
            lrdPerUsd={lrd_per_usd}
            showUsd={showUsd}
            className="text-lg font-semibold text-emerald-600 dark:text-emerald-400"
          />
        </Card>
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Outstanding Balance</div>
          <DualMoney
            lrd={summary.total_balance_lrd}
            lrdPerUsd={lrd_per_usd}
            showUsd={showUsd}
            className="text-lg font-semibold text-main"
          />
        </Card>
        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Exam Clearance</div>
          <div>
            <ClearanceBadge status={clearance.clearance_status} />
          </div>
          <div className="text-[11px] text-sub">
            FX Reference: 1 USD = {formatLrd(lrd_per_usd)}
          </div>
        </Card>
      </div>

      <Card className="p-3.5 text-xs text-sub">
        Direct mobile money checkout via Lonestar MTN MoMo (*156#) and Orange Money (*144#) is
        scheduled for a future release. Please visit the Business Manager office or submit a Fees
        &amp; Clearance inquiry for payment confirmation.
      </Card>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-main">Student Invoices</h2>
        <div className="crm-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Year / Session &amp; Awards</th>
                  <th className="px-4 py-3 text-right">Gross / Concession</th>
                  <th className="px-4 py-3 text-right">Net Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6">
                      <EmptyState>No invoices issued yet.</EmptyState>
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const st = inv.status.toLowerCase()
                    const hasAwards = (inv.scholarships?.length ?? 0) > 0 || Boolean(inv.staff_ward)
                    return (
                      <tr key={inv.id} className="crm-hover">
                        <td className="num-tabular px-4 py-3 font-medium text-main align-top">
                          {inv.invoice_number}
                        </td>
                        <td className="px-4 py-3 text-body align-top space-y-1">
                          <div>
                            {inv.academic_year}
                            {inv.session ? ` · ${inv.session}` : ''}
                          </div>
                          {hasAwards ? (
                            <div className="flex flex-wrap gap-1">
                              {inv.scholarships?.map((s) => (
                                <Badge key={s.id} tone="info">
                                  {s.program_name}
                                </Badge>
                              ))}
                              {inv.staff_ward ? (
                                <Badge tone={inv.staff_ward.staff_backed ? 'success' : 'warn'}>
                                  {inv.staff_ward.staff_backed
                                    ? "Teacher's Ward (Staff-Backed)"
                                    : `Ward · ${inv.staff_ward.status_label}`}
                                </Badge>
                              ) : null}
                            </div>
                          ) : null}
                          {inv.staff_ward && inv.staff_ward.monthly_installment_lrd > 0 ? (
                            <div className="text-[11px] text-sub num-tabular">
                              Monthly payroll installment: {formatLrd(inv.staff_ward.monthly_installment_lrd)} · Settled:{' '}
                              {formatLrd(inv.staff_ward.settled_via_payroll_lrd)}
                            </div>
                          ) : null}
                        </td>
                        <td className="num-tabular px-4 py-3 text-right text-body align-top">
                          <div>{formatLrd(inv.total_lrd)}</div>
                          {inv.discount_lrd > 0 ? (
                            <div className="text-[11px] text-sub">
                              -{formatLrd(inv.discount_lrd)} concession
                            </div>
                          ) : null}
                          {(inv.credit_lrd ?? 0) > 0 ? (
                            <div className="text-[11px]" style={{ color: 'var(--badge-success-text)' }}>
                              Credit: {formatLrd(inv.credit_lrd)}
                            </div>
                          ) : null}
                        </td>
                        <td className="num-tabular px-4 py-3 text-right text-body align-top">
                          {formatLrd(inv.net_total_lrd)}
                        </td>
                        <td className="num-tabular px-4 py-3 text-right align-top" style={{ color: 'var(--badge-success-text)' }}>
                          <div>{formatLrd(inv.paid_lrd)}</div>
                          {(inv.credit_applied_lrd ?? 0) > 0 ? (
                            <div className="text-[11px] text-sub">
                              +{formatLrd(inv.credit_applied_lrd ?? 0)} credit
                            </div>
                          ) : null}
                        </td>
                        <td className="num-tabular px-4 py-3 text-right font-semibold text-main align-top">
                          {formatLrd(inv.balance_lrd)}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <Badge
                            tone={
                              st === 'paid' || st === 'waived'
                                ? 'success'
                                : st === 'overdue'
                                  ? 'danger'
                                  : 'warn'
                            }
                          >
                            {inv.status_label}
                          </Badge>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-main">Payment Receipts</h2>
        <div className="crm-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="px-4 py-3">Receipt No.</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Tendered</th>
                  <th className="px-4 py-3 text-right">Settled (LRD)</th>
                  <th className="px-4 py-3">Paid At</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {receipts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6">
                      <EmptyState>No payment receipts recorded yet.</EmptyState>
                    </td>
                  </tr>
                ) : (
                  receipts.map((rec) => (
                    <tr key={rec.id} className="crm-hover">
                      <td className="num-tabular px-4 py-3 font-medium text-main">
                        {rec.receipt_number}
                      </td>
                      <td className="px-4 py-3 text-body">{rec.method_label}</td>
                      <td className="num-tabular px-4 py-3 text-right text-body">
                        {rec.tendered_currency} {rec.tendered_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="num-tabular px-4 py-3 text-right font-medium text-main">
                        {formatLrd(rec.settled_amount_lrd)}
                      </td>
                      <td className="px-4 py-3 text-sub">
                        {formatMonroviaDateTime(rec.paid_at)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={rec.status === 'confirmed' ? 'success' : 'danger'}>
                          {rec.status_label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          disabled={downloadingId === rec.id}
                          onClick={() => void handleReceiptPdf(rec.id, rec.receipt_number)}
                        >
                          {downloadingId === rec.id ? 'Downloading...' : 'Download PDF'}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
