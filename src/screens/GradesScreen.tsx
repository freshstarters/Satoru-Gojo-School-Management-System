import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Badge, type BadgeTone } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { EmptyState, ErrorState } from '../components/EmptyState.tsx'
import { PromotionHistoryPanel } from '../components/grades/PromotionHistoryPanel.tsx'
import { PromotionWizardModal } from '../components/grades/PromotionWizardModal.tsx'
import { WaecTrackerPanel } from '../components/waec/WaecTrackerPanel.tsx'
import { Select } from '../components/Select.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { pushToast } from '../hooks/useToasts.ts'
import { useOfflineRefresh } from '../hooks/useOfflineRefresh.ts'
import { useNetworkStatus } from '../hooks/useNetworkStatus.ts'
import { useUnsavedGuard } from '../hooks/unsavedGuardContext.ts'
import { isApiError } from '../service/apiClient.ts'
import { fetchClassrooms, type ClassroomRecord } from '../service/classes.ts'
import { LoadingState } from '../components/LoadingState.tsx'
import {
  SCORE_COLUMNS,
  downloadClassGradeSheetCsv,
  downloadClassGradeSheetPdf,
  downloadStudentReportCard,
  downloadStudentTranscript,
  fetchGradeMatrix,
  fetchGradeSheet,
  fetchReportExportJob,
  fetchReportExportJobs,
  lockMarkingPeriod,
  lockSemester,
  saveGradeSheet,
  startBulkReportCards,
  unlockMarkingPeriod,
  unlockSemester,
  type GradeMatrix,
  type GradeSheet,
  type GradeSheetRow,
  type ReportExportJob,
  type ReportScope,
  type ScoreCode,
  type StandingLabel,
} from '../service/grades.ts'
import { fetchAcademicYears, type MarkingPeriod } from '../service/settings.ts'
import type { WaecReadinessFilter } from '../service/waec.ts'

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

const MATRIX_AND_BULK_OFFICE_ROLES = new Set([
  'principal',
  'registrar',
  'vice_principal_instruction',
  'vice_principal_student_affairs',
])

const PROMOTION_ROLES = new Set(['principal', 'registrar', 'vice_principal_instruction'])

const REPORT_SCOPE_OPTIONS: { value: ReportScope; label: string }[] = [
  { value: 'annual', label: 'Report: Annual' },
  { value: 'semester_1', label: 'Report: Semester 1' },
  { value: 'semester_2', label: 'Report: Semester 2' },
  { value: 'period', label: 'Report: Period' },
]

const SCOPE_LABELS: Record<ReportScope, string> = {
  annual: 'Annual',
  semester_1: 'Semester 1',
  semester_2: 'Semester 2',
  period: 'Period',
}

function parseReportScope(raw: string | null): ReportScope {
  if (raw === 'semester_1' || raw === 'semester_2' || raw === 'period') return raw
  return 'annual'
}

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
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { setDirty, confirmNavigation } = useUnsavedGuard()
  const { lastSyncedAt } = useNetworkStatus()

  const role = user?.role ?? ''
  const isBusinessManager = role === 'business_manager'
  const [subtab, setSubtab] = useState(() =>
    role === 'business_manager' ? 'waec' : searchParams.get('subtab') || 'gradebook',
  )
  const effectiveSubtab = isBusinessManager ? 'waec' : subtab
  const initialWaecReadiness = (searchParams.get('readiness') || '') as WaecReadinessFilter
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([])
  const [years, setYears] = useState<Awaited<ReturnType<typeof fetchAcademicYears>>>([])
  const [classroomId, setClassroomId] = useState(() => searchParams.get('classroom') || '')
  const [subjectId, setSubjectId] = useState(() => searchParams.get('subject') || '')
  const [periodId, setPeriodId] = useState(() => searchParams.get('period') || '')
  const [reportScope, setReportScope] = useState<ReportScope>(() => parseReportScope(searchParams.get('report_scope')))
  const [sheet, setSheet] = useState<GradeSheet | null>(null)
  const [matrix, setMatrix] = useState<GradeMatrix | null>(null)
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({})
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [bulkJob, setBulkJob] = useState<ReportExportJob | null>(null)
  const [recentJobs, setRecentJobs] = useState<ReportExportJob[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [promotionOpen, setPromotionOpen] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())

  const classroom = classrooms.find((row) => row.id === classroomId) ?? null
  const isSeniorHigh = Boolean(
    classroom?.grade_level?.name && ['Grade 10', 'Grade 11', 'Grade 12'].includes(classroom.grade_level.name),
  )
  const isHomeroomTeacher = Boolean(
    role === 'teacher' && classroom && classroom.homeroom_teacher?.id === user?.id,
  )
  const canViewMatrix =
    MATRIX_AND_BULK_OFFICE_ROLES.has(role) ||
    role === 'parent' ||
    role === 'student' ||
    isHomeroomTeacher
  const canBulkExport = MATRIX_AND_BULK_OFFICE_ROLES.has(role) || isHomeroomTeacher

  const classroomYear = useMemo(() => {
    if (!classroom) return null
    return (
      years.find((row) => row.id === classroom.academic_year_id) ??
      years.find((row) => row.is_current) ??
      null
    )
  }, [classroom, years])

  const periods: MarkingPeriod[] = useMemo(() => {
    return classroomYear?.marking_periods ?? []
  }, [classroomYear])

  const subjectOptions = useMemo(() => {
    if (!classroom) return [{ value: '', label: 'Select subject' }]
    return [
      { value: '', label: 'Select subject' },
      ...(canViewMatrix ? [{ value: 'ALL', label: 'All Subjects (Weighted Avg)' }] : []),
      ...classroom.subjects.map((row) => ({
        value: row.subject.id,
        label: row.subject.name,
      })),
    ]
  }, [classroom, canViewMatrix])

  const periodOptions = useMemo(() => {
    const ordered = [...periods].sort(
      (a, b) => PERIOD_ORDER.indexOf(a.code as ScoreCode) - PERIOD_ORDER.indexOf(b.code as ScoreCode),
    )
    const activeId = classroomYear?.active_marking_period_id ?? null
    return [
      { value: '', label: 'Select period' },
      ...ordered.map((row) => {
        const column = SCORE_COLUMNS.find((item) => item.code === row.code)
        const base = column?.label ?? row.label
        const isActive = Boolean(row.is_active || (activeId && row.id === activeId))
        const tags = [isActive ? 'Active' : '', row.is_locked ? 'Locked' : ''].filter(Boolean)
        return {
          value: row.id,
          label: tags.length ? `${base} (${tags.join(' · ')})` : base,
        }
      }),
    ]
  }, [periods, classroomYear])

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
  const canWrite = subjectId !== 'ALL' && Boolean(sheet?.can_write) && !locked
  const canLock = Boolean(sheet?.can_lock)

  const isDirty = useMemo(() => {
    if (!sheet || !canWrite || subjectId === 'ALL') return false
    const activeCode = sheet.marking_period.code
    return sheet.rows.some((row) => {
      const draft = drafts[row.student_id]
      if (!draft) return false
      const savedScore = row.scores[activeCode] == null ? '' : String(row.scores[activeCode])
      const savedRemark = row.teacher_remark ?? ''
      return draft.score.trim() !== savedScore || draft.remark.trim() !== savedRemark
    })
  }, [sheet, canWrite, subjectId, drafts])

  const { hasStaleUpdate, dismissStaleUpdate } = useOfflineRefresh(
    ['grades'],
    () => {
      if (subjectId === 'ALL') void loadMatrix()
      else if (classroomId && subjectId && periodId) void loadSheet()
    },
    { isDirty },
  )

  useEffect(() => {
    setDirty(isDirty)
  }, [isDirty, setDirty])

  useEffect(() => {
    return () => setDirty(false)
  }, [setDirty])

  useEffect(() => {
    if (!isDirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isDirty])

  useEffect(() => {
    const next = new URLSearchParams()
    if (effectiveSubtab && effectiveSubtab !== 'gradebook') next.set('subtab', effectiveSubtab)
    if (effectiveSubtab === 'waec') {
      for (const key of ['campus', 'exam_level', 'readiness', 'q', 'page']) {
        const val = searchParams.get(key)
        if (val) next.set(key, val)
      }
    } else {
      if (classroomId) next.set('classroom', classroomId)
      if (subjectId) next.set('subject', subjectId)
      if (periodId) next.set('period', periodId)
      if (reportScope && reportScope !== 'annual') next.set('report_scope', reportScope)
    }
    setSearchParams(next, { replace: true })
  }, [effectiveSubtab, classroomId, subjectId, periodId, reportScope, searchParams, setSearchParams])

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
    if (isBusinessManager) {
      const nextYears = await fetchAcademicYears()
      setYears(nextYears)
      return
    }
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
    if (!nextClassroom || !nextSubject || nextSubject === 'ALL' || !nextPeriod) {
      setSheet(null)
      setDrafts({})
      return
    }
    const next = await fetchGradeSheet({
      classroom_id: nextClassroom,
      subject_id: nextSubject,
      marking_period_id: nextPeriod,
    })
    setMatrix(null)
    setSheet(next)
    setDrafts(draftsFromSheet(next, next.marking_period.code))
    bumpKey()
  }

  async function loadMatrix(nextClassroom = classroomId) {
    if (!nextClassroom) {
      setMatrix(null)
      return
    }
    const next = await fetchGradeMatrix(nextClassroom)
    setSheet(null)
    setDrafts({})
    setMatrix(next)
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
    if (classrooms.length === 0) return
    if (!classroom) {
      setSubjectId('')
      return
    }
    const yearPeriods = periods.length > 0 ? periods : []
    const validSubject =
      subjectId === 'ALL'
        ? canViewMatrix
        : Boolean(subjectId && classroom.subjects.some((row) => row.subject.id === subjectId))
    if (!validSubject) {
      setSubjectId(classroom.subjects[0]?.subject.id ?? (canViewMatrix ? 'ALL' : ''))
    }
    const validPeriod = Boolean(periodId && yearPeriods.some((row) => row.id === periodId))
    if (!validPeriod && yearPeriods.length > 0) {
      const ordered = [...yearPeriods].sort(
        (a, b) => PERIOD_ORDER.indexOf(a.code as ScoreCode) - PERIOD_ORDER.indexOf(b.code as ScoreCode),
      )
      const activeId = classroomYear?.active_marking_period_id ?? null
      const preferred =
        ordered.find((row) => row.is_active || (activeId && row.id === activeId)) ??
        ordered.find((row) => !row.is_locked) ??
        ordered[0]
      if (preferred) setPeriodId(preferred.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, classrooms, periods, canViewMatrix])

  useEffect(() => {
    if (!ready || failed || effectiveSubtab !== 'gradebook') return
    if (!classroomId || !subjectId) {
      setSheet(null)
      setMatrix(null)
      setDrafts({})
      return
    }
    let cancelled = false
    if (subjectId === 'ALL') {
      void loadMatrix().catch(() => {
        if (!cancelled) {
          setMatrix(null)
          setFailed(true)
        }
      })
    } else if (periodId) {
      void loadSheet().catch(() => {
        if (!cancelled) {
          setSheet(null)
          setFailed(true)
        }
      })
    }
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, failed, subtab, classroomId, subjectId, periodId])

  useEffect(() => {
    if (!ready || !classroomId || !canBulkExport || effectiveSubtab !== 'gradebook') {
      setRecentJobs([])
      return
    }
    let cancelled = false
    void fetchReportExportJobs(classroomId, 5)
      .then((jobs) => {
        if (cancelled) return
        setRecentJobs(jobs)
        if (jobs.length > 0) {
          setBulkJob((prev) => {
            if (prev && prev.classroom_id === classroomId) {
              return jobs.find((row) => row.id === prev.id) ?? jobs[0]
            }
            return jobs[0]
          })
        } else {
          setBulkJob(null)
        }
      })
      .catch(() => {
        if (!cancelled) setRecentJobs([])
      })
    return () => {
      cancelled = true
    }
  }, [ready, classroomId, canBulkExport, effectiveSubtab])

  useEffect(() => {
    if (!bulkJob || (bulkJob.status !== 'pending' && bulkJob.status !== 'running')) return
    const timer = window.setInterval(() => {
      void fetchReportExportJob(bulkJob.id)
        .then((next) => {
          setBulkJob(next)
          setRecentJobs((prev) => [next, ...prev.filter((row) => row.id !== next.id)].slice(0, 5))
          if (next.status === 'completed') {
            pushToast('Bulk report cards ZIP is ready.', 'success')
          } else if (next.status === 'failed') {
            pushToast(next.error_message || 'Bulk export failed.', 'danger')
          }
        })
        .catch(() => {
          // Keep polling quietly on transient network hiccups.
        })
    }, 1500)
    return () => window.clearInterval(timer)
  }, [bulkJob])

  function setDraft(studentId: string, patch: Partial<DraftRow>) {
    if (!canWrite) return
    setDrafts((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] ?? { score: '', remark: '' }), ...patch },
    }))
    bumpKey()
  }

  async function saveScores() {
    if (!canWrite || !classroomId || !subjectId || subjectId === 'ALL' || !periodId || !sheet) return
    const activeCode = sheet.marking_period.code
    const entries = sheet.rows
      .map((row) => {
        const draft = drafts[row.student_id]
        if (!draft) return null
        const trimmed = draft.score.trim()
        const hadSaved = row.scores[activeCode] != null
        if (trimmed === '' && !hadSaved) return null
        if (trimmed === '' && hadSaved) {
          return {
            student_id: row.student_id,
            score: null,
            teacher_remark: '',
          }
        }
        return {
          student_id: row.student_id,
          score: trimmed,
          teacher_remark: draft.remark.trim(),
        }
      })
      .filter((row): row is NonNullable<typeof row> => row != null)

    if (!entries.length) {
      pushToast('Enter or clear a score before saving.', 'warn')
      return
    }
    setBusy(true)
    try {
      let maxTs: string | undefined = lastSyncedAt ?? undefined
      for (const row of sheet.rows) {
        const entryTs = row.entry_updated_at?.[activeCode]
        if (entryTs && (!maxTs || entryTs > maxTs)) maxTs = entryTs
      }
      const next = await saveGradeSheet(
        {
          classroom_id: classroomId,
          subject_id: subjectId,
          marking_period_id: periodId,
          entries,
        },
        idempotencyKey,
        maxTs,
      )
      setSheet(next)
      setDrafts(draftsFromSheet(next, next.marking_period.code))
      dismissStaleUpdate()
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

  async function handleReportCardDownload(studentId: string) {
    setExportBusy(true)
    try {
      await downloadStudentReportCard(studentId, {
        scope: reportScope,
        marking_period_id: reportScope === 'period' ? periodId || undefined : undefined,
      })
      pushToast('Report card PDF downloaded.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not download report card.', 'danger')
    } finally {
      setExportBusy(false)
    }
  }

  async function handleTranscriptDownload(studentId: string) {
    setExportBusy(true)
    try {
      await downloadStudentTranscript(studentId)
      pushToast('Official transcript PDF downloaded.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not download transcript.', 'danger')
    } finally {
      setExportBusy(false)
    }
  }

  async function handleGradeSheetCsv() {
    if (!classroomId) return
    setExportBusy(true)
    try {
      await downloadClassGradeSheetCsv(classroomId, subjectId, periodId)
      pushToast('Grade sheet CSV downloaded.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not export CSV.', 'danger')
    } finally {
      setExportBusy(false)
    }
  }

  async function handleGradeSheetPdf() {
    if (!classroomId) return
    setExportBusy(true)
    try {
      await downloadClassGradeSheetPdf(classroomId, subjectId, periodId)
      pushToast('Grade sheet PDF downloaded.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not export PDF.', 'danger')
    } finally {
      setExportBusy(false)
    }
  }

  async function handleBulkExport() {
    if (!classroomId || !canBulkExport) return
    setExportBusy(true)
    try {
      const job = await startBulkReportCards(classroomId, {
        scope: reportScope,
        marking_period_id: reportScope === 'period' ? periodId || undefined : undefined,
      })
      setBulkJob(job)
      setRecentJobs((prev) => [job, ...prev.filter((row) => row.id !== job.id)].slice(0, 5))
      pushToast('Bulk report card export started.', 'info')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not start bulk export.', 'danger')
    } finally {
      setExportBusy(false)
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
        <div className="inline-flex items-center gap-1">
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
          {draft.score !== '' ? (
            <button
              type="button"
              className="text-[10px] text-sub hover:text-main"
              title="Clear score"
              aria-label={`Clear ${row.full_name} ${code}`}
              onClick={() => setDraft(row.student_id, { score: '', remark: '' })}
            >
              ×
            </button>
          ) : null}
        </div>
      )
    }
    return (
      <span className={`num-tabular ${code === periodCode ? 'font-medium' : ''}`}>
        {saved == null ? '—' : saved}
      </span>
    )
  }

  function openStudent(studentId: string) {
    confirmNavigation(() => navigate(`/students/${studentId}`))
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
          <GojoAiButton pane="grades" variant="secondary" tooltip="Ask Gojo about grades & WAEC" />
          {PROMOTION_ROLES.has(role) ? (
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => confirmNavigation(() => setPromotionOpen(true))}
            >
              Year-End Promotion
            </Button>
          ) : null}
          <Subtabs
            tabs={
              isBusinessManager
                ? [{ id: 'waec', label: 'WAEC / WASSCE Tracker' }]
                : PROMOTION_ROLES.has(role)
                  ? [
                      { id: 'gradebook', label: '6-Period Gradebook' },
                      { id: 'waec', label: 'WAEC / WASSCE Tracker' },
                      { id: 'promotions', label: 'Promotion History' },
                    ]
                  : [
                      { id: 'gradebook', label: '6-Period Gradebook' },
                      { id: 'waec', label: 'WAEC / WASSCE Tracker' },
                    ]
            }
            value={effectiveSubtab}
            onChange={(next) => confirmNavigation(() => setSubtab(next))}
          />
        </div>
      </div>

      {failed ? <ErrorState onRetry={boot}>The gradebook could not be loaded.</ErrorState> : null}

      {!failed && effectiveSubtab === 'promotions' && PROMOTION_ROLES.has(role) ? (
        <PromotionHistoryPanel years={years} />
      ) : null}

      {!failed && effectiveSubtab === 'waec' ? (
        <WaecTrackerPanel
          years={years}
          initialReadiness={initialWaecReadiness}
          onOpenStudent={openStudent}
        />
      ) : null}

      {!failed && effectiveSubtab === 'gradebook' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-56">
                <Select
                  ariaLabel="Classroom"
                  value={classroomId}
                  onChange={(value) =>
                    confirmNavigation(() => {
                      setBulkJob(null)
                      setClassroomId(value)
                      setSubjectId('')
                    })
                  }
                  options={classroomOptions}
                />
              </div>
              <div className="w-52">
                <Select
                  ariaLabel="Subject"
                  value={subjectId}
                  onChange={(value) => confirmNavigation(() => setSubjectId(value))}
                  options={subjectOptions}
                />
              </div>
              {subjectId !== 'ALL' || reportScope === 'period' ? (
                <div className="w-48">
                  <Select
                    ariaLabel="Marking period"
                    value={periodId}
                    onChange={(value) => confirmNavigation(() => setPeriodId(value))}
                    options={periodOptions}
                  />
                </div>
              ) : null}
              <div className="w-44">
                <Select
                  ariaLabel="Report card scope"
                  value={reportScope}
                  onChange={(value) => setReportScope(value as ReportScope)}
                  options={REPORT_SCOPE_OPTIONS}
                />
              </div>
              {canWrite ? (
                <Button
                  className="px-3 py-1.5 text-xs"
                  loading={busy}
                  onClick={() => void saveScores()}
                >
                  Save scores
                </Button>
              ) : null}
            </div>

            {classroomId ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  disabled={exportBusy}
                  onClick={() => void handleGradeSheetCsv()}
                >
                  Grade Sheet CSV
                </Button>
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  disabled={exportBusy}
                  onClick={() => void handleGradeSheetPdf()}
                >
                  Grade Sheet PDF
                </Button>
                {canBulkExport ? (
                  <Button
                    variant="secondary"
                    className="px-3 py-1.5 text-xs"
                    disabled={exportBusy || bulkJob?.status === 'running' || bulkJob?.status === 'pending'}
                    onClick={() => void handleBulkExport()}
                  >
                    Bulk Report Cards (ZIP)
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          {bulkJob ? (
            <Card className="space-y-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-body">
                  <span className="font-semibold text-main">
                    Bulk Report Cards ({bulkJob.classroom_name} · {SCOPE_LABELS[bulkJob.scope]}):{' '}
                  </span>
                  {bulkJob.status === 'pending' ? 'Queued for generation…' : null}
                  {bulkJob.status === 'running'
                    ? `Generating ${bulkJob.processed_students} of ${bulkJob.total_students} PDFs…`
                    : null}
                  {bulkJob.status === 'completed'
                    ? `Ready (${bulkJob.processed_students} report cards packaged).`
                    : null}
                  {bulkJob.status === 'failed'
                    ? bulkJob.error_message || 'Bulk export failed.'
                    : null}
                </div>
                <div className="flex items-center gap-2">
                  {recentJobs.length > 1 ? (
                    <Button
                      variant="secondary"
                      className="px-2.5 py-1 text-xs"
                      onClick={() => setHistoryOpen((prev) => !prev)}
                    >
                      {historyOpen ? 'Hide history' : `Recent exports (${recentJobs.length})`}
                    </Button>
                  ) : null}
                  {bulkJob.status === 'completed' && bulkJob.download_url ? (
                    <a
                      href={bulkJob.download_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary px-3 py-1.5 text-xs"
                    >
                      Download ZIP
                    </a>
                  ) : null}
                </div>
              </div>
              {historyOpen && recentJobs.length > 1 ? (
                <div className="space-y-1.5 border-t pt-2 crm-border">
                  {recentJobs.map((job) => (
                    <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-sub">
                        <Badge tone={job.status === 'completed' ? 'success' : job.status === 'failed' ? 'danger' : 'info'}>
                          <span className="py-0 text-[10px]">{job.status}</span>
                        </Badge>
                        <span className="text-main">{SCOPE_LABELS[job.scope]}</span>
                        <span className="num-tabular">{new Date(job.created_at).toLocaleString()}</span>
                      </div>
                      {job.status === 'completed' && job.download_url ? (
                        <a
                          href={job.download_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium hover:underline"
                          style={{ color: 'var(--brand-text)' }}
                        >
                          Download ZIP
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </Card>
          ) : null}

          {subjectId !== 'ALL' && locked ? (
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
          ) : subjectId !== 'ALL' && canLock && periodId ? (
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

          {!ready ? <LoadingState variant="table" rows={6} label="Loading gradebook..." /> : null}

          {hasStaleUpdate ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-main">
              <span>Newer gradebook data is available from the server. Your unsaved edits were preserved.</span>
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-[11px]"
                onClick={() => {
                  dismissStaleUpdate()
                  if (subjectId === 'ALL') void loadMatrix()
                  else if (classroomId && subjectId && periodId) void loadSheet()
                }}
              >
                Reload
              </Button>
            </div>
          ) : null}

          {ready && (!classroomId || !subjectId || (subjectId !== 'ALL' && !periodId)) ? (
            <p className="text-xs text-sub">Select a classroom, subject, and marking period.</p>
          ) : null}

          {ready && subjectId === 'ALL' && matrix && matrix.rows.length === 0 ? (
            <EmptyState>No students in this classroom.</EmptyState>
          ) : null}

          {ready && subjectId === 'ALL' && matrix && matrix.rows.length > 0 ? (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                      <th className="px-4 py-3">Student</th>
                      {matrix.subjects.map((sub) => (
                        <th key={sub.id} className="px-3 py-3 text-center">
                          {sub.name}
                        </th>
                      ))}
                      <th className="px-3 py-3 text-center">Sem 1</th>
                      <th className="px-3 py-3 text-center">Sem 2</th>
                      <th className="px-3 py-3 text-center">Yearly Avg</th>
                      <th className="px-3 py-3 text-center">Rank</th>
                      <th className="px-3 py-3 text-center">Standing</th>
                      <th className="px-4 py-3 text-right">Report Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y crm-border text-xs">
                    {matrix.rows.map((row) => (
                      <tr key={row.student_id} className="crm-hover">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            className="text-left font-semibold text-main hover:underline"
                            onClick={() => openStudent(row.student_id)}
                          >
                            {row.full_name}
                          </button>
                          <div className="text-[11px] text-sub">{row.student_code}</div>
                        </td>
                        {matrix.subjects.map((sub) => {
                          const cell = row.subjects[sub.id]
                          return (
                            <td key={sub.id} className="px-3 py-3 text-center num-tabular">
                              {formatAvg(cell?.weighted_avg ?? null)}
                            </td>
                          )
                        })}
                        <td className="px-3 py-3 text-center num-tabular">
                          {formatAvg(row.overall_sem1_avg)}
                        </td>
                        <td className="px-3 py-3 text-center num-tabular">
                          {formatAvg(row.overall_sem2_avg)}
                        </td>
                        <td className="px-3 py-3 text-center font-semibold num-tabular">
                          {formatAvg(row.overall_yearly_avg)}
                        </td>
                        <td className="px-3 py-3 text-center num-tabular">
                          {row.class_rank ?? '—'}
                        </td>
                        <td className="px-3 py-3 text-center">
                          {renderStanding(row.class_standing)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              className="px-2.5 py-1 text-[11px]"
                              disabled={exportBusy}
                              onClick={() => void handleReportCardDownload(row.student_id)}
                            >
                              PDF
                            </Button>
                            {isSeniorHigh ? (
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-[11px]"
                                disabled={exportBusy}
                                onClick={() => void handleTranscriptDownload(row.student_id)}
                              >
                                Transcript
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          {ready && subjectId !== 'ALL' && classroomId && subjectId && periodId && sheet && sheet.rows.length === 0 ? (
            <EmptyState>No students in this classroom.</EmptyState>
          ) : null}

          {ready && subjectId !== 'ALL' && sheet && sheet.rows.length > 0 ? (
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
                      <th className="px-4 py-3 text-right">Report Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y crm-border text-xs">
                    {sheet.rows.map((row) => {
                      const draft = drafts[row.student_id] ?? { score: '', remark: '' }
                      return (
                        <tr key={row.student_id} className="crm-hover">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              className="text-left font-semibold text-main hover:underline"
                              onClick={() => openStudent(row.student_id)}
                            >
                              {row.full_name}
                            </button>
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
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-[11px]"
                                disabled={exportBusy}
                                onClick={() => void handleReportCardDownload(row.student_id)}
                              >
                                PDF
                              </Button>
                              {isSeniorHigh ? (
                                <Button
                                  variant="secondary"
                                  className="px-2.5 py-1 text-[11px]"
                                  disabled={exportBusy}
                                  onClick={() => void handleTranscriptDownload(row.student_id)}
                                >
                                  Transcript
                                </Button>
                              ) : null}
                            </div>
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

      <PromotionWizardModal
        open={promotionOpen}
        years={years}
        defaultFromYearId={classroom?.academic_year_id}
        onClose={() => setPromotionOpen(false)}
        onCompleted={() => void loadReference()}
      />
    </div>
  )
}
