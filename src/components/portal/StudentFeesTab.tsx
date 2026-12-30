import { useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { downloadReceiptPdf } from '../../service/finance.ts'
import type {
  PortalChildFees,
  PortalReportCardGate,
} from '../../service/parentPortal.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { formatLrd } from '../../utils/money.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState } from '../EmptyState.tsx'
import { ClearanceBadge, DualMoney } from './portalShared.tsx'

export function StudentFeesTab({
  lrdPerUsd,
  summary,
  clearance,
  invoices,
  receipts,
  showUsd,
}: {
  lrdPerUsd: number
  summary: PortalChildFees['summary']
  clearance: PortalReportCardGate
  invoices: PortalChildFees['invoices']
  receipts: PortalChildFees['receipts']
  showUsd: boolean
}) {
  const [downloadingId, setDownloadingId] = useState('')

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

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Total Billed</div>
          <DualMoney lrd={summary.total_billed_lrd} lrdPerUsd={lrdPerUsd} showUsd={showUsd} />
        </Card>
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Total Paid</div>
          <DualMoney
            lrd={summary.total_paid_lrd}
            lrdPerUsd={lrdPerUsd}
            showUsd={showUsd}
            className="text-lg font-semibold text-emerald-600 dark:text-emerald-400"
          />
        </Card>
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Outstanding Balance</div>
          <DualMoney
            lrd={summary.total_balance_lrd}
            lrdPerUsd={lrdPerUsd}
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
            FX Reference: 1 USD = {formatLrd(lrdPerUsd)}
          </div>
        </Card>
      </div>

      <Card className="p-3.5 text-xs text-sub">
        Direct mobile money checkout via Lonestar MTN MoMo (*156#) and Orange Money (*144#) is
        scheduled for a future release. Please visit the Business Manager office to pay or resolve
        any balance inquiries.
      </Card>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-main">My Invoices</h2>
        {invoices.length === 0 ? (
          <EmptyState>No tuition invoices have been issued to your account yet.</EmptyState>
        ) : (
          <>
            <div className="space-y-2 md:hidden">
              {invoices.map((inv) => {
                const st = inv.status.toLowerCase()
                return (
                  <Card key={inv.id} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="num-tabular font-semibold text-main">{inv.invoice_number}</span>
                      <Badge
                        tone={
                          st === 'paid' || st === 'waived'
                            ? 'success'
                            : st === 'overdue'
                              ? 'danger'
                              : st === 'partial'
                                ? 'info'
                                : 'warn'
                        }
                      >
                        {inv.status_label}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-sub">
                      {inv.academic_year}
                      {inv.due_date ? ` · Due ${inv.due_date}` : ''}
                    </div>
                    {(inv.scholarships?.length ?? 0) > 0 || inv.staff_ward ? (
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
                    <div className="grid grid-cols-3 gap-2 border-t crm-border pt-2">
                      <div>
                        <div className="text-[10px] text-sub">Net</div>
                        <div className="num-tabular font-medium text-main">
                          {formatLrd(inv.net_total_lrd)}
                        </div>
                        {inv.discount_lrd > 0 ? (
                          <div className="num-tabular text-[10px] text-sub">
                            -{formatLrd(inv.discount_lrd)}
                          </div>
                        ) : null}
                      </div>
                      <div>
                        <div className="text-[10px] text-sub">Paid</div>
                        <div className="num-tabular font-medium text-body">
                          {formatLrd(inv.paid_lrd)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-sub">Balance</div>
                        <div className="num-tabular font-semibold text-main">
                          {formatLrd(inv.balance_lrd)}
                        </div>
                        {(inv.credit_lrd ?? 0) > 0 ? (
                          <div className="num-tabular text-[10px]" style={{ color: 'var(--badge-success-text)' }}>
                            Credit: {formatLrd(inv.credit_lrd)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>

            <div className="crm-card hidden overflow-hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                      <th className="px-4 py-3">Invoice</th>
                      <th className="px-4 py-3">Academic Year &amp; Awards</th>
                      <th className="px-4 py-3 text-right">Gross / Concession</th>
                      <th className="px-4 py-3 text-right">Net Total</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3 text-right">Balance</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y crm-border text-xs">
                    {invoices.map((inv) => {
                      const st = inv.status.toLowerCase()
                      return (
                        <tr key={inv.id} className="crm-hover">
                          <td className="num-tabular px-4 py-3 font-medium text-main align-top">
                            {inv.invoice_number}
                          </td>
                          <td className="px-4 py-3 text-body align-top space-y-1">
                            <div>{inv.academic_year}</div>
                            {(inv.scholarships?.length ?? 0) > 0 || inv.staff_ward ? (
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
                                Monthly installment: {formatLrd(inv.staff_ward.monthly_installment_lrd)} · Settled:{' '}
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
                          <td className="num-tabular px-4 py-3 text-right text-body align-top">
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
                                    : st === 'partial'
                                      ? 'info'
                                      : 'warn'
                              }
                            >
                              {inv.status_label}
                            </Badge>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-main">Payment Receipts</h2>
        {receipts.length === 0 ? (
          <EmptyState>No payment receipts recorded yet.</EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {receipts.map((rec) => (
              <Card key={rec.id} className="flex flex-col justify-between gap-3 p-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="num-tabular font-semibold text-main">
                      {rec.receipt_number}
                    </span>
                    <Badge tone={rec.status.toLowerCase() === 'voided' ? 'danger' : 'success'}>
                      {rec.status_label}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-sub">
                    {rec.invoice_number} · {rec.method_label}
                  </div>
                  <div className="num-tabular font-medium text-main">
                    {formatLrd(rec.settled_amount_lrd)}
                  </div>
                  <div className="text-[10px] text-sub">
                    {formatMonroviaDateTime(rec.paid_at)}
                  </div>
                </div>
                <div>
                  <Button
                    variant="secondary"
                    className="px-2.5 py-1 text-xs"
                    disabled={downloadingId === rec.id}
                    onClick={() => void handleReceiptPdf(rec.id, rec.receipt_number)}
                  >
                    {downloadingId === rec.id ? 'Preparing PDF...' : 'Download Receipt PDF'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
