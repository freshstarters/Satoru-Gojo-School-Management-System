import { useEffect, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { downloadPayslipPdf, fetchMyPayslips, type PayrollLineRecord } from '../../service/payroll.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'

export function MyPayslipsCard({ showUsd }: { showUsd: boolean }) {
  const [loaded, setLoaded] = useState(false)
  const [hasProfile, setHasProfile] = useState(false)
  const [fxRate, setFxRate] = useState(192)
  const [rows, setRows] = useState<PayrollLineRecord[]>([])
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchMyPayslips()
      .then((res) => {
        if (cancelled) return
        setHasProfile(res.has_staff_profile)
        setFxRate(res.lrd_per_usd)
        setRows(res.results)
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!loaded || !hasProfile || rows.length === 0) return null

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

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-main">My Payslips</h2>
          <p className="text-[11px] text-sub">Finalized monthly pay statements ready for download.</p>
        </div>
        <Badge tone="success">{rows.length} paid</Badge>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
              <th className="py-2 pr-3">Pay Month</th>
              <th className="py-2 pr-3">Campus</th>
              <th className="py-2 pr-3 text-right">Net Pay</th>
              <th className="py-2 text-right">Payslip</th>
            </tr>
          </thead>
          <tbody className="divide-y crm-border text-xs">
            {rows.slice(0, 6).map((row) => (
              <tr key={row.id}>
                <td className="py-2 pr-3 font-medium text-main num-tabular">{row.pay_month}</td>
                <td className="py-2 pr-3 text-sub">{row.campus_name}</td>
                <td className="py-2 pr-3 text-right font-semibold text-main num-tabular">
                  {formatLrd(row.net_pay_lrd)}
                  {showUsd ? (
                    <div className="text-[10px] font-normal text-sub">
                      {formatUsdEquivalent(row.net_pay_lrd, fxRate)}
                    </div>
                  ) : null}
                </td>
                <td className="py-2 text-right">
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
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
