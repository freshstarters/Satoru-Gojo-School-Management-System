import { apiRequest } from './apiClient.ts'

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
  score: number | string
  teacher_remark?: string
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

export function saveGradeSheet(body: GradeSheetBody, idempotencyKey: string) {
  return apiRequest<GradeSheet>('/grades/sheet/', {
    method: 'POST',
    body,
    idempotencyKey,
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
