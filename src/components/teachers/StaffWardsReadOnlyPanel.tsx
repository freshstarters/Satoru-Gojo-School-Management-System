import { useEffect, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'
import { isApiError } from '../../service/apiClient.ts'
import {
  fetchStaffWardAssignments,
  type StaffWardAssignmentRecord,
} from '../../service/finance.ts'
import { formatLrd } from '../../utils/money.ts'

export function StaffWardsReadOnlyPanel({ search }: { search: string }) {
  const [rows, setRows] = useState<StaffWardAssignmentRecord[]>([])
  const [masked, setMasked] = useState(true)
  const [yearLabel, setYearLabel] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    void fetchStaffWardAssignments({ q: search.trim() || undefined })
      .then((res) => {
        if (cancelled) return
        setError('')
        setRows(res.results)
        setMasked(Boolean(res.financial_masked))
        setYearLabel(res.academic_year_label || '')
      })
      .catch((caught) => {
        if (cancelled) return
        setError(isApiError(caught) ? caught.detail : "Could not load Teacher's Ward assignments.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [search, reloadKey])

  if (error) {
    return <ErrorState onRetry={() => setReloadKey((k) => k + 1)}>{error}</ErrorState>
  }
  if (loading) {
    return <LoadingState variant="table" rows={5} label="Loading staff wards..." />
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b crm-border px-4 py-3">
        <div>
          <h2 className="text-xs font-semibold text-main">
            Teacher&apos;s Ward Assignments {yearLabel ? `(AY ${yearLabel})` : ''}
          </h2>
          <p className="text-[11px] text-sub">
            Read-only overview of staff-linked student wards.
            {masked ? ' Financial amounts are masked under your current role.' : ''}
          </p>
        </div>
        <span className="num-tabular text-[11px] text-sub">{rows.length} ward(s)</span>
      </div>
      {rows.length === 0 ? (
        <div className="p-6">
          <EmptyState>No Teacher&apos;s Ward assignments found.</EmptyState>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Student Ward</th>
                <th className="px-4 py-3">Sponsoring Staff</th>
                <th className="px-4 py-3">Campus</th>
                {!masked ? <th className="px-4 py-3 text-right">Monthly Installment</th> : null}
                {!masked ? <th className="px-4 py-3 text-right">Remaining</th> : null}
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y crm-border text-xs">
              {rows.map((row) => (
                <tr key={row.id} className="crm-hover">
                  <td className="px-4 py-3">
                    <div className="font-medium text-main">{row.student_name}</div>
                    <div className="num-tabular text-[11px] text-sub">{row.student_code}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-main">{row.staff_name}</div>
                    <div className="text-[11px] text-sub">{row.staff_role_label}</div>
                  </td>
                  <td className="px-4 py-3 text-body">{row.campus_name || 'School-wide'}</td>
                  {!masked ? (
                    <td className="num-tabular px-4 py-3 text-right text-body">
                      {formatLrd(row.monthly_installment_lrd ?? 0)}
                    </td>
                  ) : null}
                  {!masked ? (
                    <td className="num-tabular px-4 py-3 text-right font-semibold text-main">
                      {formatLrd(row.remaining_covered_lrd ?? 0)}
                    </td>
                  ) : null}
                  <td className="px-4 py-3">
                    <Badge
                      tone={
                        row.status === 'ACTIVE'
                          ? 'success'
                          : row.status === 'STAFF_INACTIVE_REVIEW'
                            ? 'warn'
                            : 'neutral'
                      }
                    >
                      {row.status_label}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
