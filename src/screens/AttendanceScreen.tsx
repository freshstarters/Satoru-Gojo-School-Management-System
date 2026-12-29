import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Badge } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { ClearFiltersButton } from '../components/ClearFiltersButton.tsx'
import { DatePicker } from '../components/DatePicker.tsx'
import { ErrorState } from '../components/EmptyState.tsx'
import { Select } from '../components/Select.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { pushToast } from '../hooks/useToasts.ts'
import { useOfflineRefresh } from '../hooks/useOfflineRefresh.ts'
import { isApiError } from '../service/apiClient.ts'
import {
  dispatchAbsenceAlerts,
  fetchAttendanceSummary,
  submitAttendanceBulk,
  unlockAttendanceSession,
  type AttendanceRow,
  type AttendanceStatus,
} from '../service/attendance.ts'
import { fetchClassrooms, type ClassroomRecord } from '../service/classes.ts'
import { fetchCampuses, type CampusRecord } from '../service/settings.ts'
import { LoadingState } from '../components/LoadingState.tsx'

type DraftMark = {
  status: AttendanceStatus | null
  arrival_time: string
  remark: string
}

const STATUSES: AttendanceStatus[] = ['Present', 'Late', 'Absent', 'Excused']

function todayIso() {
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Monrovia',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  return `${year}-${month}-${day}`
}

function statusTone(status: AttendanceStatus | null) {
  switch (status) {
    case 'Present':
      return 'success' as const
    case 'Late':
      return 'warn' as const
    case 'Absent':
      return 'danger' as const
    case 'Excused':
      return 'info' as const
    default:
      return 'neutral' as const
  }
}

function emptyDraft(): DraftMark {
  return { status: null, arrival_time: '', remark: '' }
}

function draftsFromRows(rows: AttendanceRow[]) {
  const next: Record<string, DraftMark> = {}
  for (const row of rows) {
    next[row.student_id] = {
      status: row.status,
      arrival_time: row.arrival_time ?? '',
      remark: row.remark ?? '',
    }
  }
  return next
}

export function AttendanceScreen() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const role = user?.role ?? ''
  const canWrite =
    role === 'principal' || role === 'vice_principal_student_affairs' || role === 'teacher'
  const canOffice = role === 'principal' || role === 'vice_principal_student_affairs'
  const readOnlyRole = role === 'parent' || role === 'student'

  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([])
  const [campusId, setCampusId] = useState(() => searchParams.get('campus') || '')
  const [classroomId, setClassroomId] = useState(() => searchParams.get('classroom') || '')
  const [date, setDate] = useState(() => searchParams.get('date') || todayIso())
  const [rows, setRows] = useState<AttendanceRow[]>([])
  const [drafts, setDrafts] = useState<Record<string, DraftMark>>({})
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [sessionUpdatedAt, setSessionUpdatedAt] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)
  const [pendingAlerts, setPendingAlerts] = useState(0)
  const [campusPct, setCampusPct] = useState<number | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())

  const writableClassrooms = useMemo(() => {
    if (
      role === 'principal' ||
      role === 'registrar' ||
      role === 'vice_principal_instruction' ||
      role === 'vice_principal_student_affairs'
    ) {
      return classrooms
    }
    if (role !== 'teacher') return classrooms
    const userId = user?.id
    if (!userId) return []
    return classrooms.filter(
      (row) =>
        row.homeroom_teacher?.id === userId ||
        row.subjects.some((assignment) => assignment.teacher?.id === userId),
    )
  }, [classrooms, role, user?.id])

  const classroomOptions = useMemo(() => {
    const filtered = campusId
      ? writableClassrooms.filter((row) => row.campus_id === campusId)
      : writableClassrooms
    return [
      { value: '', label: 'Select classroom' },
      ...filtered.map((row) => ({ value: row.id, label: `${row.name} · ${row.campus_name}` })),
    ]
  }, [writableClassrooms, campusId])

  const counters = useMemo(() => {
    const counts = { Present: 0, Late: 0, Absent: 0, Excused: 0 }
    for (const row of rows) {
      const status = drafts[row.student_id]?.status
      if (status && status in counts) counts[status] += 1
    }
    return counts
  }, [rows, drafts])

  const isDirty = useMemo(() => {
    return rows.some((row) => {
      const draft = drafts[row.student_id]
      if (!draft) return false
      return (
        draft.status !== row.status ||
        draft.arrival_time !== (row.arrival_time ?? '') ||
        draft.remark !== (row.remark ?? '')
      )
    })
  }, [rows, drafts])

  const { hasStaleUpdate, dismissStaleUpdate } = useOfflineRefresh(
    ['attendance'],
    () => {
      if (classroomId && date) void loadSummary()
    },
    { isDirty },
  )

  const complete = rows.length > 0 && rows.every((row) => drafts[row.student_id]?.status)
  const editable = canWrite && !locked && !readOnlyRole

  function bumpKey() {
    setIdempotencyKey(crypto.randomUUID())
  }

  function setMark(studentId: string, patch: Partial<DraftMark>) {
    if (!editable) return
    setDrafts((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] ?? emptyDraft()), ...patch },
    }))
    bumpKey()
  }

  function markAllPresent() {
    if (!editable) return
    setDrafts((prev) => {
      const next = { ...prev }
      for (const row of rows) {
        next[row.student_id] = {
          status: 'Present',
          arrival_time: '',
          remark: next[row.student_id]?.remark ?? '',
        }
      }
      return next
    })
    bumpKey()
  }

  async function loadReference() {
    const [nextCampuses, nextClassrooms] = await Promise.all([fetchCampuses(), fetchClassrooms()])
    setCampuses(nextCampuses)
    setClassrooms(nextClassrooms)
    if (!campusId && nextCampuses[0]) setCampusId(nextCampuses[0].id)
  }

  async function loadSummary(nextCampus = campusId, nextClassroom = classroomId, nextDate = date) {
    if (!nextClassroom || !nextDate) {
      setRows([])
      setDrafts({})
      setSessionId(null)
      setSessionUpdatedAt(null)
      setLocked(false)
      setPendingAlerts(0)
      setCampusPct(null)
      return
    }
    const summary = await fetchAttendanceSummary({
      date: nextDate,
      campus: nextCampus || undefined,
      classroom: nextClassroom,
    })
    setRows(summary.records)
    setDrafts(draftsFromRows(summary.records))
    setSessionId(summary.session_id)
    setSessionUpdatedAt(summary.updated_at ?? null)
    setLocked(summary.locked)
    setPendingAlerts(summary.pending_alert_students)
    setCampusPct(summary.campus_attendance_pct)
    bumpKey()
  }

  function boot() {
    setFailed(false)
    setReady(false)
    void loadReference()
      .then(() => setReady(true))
      .catch(() => {
        setFailed(true)
        setReady(true)
      })
  }

  useEffect(() => {
    boot()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const next = new URLSearchParams()
    if (campusId) next.set('campus', campusId)
    if (classroomId) next.set('classroom', classroomId)
    if (date) next.set('date', date)
    setSearchParams(next, { replace: true })
  }, [campusId, classroomId, date, setSearchParams])

  useEffect(() => {
    if (!ready || failed || !classroomId) return
    let cancelled = false
    void loadSummary()
      .catch(() => {
        if (!cancelled) {
          setRows([])
          setFailed(true)
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, failed, campusId, classroomId, date])

  async function saveRoll() {
    if (!editable || !complete || !classroomId) return
    setBusy(true)
    try {
      const result = await submitAttendanceBulk(
        {
          classroom_id: classroomId,
          date,
          records: rows.map((row) => {
            const draft = drafts[row.student_id]
            return {
              student_id: row.student_id,
              status: draft.status as AttendanceStatus,
              arrival_time:
                draft.status === 'Late' && draft.arrival_time.trim()
                  ? draft.arrival_time.trim()
                  : null,
              remark: draft.remark.trim(),
            }
          }),
        },
        idempotencyKey,
        sessionUpdatedAt ?? undefined,
      )
      dismissStaleUpdate()
      pushToast(
        result.alerts_dispatch_deferred
          ? 'Roll call saved. Absence alerts are queued for later dispatch.'
          : 'Roll call saved.',
        'success',
      )
      await loadSummary()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not save attendance.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  async function unlock() {
    if (!canOffice || !sessionId) return
    setBusy(true)
    try {
      await unlockAttendanceSession(sessionId)
      pushToast('Attendance register unlocked.', 'success')
      await loadSummary()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not unlock attendance.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  async function sendAlerts() {
    if (!canOffice || pendingAlerts <= 0) return
    setBusy(true)
    try {
      const result = await dispatchAbsenceAlerts({
        date,
        campus_id: campusId || undefined,
      })
      pushToast(
        result.alerts_dispatch_deferred
          ? `Processed ${result.dispatched_count} alert(s) without a live broker.`
          : `Dispatched ${result.dispatched_count} absence alert(s).`,
        'success',
      )
      await loadSummary()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not dispatch alerts.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b pb-4 crm-border lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-main">Daily Attendance Roll-Call</h1>
          <p className="mt-0.5 text-xs text-sub">Record morning homeroom attendance by campus, class, and date.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40">
            <Select
              ariaLabel="Campus"
              value={campusId}
              onChange={(value) => {
                setCampusId(value)
                setClassroomId('')
              }}
              options={[
                { value: '', label: 'All campuses' },
                ...campuses.map((row) => ({ value: row.id, label: row.name })),
              ]}
            />
          </div>
          <div className="w-52">
            <Select
              ariaLabel="Classroom"
              value={classroomId}
              onChange={setClassroomId}
              options={classroomOptions}
            />
          </div>
          <div className="w-44">
            <DatePicker value={date} onChange={setDate} ariaLabel="Attendance date" />
          </div>
          <ClearFiltersButton
            visible={Boolean(classroomId)}
            onClick={() => {
              setCampusId(campuses[0]?.id ?? '')
              setClassroomId('')
            }}
          />
          <GojoAiButton pane="attendance" variant="secondary" tooltip="Ask Gojo about attendance" />
          {editable ? (
            <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={markAllPresent}>
              Mark All Present
            </Button>
          ) : null}
          {editable ? (
            <Button className="px-3 py-1.5 text-xs" disabled={!complete || busy} onClick={() => void saveRoll()}>
              Save Roll Call
            </Button>
          ) : null}
          {canOffice && locked && sessionId ? (
            <Button variant="secondary" className="px-3 py-1.5 text-xs" disabled={busy} onClick={() => void unlock()}>
              Unlock
            </Button>
          ) : null}
          {canOffice && pendingAlerts > 0 ? (
            <Button variant="secondary" className="px-3 py-1.5 text-xs" disabled={busy} onClick={() => void sendAlerts()}>
              Send absence alerts ({pendingAlerts})
            </Button>
          ) : null}
        </div>
      </div>

      {failed ? <ErrorState onRetry={boot}>Attendance could not be loaded.</ErrorState> : null}
      {!failed && !ready ? <LoadingState variant="table" rows={6} label="Loading attendance..." /> : null}

      {!failed && ready ? (
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs text-sub">
            {locked ? <Badge tone="warn">Locked</Badge> : classroomId ? <Badge tone="neutral">Open</Badge> : null}
            {campusPct != null ? (
              <span className="num-tabular">Campus rate {campusPct.toFixed(1)}%</span>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {STATUSES.map((status) => (
              <Card key={status} className="p-4">
                <div className="text-[11px] uppercase text-sub">{status}</div>
                <div className="num-tabular mt-1 text-lg font-semibold text-main">{counters[status]}</div>
              </Card>
            ))}
          </div>

          {hasStaleUpdate ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-main">
              <span>Newer attendance data is available from the server. Your unsaved edits were preserved.</span>
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-[11px]"
                onClick={() => {
                  dismissStaleUpdate()
                  void loadSummary()
                }}
              >
                Reload
              </Button>
            </div>
          ) : null}

          <Card className="overflow-hidden">
            {!classroomId ? (
              <div className="p-4">
                <p className="text-xs text-sub">Select a classroom to load the register.</p>
              </div>
            ) : rows.length === 0 ? (
              <div className="p-4">
                <p className="text-xs text-sub">No students on this register.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b text-[11px] font-semibold uppercase text-sub crm-border">
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Homeroom</th>
                      <th className="px-4 py-3">Guardian Contact</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Mark Roll-Call</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-xs crm-border">
                    {rows.map((row) => {
                      const draft = drafts[row.student_id] ?? emptyDraft()
                      return (
                        <tr key={row.student_id}>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              className="text-left font-medium text-main hover:underline"
                              onClick={() => navigate(`/students/${row.student_id}`)}
                            >
                              {row.full_name}
                            </button>
                            <div className="text-sub">{row.student_code}</div>
                          </td>
                          <td className="px-4 py-3">{row.classroom_name}</td>
                          <td className="px-4 py-3">
                            <div>{row.guardian_name || '—'}</div>
                            <div className="text-sub">{row.guardian_phone || '—'}</div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={statusTone(draft.status)}>{draft.status ?? 'Unmarked'}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col items-stretch gap-2 sm:items-end">
                              <div className="flex flex-wrap justify-end gap-1">
                                {STATUSES.map((status) => (
                                  <button
                                    key={status}
                                    type="button"
                                    disabled={!editable || busy}
                                    onClick={() =>
                                      setMark(row.student_id, {
                                        status,
                                        arrival_time: status === 'Late' ? draft.arrival_time : '',
                                      })
                                    }
                                    className={`px-2 py-1 text-[11px] ${
                                      draft.status === status ? 'btn-primary' : 'btn-secondary'
                                    }`}
                                  >
                                    {status}
                                  </button>
                                ))}
                              </div>
                              {editable && draft.status === 'Late' ? (
                                <input
                                  value={draft.arrival_time}
                                  onChange={(event) =>
                                    setMark(row.student_id, { arrival_time: event.target.value })
                                  }
                                  placeholder="HH:MM"
                                  className="crm-input w-28 px-2 py-1 text-xs"
                                  aria-label={`Arrival time for ${row.full_name}`}
                                />
                              ) : null}
                              {editable ? (
                                <input
                                  value={draft.remark}
                                  onChange={(event) => setMark(row.student_id, { remark: event.target.value })}
                                  placeholder="Remark"
                                  className="crm-input w-full max-w-xs px-2 py-1 text-xs sm:ml-auto"
                                  aria-label={`Remark for ${row.full_name}`}
                                />
                              ) : draft.remark ? (
                                <div className="text-right text-sub">{draft.remark}</div>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  )
}
