import { apiRequest } from './apiClient.ts'

export type WaecExamLevel = 'ljhsce_g9' | 'wassce_g12'
export type WaecFeeStatus = 'paid' | 'partial' | 'unpaid'
export type WaecReadiness = 'ready' | 'fee_pending' | 'at_risk'
export type WaecReadinessFilter = '' | 'attention' | WaecReadiness

export type WaecCandidate = {
  id: string
  student_id: string
  student_code: string
  student_name: string
  student_status: string
  campus_id: string | null
  campus_name: string
  classroom_id: string | null
  classroom_name: string
  academic_year_id: string
  exam_level: WaecExamLevel
  exam_level_label: string
  candidate_number: string
  registered_subjects: string[]
  lab_practical_complete: boolean
  lab_required: boolean
  mock_avg: number | null
  gradebook_yearly_avg: number | null
  exam_fee_status: WaecFeeStatus
  balance_lrd: number | null
  documents_complete: boolean
  missing_document_label: string
  readiness_status: WaecReadiness
  notes: string
  updated_at: string
}

export type WaecSummary = {
  total: number
  ready: number
  fee_pending: number
  at_risk: number
  attention: number
  fee_paid: number
  mock_passing: number
  lab_complete_g12: number
  g12_total: number
}

export type WaecPermissions = {
  can_create: boolean
  can_sync: boolean
  can_edit_academic: boolean
  can_edit_fee: boolean
  can_delete: boolean
  can_see_finance: boolean
}

export type WaecListResponse = {
  academic_year_id: string
  academic_year_label: string
  is_current_year: boolean
  pass_threshold: number
  summary: WaecSummary
  permissions: WaecPermissions
  subjects: string[]
  pagination?: {
    page: number
    page_size: number
    total: number
    total_pages: number
  }
  candidates: WaecCandidate[]
}

export type WaecCandidateUpdatePayload = {
  candidate_number?: string
  registered_subjects?: string[]
  lab_practical_complete?: boolean
  mock_avg?: number | null
  documents_complete?: boolean
  missing_document_label?: string
  notes?: string
  exam_fee_status?: WaecFeeStatus
}

export async function fetchWaecCandidates(params: {
  academic_year_id?: string
  campus_id?: string
  exam_level?: string
  readiness?: string
  exam_fee_status?: string
  search?: string
  page?: number
  page_size?: number
}): Promise<WaecListResponse> {
  const qs = new URLSearchParams()
  if (params.academic_year_id) qs.set('academic_year_id', params.academic_year_id)
  if (params.campus_id) qs.set('campus_id', params.campus_id)
  if (params.exam_level) qs.set('exam_level', params.exam_level)
  if (params.readiness) qs.set('readiness', params.readiness)
  if (params.exam_fee_status) qs.set('exam_fee_status', params.exam_fee_status)
  if (params.search) qs.set('search', params.search)
  if (params.page) qs.set('page', String(params.page))
  if (params.page_size) qs.set('page_size', String(params.page_size))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<WaecListResponse>(`/waec/candidates/${suffix}`)
}

export async function updateWaecCandidate(
  candidateId: string,
  payload: WaecCandidateUpdatePayload,
): Promise<WaecCandidate> {
  return apiRequest<WaecCandidate>(`/waec/candidates/${candidateId}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export async function syncWaecCandidates(campusId?: string): Promise<{
  created: number
  updated: number
  academic_year_id: string
}> {
  return apiRequest<{
    created: number
    updated: number
    academic_year_id: string
  }>('/waec/candidates/sync/', {
    method: 'POST',
    body: campusId ? { campus_id: campusId } : {},
    idempotencyKey: crypto.randomUUID(),
  })
}
