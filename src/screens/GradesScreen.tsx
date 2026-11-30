import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth.ts'
import { Badge, type BadgeTone } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { EmptyState, ErrorState } from '../components/EmptyState.tsx'
import { Select } from '../components/Select.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { pushToast } from '../hooks/useToasts.ts'
import { isApiError } from '../service/apiClient.ts'
import { fetchClassrooms, type ClassroomRecord } from '../service/classes.ts'
import {
  SCORE_COLUMNS,
  fetchGradeSheet,
  lockMarkingPeriod,
  lockSemester,
  saveGradeSheet,
  unlockMarkingPeriod,
  unlockSemester,
  type GradeSheet,
  type GradeSheetRow,
  type ScoreCode,
  type StandingLabel,
} from '../service/grades.ts'
import { fetchAcademicYears, type MarkingPeriod } from '../service/settings.ts'

type DraftRow = {
  score: string
  remark: string
}

const PERIOD_ORDER: ScoreCode[] = [
  'P1',
  'P2',
  'P3',
  'SEM1_EXAM',
  'P4',
  'P5',
  'P6',
  'SEM2_EXAM',
]

function standingTone(standing: StandingLabel | null): BadgeTone {
  if (standing === 'Honor Roll') return 'teal'
  if (standing === 'Pass') return 'success'
  if (standing === 'Fail') return 'danger'
  return 'neutral'
}

function formatAvg(value: number | null) {
  if (value == null) return '—'
  return value.toFixed(2)
}

function draftsFromSheet(sheet: GradeSheet, periodCode: ScoreCode) {
  const next: Record<string, DraftRow> = {}
  for (const row of sheet.rows) {
    const score = row.scores[periodCode]
    next[row.student_id] = {
      score: score == null ? '' : String(score),
      remark: row.teacher_remark ?? '',
    }
  }
  return next
}

export function GradesScreen() {
  const { user } = useAuth()
  const role = user?.role ?? ''
  const [subtab, setSubtab] = useState('gradebook')
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([])
  const [years, setYears] = useState<Awaited<ReturnType<typeof fetchAcademicYears>>>([])
  const [classroomId, setClassroomId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [periodId, setPeriodId] = useState('')
  const [sheet, setSheet] = useState<GradeSheet | null>(null)
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({})
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())

  const classroom = classrooms.find((row) => row.id === classroomId) ?? null
  const periods: MarkingPeriod[] = useMemo(() => {
    if (!classroom) return []
    const year =
      years.find((row) => row.id === classroom.academic_year_id) ??
      years.find((row) => row.is_current) ??
      null
    return year?.marking_periods ?? []
  }, [classroom, years])

  const subjectOptions = useMemo(() => {
    if (!classroom) return [{ value: '', label: 'Select subject' }]
    return [
      { value: '', label: 'Select subject' },
      ...classroom.subjects.map((row) => ({
        value: row.subject.id,
        label: row.subject.name,
      })),
    ]
  }, [classroom])

  const periodOptions = useMemo(() => {
    const ordered = [...periods].sort(
      (a, b) => PERIOD_ORDER.indexOf(a.code as ScoreCode) - PERIOD_ORDER.indexOf(b.code as ScoreCode),
    )
    return [
      { value: '', label: 'Select period' },
      ...ordered.map((row) => {
        const column = SCORE_COLUMNS.find((item) => item.code === row.code)
        return {
          value: row.id,
          label: column?.label ?? row.label,
        }
      }),
    ]
  }, [periods])

  const selectedPeriod = periods.find((row) => row.id === periodId) ?? null
  const periodCode = (selectedPeriod?.code as ScoreCode | undefined) ?? 'P1'
  const selectedSemester: 1 | 2 =
    periodCode === 'P4' || periodCode === 'P5' || periodCode === 'P6' || periodCode === 'SEM2_EXAM' ? 2 : 1
  const semesterPeriods = periods.filter((row) =>
    selectedSemester === 1
      ? ['P1', 'P2', 'P3', 'SEM1_EXAM'].includes(row.code)
      : ['P4', 'P5', 'P6', 'SEM2_EXAM'].includes(row.code),
  )
  const semesterLocked = semesterPeriods.length > 0 && semesterPeriods.every((row) => row.is_locked)
  const locked = sheet?.marking_period.is_locked ?? selectedPeriod?.is_locked ?? false
  const canWrite = Boolean(sheet?.can_write) && !locked
  const canLock = Boolean(sheet?.can_lock)

  const classroomOptions = useMemo(() => {
    let rows = classrooms
    if (role === 'teacher') {
      const userId = user?.id
      rows = classrooms.filter(
        (row) =>
          row.homeroom_teacher?.id === userId ||
          row.subjects.some((assignment) => assignment.teacher?.id === userId),
      )
    }
    return [
      { value: '', label: 'Select classroom' },
      ...rows.map((row) => ({
        value: row.id,
        label: `${row.name} · ${row.campus_name}`,
      })),
    ]
  }, [classrooms, role, user?.id])

  function bumpKey() {
    setIdempotencyKey(crypto.randomUUID())
  }

  async function loadReference() {
    const [nextClassrooms, nextYears] = await Promise.all([fetchClassrooms(), fetchAcademicYears()])
    setClassrooms(nextClassrooms)
    setYears(nextYears)
    if (!classroomId) {
      const preferred =
        nextClassrooms.find((row) => row.subjects.length > 0) ?? nextClassrooms[0]
      if (preferred) setClassroomId(preferred.id)
    }
  }

  async function loadSheet(
    nextClassroom = classroomId,
    nextSubject = subjectId,
    nextPeriod = periodId,
  ) {
    if (!nextClassroom || !nextSubject || !nextPeriod) {
      setSheet(null)
      setDrafts({})
      return
    }
    const next = await fetchGradeSheet({
      classroom_id: nextClassroom,
      subject_id: nextSubject,
      marking_period_id: nextPeriod,
    })
    setSheet(next)
    setDrafts(draftsFromSheet(next, next.marking_period.code))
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
    if (!classroom) {
      setSubjectId('')
      return
    }
    const yearPeriods =
      periods.length > 0
        ? periods
        : []
    if (!subjectId || !classroom.subjects.some((row) => row.subject.id === subjectId)) {
      setSubjectId(classroom.subjects[0]?.subject.id ?? '')
    }
    if (!periodId && yearPeriods[0]) {
      const preferred =
        yearPeriods.find((row) => PERIOD_ORDER.includes(row.code as ScoreCode)) ?? yearPeriods[0]
      setPeriodId(preferred.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, classrooms, periods])

  useEffect(() => {
    if (!ready || failed || subtab !== 'gradebook') return
    if (!classroomId || !subjectId || !periodId) {
      setSheet(null)
      setDrafts({})
      return
    }
    let cancelled = false
    void loadSheet()
      .catch(() => {
        if (!cancelled) {
          setSheet(null)
          setFailed(true)
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, failed, subtab, classroomId, subjectId, periodId])

  function setDraft(studentId: string, patch: Partial<DraftRow>) {
    if (!canWrite) return
    setDrafts((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] ?? { score: '', remark: '' }), ...patch },
    }))
    bumpKey()
  }

  async function saveScores() {
    if (!canWrite || !classroomId || !subjectId || !periodId || !sheet) return
    const entries = sheet.rows
      .map((row) => {
        const draft = drafts[row.student_id]
        if (!draft || draft.score.trim() === '') return null
        return {
          student_id: row.student_id,
          score: draft.score.trim(),
          teacher_remark: draft.remark.trim(),
        }
      })
      .filter((row): row is NonNullable<typeof row> => row != null)
    if (!entries.length) {
      pushToast('Enter at least one score before saving.', 'warn')
      return
    }
    setBusy(true)
    try {
      const next = await saveGradeSheet(
        {
          classroom_id: classroomId,
          subject_id: subjectId,
          marking_period_id: periodId,
          entries,
        },
        idempotencyKey,
      )
      setSheet(next)
      setDrafts(draftsFromSheet(next, next.marking_period.code))
      bumpKey()
      pushToast('Gradebook saved.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not save grades.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  async function toggleLock() {
    if (!canLock || !periodId) return
    setBusy(true)
    try {
      const result = locked
        ? await unlockMarkingPeriod(periodId)
        : await lockMarkingPeriod(periodId)
      setYears((current) =>
        current.map((year) => ({
          ...year,
          marking_periods: year.marking_periods.map((row) =>
            row.id === result.id ? { ...row, is_locked: result.is_locked } : row,
          ),
        })),
      )
      if (sheet) {
        setSheet({
          ...sheet,
          marking_period: {
            ...sheet.marking_period,
            is_locked: result.is_locked,
          },
        })
      }
      pushToast(result.is_locked ? 'Marking period locked.' : 'Marking period unlocked.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not update the period lock.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  async function toggleSemesterLock() {
    if (!canLock || !periodId) return
    setBusy(true)
    try {
      const result = semesterLocked
        ? await unlockSemester(selectedSemester)
        : await lockSemester(selectedSemester)
      const byId = new Map(result.periods.map((row) => [row.id, row.is_locked]))
      setYears((current) =>
        current.map((year) => ({
          ...year,
          marking_periods: year.marking_periods.map((row) =>
            byId.has(row.id) ? { ...row, is_locked: Boolean(byId.get(row.id)) } : row,
          ),
        })),
      )
      if (sheet && byId.has(sheet.marking_period.id)) {
        setSheet({
          ...sheet,
          marking_period: {
            ...sheet.marking_period,
            is_locked: Boolean(byId.get(sheet.marking_period.id)),
          },
        })
      }
      pushToast(
        result.is_locked ? `Semester ${selectedSemester} locked.` : `Semester ${selectedSemester} unlocked.`,
        'success',
      )
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not update the semester lock.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  function renderStanding(standing: StandingLabel | null) {
    if (!standing) return <span className="text-sub">—</span>
    return (
      <Badge tone={standingTone(standing)}>
        <span className="text-[10px] py-0">{standing}</span>
      </Badge>
    )
  }

  function renderScoreCell(row: GradeSheetRow, code: ScoreCode) {
    const saved = row.scores[code]
    if (code === periodCode && canWrite) {
      const draft = drafts[row.student_id] ?? { score: '', remark: '' }
      return (
        <input
          type="number"
          min={0}
          max={100}
          step="0.01"
          className="crm-input w-16 px-1.5 py-1 text-center text-xs num-tabular"
          value={draft.score}
          aria-label={`${row.full_name} ${code}`}
          onChange={(event) => setDraft(row.student_id, { score: event.target.value })}
        />
      )
    }
    return (
      <span className={`num-tabular ${code === periodCode ? 'font-medium' : ''}`}>
        {saved == null ? '—' : saved}
      </span>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b pb-4 crm-border lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-main">Grades, Report Cards &amp; WAEC</h1>
          <p className="mt-0.5 text-xs text-sub">
            Liberian 6-Period / 2-Semester grading (70% pass mark) plus Grade 9 &amp; Grade 12 WAEC readiness.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Subtabs
            tabs={[
              { id: 'gradebook', label: '6-Period Gradebook' },
              { id: 'waec', label: 'WAEC / WASSCE Tracker' },
            ]}
            value={subtab}
            onChange={setSubtab}
          />
        </div>
      </div>

      {failed ? <ErrorState onRetry={boot}>The gradebook could not be loaded.</ErrorState> : null}

      {!failed && subtab === 'waec' ? (
        <p className="text-xs text-sub">The WAEC / WASSCE tracker is not available yet.</p>
      ) : null}

      {!failed && subtab === 'gradebook' ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-56">
              <Select
                ariaLabel="Classroom"
                value={classroomId}
                onChange={(value) => {
                  setClassroomId(value)
                  setSubjectId('')
                }}
                options={classroomOptions}
              />
            </div>
            <div className="w-48">
              <Select
                ariaLabel="Subject"
                value={subjectId}
                onChange={setSubjectId}
                options={subjectOptions}
              />
            </div>
            <div className="w-40">
              <Select
                ariaLabel="Marking period"
                value={periodId}
                onChange={setPeriodId}
                options={periodOptions}
              />
            </div>
            {canWrite ? (
              <Button className="px-3 py-1.5 text-xs" disabled={busy} onClick={() => void saveScores()}>
                Save scores
              </Button>
            ) : null}
          </div>

          {locked ? (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
              <p className="text-xs text-sub">
                {sheet?.marking_period.label ?? 'This period'} is locked. Scores cannot be edited until it is unlocked.
              </p>
              <div className="flex items-center gap-2">
                <Badge tone="warn">Locked</Badge>
                {canLock ? (
                  <>
                    <Button
                      variant="secondary"
                      className="px-3 py-1.5 text-xs"
                      disabled={busy}
                      onClick={() => void toggleLock()}
                    >
                      Unlock
                    </Button>
                    <Button
                      variant="secondary"
                      className="px-3 py-1.5 text-xs"
                      disabled={busy}
                      onClick={() => void toggleSemesterLock()}
                    >
                      {semesterLocked ? `Unlock Sem ${selectedSemester}` : `Lock Sem ${selectedSemester}`}
                    </Button>
                  </>
                ) : null}
              </div>
            </Card>
          ) : canLock && periodId ? (
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                disabled={busy}
                onClick={() => void toggleLock()}
              >
                Lock period
              </Button>
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                disabled={busy}
                onClick={() => void toggleSemesterLock()}
              >
                {semesterLocked ? `Unlock Sem ${selectedSemester}` : `Lock Sem ${selectedSemester}`}
              </Button>
            </div>
          ) : null}

          {!ready ? <p className="text-xs text-sub">Loading gradebook…</p> : null}

          {ready && (!classroomId || !subjectId || !periodId) ? (
            <p className="text-xs text-sub">Select a classroom, subject, and marking period.</p>
          ) : null}

          {ready && classroomId && subjectId && periodId && sheet && sheet.rows.length === 0 ? (
            <EmptyState>No students in this classroom.</EmptyState>
          ) : null}

          {ready && sheet && sheet.rows.length > 0 ? (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                      <th className="px-4 py-3">Student</th>
                      {SCORE_COLUMNS.map((column) => (
                        <th key={column.code} className="px-3 py-3 text-center">
                          {column.label}
                        </th>
                      ))}
                      <th className="px-3 py-3 text-center">Sub Sem 1</th>
                      <th className="px-3 py-3 text-center">Sub Sem 2</th>
                      <th className="px-3 py-3 text-center">Sub Yearly</th>
                      <th className="px-3 py-3 text-center">Sub Rank</th>
                      <th className="px-3 py-3 text-center">Sub Standing</th>
                      <th className="px-3 py-3 text-center">Overall</th>
                      <th className="px-3 py-3 text-center">Class Rank</th>
                      <th className="px-3 py-3 text-center">Standing</th>
                      <th className="px-4 py-3">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y crm-border text-xs">
                    {sheet.rows.map((row) => {
                      const draft = drafts[row.student_id] ?? { score: '', remark: '' }
                      return (
                        <tr key={row.student_id} className="crm-hover">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-main">{row.full_name}</div>
                            <div className="text-[11px] text-sub">{row.student_code}</div>
                          </td>
                          {SCORE_COLUMNS.map((column) => (
                            <td key={column.code} className="px-3 py-3 text-center">
                              {renderScoreCell(row, column.code)}
                            </td>
                          ))}
                          <td className="px-3 py-3 text-center num-tabular">
                            {formatAvg(row.subject_sem1_avg)}
                          </td>
                          <td className="px-3 py-3 text-center num-tabular">
                            {formatAvg(row.subject_sem2_avg)}
                          </td>
                          <td className="px-3 py-3 text-center num-tabular">
                            {formatAvg(row.subject_yearly_avg)}
                          </td>
                          <td className="px-3 py-3 text-center num-tabular">
                            {row.subject_rank ?? '—'}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderStanding(row.subject_standing)}
                          </td>
                          <td className="px-3 py-3 text-center num-tabular">
                            {formatAvg(row.overall_yearly_avg)}
                          </td>
                          <td className="px-3 py-3 text-center num-tabular">
                            {row.class_rank ?? '—'}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {renderStanding(row.class_standing)}
                          </td>
                          <td className="px-4 py-3">
                            {canWrite ? (
                              <input
                                type="text"
                                className="crm-input w-36 px-2 py-1 text-xs"
                                value={draft.remark}
                                aria-label={`${row.full_name} remark`}
                                onChange={(event) =>
                                  setDraft(row.student_id, { remark: event.target.value })
                                }
                              />
                            ) : (
                              <span className="text-sub">{row.teacher_remark || '—'}</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
