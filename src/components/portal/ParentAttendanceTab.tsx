import { useEffect, useState } from 'react'
import { isApiError } from '../../service/apiClient.ts'
import {
  fetchChildAttendance,
  type PortalChildAttendance,
} from '../../service/parentPortal.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Card } from '../Card.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { Select } from '../Select.tsx'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'Present', label: 'Present' },
  { value: 'Late', label: 'Late' },
  { value: 'Absent', label: 'Absent' },
  { value: 'Excused', label: 'Excused' },
]

function statusTone(status: string): BadgeTone {
  switch (status) {
    case 'Present':
      return 'success'
    case 'Late':
      return 'warn'
    case 'Absent':
      return 'danger'
    case 'Excused':
      return 'info'
    default:
      return 'neutral'
  }
}

export function ParentAttendanceTab({ studentId }: { studentId: string }) {
  const [data, setData] = useState<PortalChildAttendance | null>(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const reqKey = `${studentId}:${statusFilter}`
  const loading = loadedKey !== reqKey

  useEffect(() => {
    let cancelled = false
    void fetchChildAttendance(studentId, { status: statusFilter })
      .then((res) => {
        if (!cancelled) {
          setError('')
          setData(res)
          setLoadedKey(reqKey)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load attendance records.')
          setLoadedKey(reqKey)
        }
      })
    return () => {
      cancelled = true
    }
  }, [studentId, statusFilter, reqKey])

  const summary = data?.summary

  return (
    <div className="space-y-4">
      {summary ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-sub">Attendance Rate</div>
            <div className="num-tabular mt-1 text-lg font-semibold text-main">
              {summary.attendance_pct != null ? `${summary.attendance_pct}%` : '—'}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-sub">Present</div>
            <div className="num-tabular mt-1 text-lg font-semibold text-emerald-600 dark:text-emerald-400">
              {summary.present}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-sub">Late</div>
            <div className="num-tabular mt-1 text-lg font-semibold text-amber-600 dark:text-amber-400">
              {summary.late}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-sub">Absent</div>
            <div className="num-tabular mt-1 text-lg font-semibold text-rose-600 dark:text-rose-400">
              {summary.absent}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase text-sub">Excused</div>
            <div className="num-tabular mt-1 text-lg font-semibold text-main">
              {summary.excused}
            </div>
          </Card>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="w-44">
          <Select
            ariaLabel="Filter attendance status"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={setStatusFilter}
          />
        </div>
        <ClearFiltersButton
          visible={Boolean(statusFilter)}
          onClick={() => setStatusFilter('')}
        />
      </div>

      {error ? <ErrorState>{error}</ErrorState> : null}

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Classroom</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Arrival</th>
                <th className="px-4 py-3">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y crm-border text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-sub">
                    Loading attendance...
                  </td>
                </tr>
              ) : !data || data.records.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6">
                    <EmptyState>No attendance records match the selected filter.</EmptyState>
                  </td>
                </tr>
              ) : (
                data.records.map((row) => (
                  <tr key={row.id} className="crm-hover">
                    <td className="num-tabular px-4 py-3 font-medium text-main">{row.date}</td>
                    <td className="px-4 py-3 text-body">{row.classroom_name}</td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                    </td>
                    <td className="num-tabular px-4 py-3 text-sub">
                      {row.arrival_time || '—'}
                    </td>
                    <td className="px-4 py-3 text-sub">{row.remark || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
