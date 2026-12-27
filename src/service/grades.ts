import { apiDownloadBlob, apiRequest, triggerBrowserDownload } from './apiClient.ts'

export type ScoreCode =
  | 'P1'
  | 'P2'
  | 'P3'
  | 'SEM1_EXAM'
  | 'P4'
  | 'P5'
  | 'P6'
  | 'SEM2_EXAM'

export type StandingLabel = 'Honor Roll' | 'Pass' | 'Fail'

export type GradeScores = Record<ScoreCode, number | null>

export type GradeSheetRow = {
  student_id: string
  student_code: string
  full_name: string
  scores: GradeScores
  entry_updated_at?: Record<ScoreCode, string | null>
  updated_at?: string | null
  cleared_periods?: ScoreCode[]
  teacher_remark: string
  subject_sem1_avg: number | null
  subject_sem2_avg: number | null
  subject_yearly_avg: number | null
  subject_rank: number | null
  subject_standing: StandingLabel | null
  overall_sem1_avg: number | null
  overall_sem2_avg: number | null
  overall_yearly_avg: number | null
  class_rank: number | null
  class_standing: StandingLabel | null
}

export type GradeSheet = {
  classroom_id: string
  classroom_name: string
  subject_id: string
  subject_name: string
  marking_period: {
    id: string
    code: ScoreCode
    label: string
    is_locked: boolean
  }
  pass_threshold: number
  honor_roll_threshold: number
  marking_period_weight: number
  semester_exam_weight: number
  can_write: boolean
  can_lock: boolean
  rows: GradeSheetRow[]
}

export type GradeSheetEntry = {
  student_id: string
  score: number | string | null
  teacher_remark?: string
}

export type GradeMatrixSubjectCell = {
  sem1_avg: number | null
  sem2_avg: number | null
  yearly_avg: number | null
  weighted_avg: number | null
  rank: number | null
  standing: StandingLabel | null
}

export type GradeMatrixRow = {
  student_id: string
  student_code: string
  full_name: string
  subjects: Record<string, GradeMatrixSubjectCell>
  overall_sem1_avg: number | null
  overall_sem2_avg: number | null
  overall_yearly_avg: number | null
  class_rank: number | null
  class_standing: StandingLabel | null
}

export type GradeMatrix = {
  classroom_id: string
  classroom_name: string
  academic_year_id: string
  academic_year_label: string
  pass_threshold: number
  honor_roll_threshold: number
  marking_period_weight: number
  semester_exam_weight: number
  subjects: { id: string; code: string; name: string }[]
  rows: GradeMatrixRow[]
}

export type ReportScope = 'annual' | 'semester_1' | 'semester_2' | 'period'

export type ReportExportJob = {
  id: string
  classroom_id: string
  classroom_name: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  scope: ReportScope
  marking_period_id: string | null
  total_students: number
  processed_students: number
  file_name: string
  download_url: string | null
  error_message: string
  created_at: string
  completed_at: string | null
}

export type GradeSheetBody = {
  classroom_id: string
  subject_id: string
  marking_period_id: string
  entries: GradeSheetEntry[]
}

export type PeriodLockResult = {
  id: string
  code: string
  label: string
  is_locked: boolean
}

export const SCORE_COLUMNS: { code: ScoreCode; label: string }[] = [
  { code: 'P1', label: 'P1' },
  { code: 'P2', label: 'P2' },
  { code: 'P3', label: 'P3' },
  { code: 'SEM1_EXAM', label: 'Sem 1 Exam' },
  { code: 'P4', label: 'P4' },
  { code: 'P5', label: 'P5' },
  { code: 'P6', label: 'P6' },
  { code: 'SEM2_EXAM', label: 'Sem 2 Exam' },
]

export function fetchGradeSheet(params: {
  classroom_id: string
  subject_id: string
  marking_period_id: string
}) {
  const query = new URLSearchParams(params)
  return apiRequest<GradeSheet>(`/grades/sheet/?${query.toString()}`)
}

export function saveGradeSheet(
  body: GradeSheetBody,
  idempotencyKey: string,
  ifUnmatchedSince?: string,
) {
  return apiRequest<GradeSheet>('/grades/sheet/', {
    method: 'POST',
    body,
    idempotencyKey,
    ifUnmatchedSince,
  })
}

export function lockMarkingPeriod(periodId: string, idempotencyKey = crypto.randomUUID()) {
  return apiRequest<PeriodLockResult>(`/grades/periods/${periodId}/lock/`, {
    method: 'POST',
    body: {},
    idempotencyKey,
  })
}

export type SemesterLockResult = {
  semester: number
  is_locked: boolean
  periods: PeriodLockResult[]
}

export function lockSemester(semester: 1 | 2, idempotencyKey = crypto.randomUUID()) {
  return apiRequest<SemesterLockResult>(`/grades/semesters/${semester}/lock/`, {
    method: 'POST',
    body: {},
    idempotencyKey,
  })
}

export function unlockSemester(semester: 1 | 2, idempotencyKey = crypto.randomUUID()) {
  return apiRequest<SemesterLockResult>(`/grades/semesters/${semester}/unlock/`, {
    method: 'POST',
    body: {},
    idempotencyKey,
  })
}

export function unlockMarkingPeriod(periodId: string, idempotencyKey = crypto.randomUUID()) {
  return apiRequest<PeriodLockResult>(`/grades/periods/${periodId}/unlock/`, {
    method: 'POST',
    body: {},
    idempotencyKey,
  })
}

export function fetchGradeMatrix(classroomId: string) {
  const query = new URLSearchParams({ classroom_id: classroomId })
  return apiRequest<GradeMatrix>(`/grades/matrix/?${query.toString()}`)
}

export async function downloadStudentReportCard(
  studentId: string,
  params?: { scope?: ReportScope; marking_period_id?: string },
) {
  const query = new URLSearchParams()
  if (params?.scope) query.set('scope', params.scope)
  if (params?.marking_period_id) query.set('marking_period_id', params.marking_period_id)
  const suffix = query.toString() ? `?${query.toString()}` : ''
  const { blob, filename } = await apiDownloadBlob(
    `/reports/student/${studentId}/report-card.pdf${suffix}`,
    'report-card.pdf',
  )
  triggerBrowserDownload(blob, filename)
}

export async function downloadStudentTranscript(studentId: string) {
  const { blob, filename } = await apiDownloadBlob(
    `/reports/student/${studentId}/transcript.pdf`,
    'transcript.pdf',
  )
  triggerBrowserDownload(blob, filename)
}

export async function downloadClassGradeSheetCsv(
  classroomId: string,
  subjectId?: string,
  markingPeriodId?: string,
) {
  const query = new URLSearchParams()
  if (subjectId && subjectId !== 'ALL') query.set('subject_id', subjectId)
  if (markingPeriodId) query.set('marking_period_id', markingPeriodId)
  const suffix = query.toString() ? `?${query.toString()}` : ''
  const { blob, filename } = await apiDownloadBlob(
    `/reports/class/${classroomId}/grade-sheet.csv${suffix}`,
    'grade-sheet.csv',
  )
  triggerBrowserDownload(blob, filename)
}

export async function downloadClassGradeSheetPdf(
  classroomId: string,
  subjectId?: string,
  markingPeriodId?: string,
) {
  const query = new URLSearchParams()
  if (subjectId && subjectId !== 'ALL') query.set('subject_id', subjectId)
  if (markingPeriodId) query.set('marking_period_id', markingPeriodId)
  const suffix = query.toString() ? `?${query.toString()}` : ''
  const { blob, filename } = await apiDownloadBlob(
    `/reports/class/${classroomId}/grade-sheet.pdf${suffix}`,
    'grade-sheet.pdf',
  )
  triggerBrowserDownload(blob, filename)
}

export function startBulkReportCards(
  classroomId: string,
  body: { scope?: ReportScope; marking_period_id?: string } = {},
  idempotencyKey = crypto.randomUUID(),
) {
  return apiRequest<ReportExportJob>(`/reports/class/${classroomId}/bulk-report-cards/`, {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function fetchReportExportJob(jobId: string) {
  return apiRequest<ReportExportJob>(`/reports/jobs/${jobId}/`)
}

export function fetchReportExportJobs(classroomId?: string, limit = 5) {
  const query = new URLSearchParams()
  if (classroomId) query.set('classroom_id', classroomId)
  if (limit) query.set('limit', String(limit))
  const suffix = query.toString() ? `?${query.toString()}` : ''
  return apiRequest<ReportExportJob[]>(`/reports/jobs/${suffix}`)
}
