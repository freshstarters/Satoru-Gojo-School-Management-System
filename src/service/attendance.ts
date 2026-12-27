import { apiRequest } from './apiClient.ts'

export type AttendanceStatus = 'Present' | 'Late' | 'Absent' | 'Excused'

export type AttendanceRow = {
  student_id: string
  student_code: string
  full_name: string
  classroom_name: string
  guardian_name: string | null
  guardian_phone: string | null
  status: AttendanceStatus | null
  arrival_time: string | null
  remark: string
  attendance_pct: number | null
}

export type AttendanceCounters = {
  Present: number
  Late: number
  Absent: number
  Excused: number
}

export type AttendanceSummary = {
  date: string
  campus_id: string | null
  classroom_id: string | null
  session_id: string | null
  locked: boolean
  locked_at: string | null
  updated_at?: string | null
  campus_attendance_pct: number | null
  counters: AttendanceCounters
  pending_alert_students: number
  records: AttendanceRow[]
  students: AttendanceRow[]
}

export type AttendanceBulkRecord = {
  student_id: string
  status: AttendanceStatus
  arrival_time?: string | null
  remark?: string
}

export type AttendanceBulkBody = {
  classroom_id: string
  date: string
  records: AttendanceBulkRecord[]
}

export type AttendanceBulkResult = {
  id: string
  session_id: string
  classroom_id: string
  date: string
  locked: boolean
  locked_at: string | null
  counters: AttendanceCounters
  records: Array<{
    student_id: string
    student_code: string
    full_name: string
    status: AttendanceStatus
    arrival_time: string | null
    remark: string
  }>
  alerts_queued: number
  alerts_dispatch_deferred: boolean
}

export type AttendanceUnlockResult = {
  session_id: string
  locked: boolean
  locked_at: string | null
}

export type AttendanceDispatchResult = {
  dispatched_count: number
  alerts_dispatch_deferred: boolean
}

export function fetchAttendanceSummary(params: {
  date: string
  campus?: string
  classroom?: string
}) {
  const query = new URLSearchParams()
  query.set('date', params.date)
  if (params.campus) query.set('campus', params.campus)
  if (params.classroom) query.set('classroom', params.classroom)
  return apiRequest<AttendanceSummary>(`/attendance/summary/?${query.toString()}`)
}

export function submitAttendanceBulk(
  body: AttendanceBulkBody,
  idempotencyKey: string,
  ifUnmatchedSince?: string,
) {
  return apiRequest<AttendanceBulkResult>('/attendance/bulk/', {
    method: 'POST',
    body,
    idempotencyKey,
    ifUnmatchedSince,
  })
}

export function unlockAttendanceSession(sessionId: string, idempotencyKey = crypto.randomUUID()) {
  return apiRequest<AttendanceUnlockResult>(`/attendance/sessions/${sessionId}/unlock/`, {
    method: 'POST',
    body: {},
    idempotencyKey,
  })
}

export function dispatchAbsenceAlerts(
  body: { date?: string; campus_id?: string },
  idempotencyKey = crypto.randomUUID(),
) {
  return apiRequest<AttendanceDispatchResult>('/attendance/alerts/dispatch/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}
