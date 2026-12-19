import { useState } from 'react'
import type {
  PortalChildAttendance,
  PortalChildOverview,
} from '../../service/parentPortal.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Card } from '../Card.tsx'
import { EmptyState } from '../EmptyState.tsx'
import { Select } from '../Select.tsx'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'Present', label: 'Present' },
  { value: 'Late', label: 'Late' },
  { value: 'Absent', label: 'Absent' },
  { value: 'Excused', label: 'Excused' },
]

function attendanceTone(status: string): BadgeTone {
  switch (status) {
    case 'Present':
      return 'success'
    case 'Late':
      return 'warn'
    case 'Absent':
      return 'danger'
    default:
      return 'info'
  }
}

export function StudentAttendanceTab({
  summary,
  records,
}: {
  summary: PortalChildOverview['attendance']
  records: PortalChildAttendance['records']
}) {
  const [statusFilter, setStatusFilter] = useState('')
  const filtered = statusFilter
    ? records.filter((row) => row.status.toLowerCase() === statusFilter.toLowerCase())
    : records

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="col-span-2 space-y-1 p-4 lg:col-span-1">
          <div className="text-[11px] font-semibold uppercase text-sub">Attendance Rate</div>
          <div className="num-tabular text-xl font-semibold text-main">
            {summary.attendance_pct != null ? `${summary.attendance_pct}%` : '—'}
          </div>
          <div className="text-[11px] text-sub">
            {summary.total} recorded day(s)
          </div>
        </Card>
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Present</div>
          <div className="num-tabular text-lg font-semibold text-main">{summary.present}</div>
        </Card>
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Late</div>
          <div className="num-tabular text-lg font-semibold text-main">{summary.late}</div>
        </Card>
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Absent</div>
          <div className="num-tabular text-lg font-semibold text-main">{summary.absent}</div>
        </Card>
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Excused</div>
          <div className="num-tabular text-lg font-semibold text-main">{summary.excused}</div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-main">Daily Attendance History</h2>
        <div className="w-44">
          <Select
            ariaLabel="Filter attendance status"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={setStatusFilter}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState>No attendance records match this filter.</EmptyState>
      ) : (
        <>
          <div className="space-y-2 md:hidden">
            {filtered.map((row) => (
              <Card key={row.id} className="space-y-1.5 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="num-tabular font-semibold text-main">{row.date}</span>
                  <Badge tone={attendanceTone(row.status)}>{row.status}</Badge>
                </div>
                <div className="text-[11px] text-sub">
                  {row.classroom_name}
                  {row.arrival_time ? ` · Arrived ${row.arrival_time}` : ''}
                </div>
                {row.remark ? <p className="text-body">{row.remark}</p> : null}
              </Card>
            ))}
          </div>

          <div className="crm-card hidden overflow-hidden md:block">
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
                  {filtered.map((row) => (
                    <tr key={row.id} className="crm-hover">
                      <td className="num-tabular px-4 py-3 font-medium text-main">{row.date}</td>
                      <td className="px-4 py-3 text-body">{row.classroom_name}</td>
                      <td className="px-4 py-3">
                        <Badge tone={attendanceTone(row.status)}>{row.status}</Badge>
                      </td>
                      <td className="num-tabular px-4 py-3 text-sub">
                        {row.arrival_time || '—'}
                      </td>
                      <td className="px-4 py-3 text-sub">{row.remark || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
