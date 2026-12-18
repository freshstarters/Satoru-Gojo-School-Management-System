import { apiDownloadBlob, apiRequest, triggerBrowserDownload } from './apiClient.ts'

export type PromotionOutcome = 'promoted' | 'probation' | 'retained' | 'graduated'

export type PromotionTargetClassroom = {
  id: string
  name: string
  campus_id: string
  campus_name: string
  grade_level_id: string
  grade_level_name: string
  grade_sort_order: number
  section_name: string
  department_name: string
}

export type PromotionPreviewRow = {
  student_id: string
  student_code: string
  full_name: string
  campus_id: string
  campus_name: string
  from_classroom_id: string | null
  from_classroom_name: string
  from_grade_level_id: string | null
  from_grade_level_name: string
  from_grade_sort_order: number
  is_grade_12: boolean
  yearly_avg: number | null
  failed_core_subjects: string[]
  evaluation_reason: string
  recommended_outcome: PromotionOutcome
  recommended_label: string
  default_to_classroom_id: string | null
  default_to_classroom_name: string | null
  already_decided: boolean
  final_outcome: PromotionOutcome
  override_reason: string
}

export type PromotionPreviewResponse = {
  from_academic_year: { id: string; label: string }
  to_academic_year: { id: string; label: string }
  pass_threshold: number
  probation_floor: number
  target_year_classroom_count: number
  target_year_classrooms: PromotionTargetClassroom[]
  summary: {
    total: number
    pending: number
    already_decided: number
    promoted: number
    probation: number
    retained: number
    graduated: number
  }
  pagination?: {
    page: number
    page_size: number
    total: number
    total_pages: number
  }
  rows: PromotionPreviewRow[]
}

export type PromotionDecisionItem = {
  student_id: string
  final_outcome: PromotionOutcome
  to_classroom_id: string | null
  override_reason: string
}

export type PromotionExecutePayload = {
  from_academic_year_id: string
  to_academic_year_id: string
  pass_threshold?: number
  set_as_current_year?: boolean
  decisions: PromotionDecisionItem[]
}

export type PromotionExecuteResponse = {
  from_academic_year_id: string
  to_academic_year_id: string
  processed_count: number
  override_count: number
  outcomes: Record<PromotionOutcome, number>
  switched_current_year: boolean
}

export type CloneStructureResponse = {
  source_academic_year_id: string
  source_academic_year_label: string
  target_academic_year_id: string
  target_academic_year_label: string
  classrooms_created: number
  classrooms_existing: number
  assignments_created: number
  assignments_existing: number
  total_target_classrooms: number
}

export type PromotionStatusFilter = 'all' | 'pending' | 'decided'

export function fetchPromotionPreview(params: {
  from_year: string
  to_year: string
  pass_threshold?: string
  campus_id?: string
  grade_level_id?: string
  status?: PromotionStatusFilter
  q?: string
  page?: number
  page_size?: number
}) {
  const query = new URLSearchParams()
  query.set('from_year', params.from_year)
  query.set('to_year', params.to_year)
  if (params.pass_threshold) query.set('pass_threshold', params.pass_threshold)
  if (params.campus_id) query.set('campus_id', params.campus_id)
  if (params.grade_level_id) query.set('grade_level_id', params.grade_level_id)
  if (params.status && params.status !== 'all') query.set('status', params.status)
  if (params.q) query.set('q', params.q)
  if (params.page) query.set('page', String(params.page))
  if (params.page_size) query.set('page_size', String(params.page_size))
  return apiRequest<PromotionPreviewResponse>(`/promotions/preview/?${query.toString()}`)
}

export function executePromotions(
  body: PromotionExecutePayload,
  idempotencyKey = crypto.randomUUID(),
) {
  return apiRequest<PromotionExecuteResponse>('/promotions/execute/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export type PromotionDecisionRecord = {
  id: string
  student_id: string
  student_code: string
  student_name: string
  from_academic_year_id: string
  from_academic_year_label: string
  to_academic_year_id: string
  to_academic_year_label: string
  from_classroom_id: string | null
  from_classroom: string | null
  to_classroom_id: string | null
  to_classroom: string | null
  yearly_avg: string | null
  recommended_outcome: PromotionOutcome
  recommended_label: string
  final_outcome: PromotionOutcome
  final_label: string
  is_overridden: boolean
  override_reason: string
  decided_by_id: string | null
  decided_by_name: string
  created_at: string
}

export type PromotionDecisionListResponse = {
  count: number
  next: string | null
  previous: string | null
  results: PromotionDecisionRecord[]
}

export type PromotionDecisionFilters = {
  from_academic_year?: string
  to_academic_year?: string
  outcome?: PromotionOutcome | ''
  overridden_only?: boolean
  q?: string
  page?: number
  page_size?: number
}

function decisionQuery(filters: PromotionDecisionFilters) {
  const query = new URLSearchParams()
  if (filters.from_academic_year) query.set('from_academic_year', filters.from_academic_year)
  if (filters.to_academic_year) query.set('to_academic_year', filters.to_academic_year)
  if (filters.outcome) query.set('outcome', filters.outcome)
  if (filters.overridden_only) query.set('overridden_only', 'true')
  if (filters.q) query.set('q', filters.q)
  if (filters.page) query.set('page', String(filters.page))
  if (filters.page_size) query.set('page_size', String(filters.page_size))
  return query.toString()
}

export function fetchPromotionDecisions(filters: PromotionDecisionFilters = {}) {
  const qs = decisionQuery(filters)
  return apiRequest<PromotionDecisionListResponse>(
    qs ? `/promotions/decisions/?${qs}` : '/promotions/decisions/',
  )
}

export async function exportPromotionDecisionsCsv(filters: PromotionDecisionFilters = {}) {
  const qs = decisionQuery({ ...filters, page: undefined, page_size: undefined })
  const { blob, filename } = await apiDownloadBlob(
    qs ? `/promotions/decisions/export.csv?${qs}` : '/promotions/decisions/export.csv',
    'promotion-decisions.csv',
  )
  triggerBrowserDownload(blob, filename)
}

export function cloneAcademicYearStructure(
  targetYearId: string,
  sourceAcademicYearId?: string,
  idempotencyKey = crypto.randomUUID(),
) {
  return apiRequest<CloneStructureResponse>(`/academic-years/${targetYearId}/clone-structure/`, {
    method: 'POST',
    body: sourceAcademicYearId ? { source_academic_year_id: sourceAcademicYearId } : {},
    idempotencyKey,
  })
}
