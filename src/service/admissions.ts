import { apiRequest } from './apiClient.ts'

export type AdmissionStage =
  | 'inquiry'
  | 'application'
  | 'placement_test'
  | 'accepted'
  | 'enrolled'
  | 'waitlisted'
  | 'declined'

export type AdmissionGender = 'female' | 'male'

export type AdmissionStageMeta = {
  id: AdmissionStage
  label: string
  is_archived: boolean
}

export type AdmissionApplicant = {
  id: string
  full_name: string
  date_of_birth: string
  gender: AdmissionGender
  gender_label: string
  target_campus_id: string
  target_campus_name: string
  target_grade_id: string
  target_grade_name: string
  target_division_name: string
  academic_year_id: string | null
  academic_year_label: string | null
  previous_school: string
  guardian_name: string
  guardian_phone: string
  stage: AdmissionStage
  stage_label: string
  is_archived: boolean
  placement_test_score: number | null
  notes: string
  converted_student_id: string | null
  converted_student_code: string | null
  converted_classroom_name: string | null
  created_at: string
  updated_at: string
}

export type AdmissionClassroomOption = {
  id: string
  display_name: string
  section_name: string
  session: 'morning' | 'evening'
  session_label: string
  department_name: string | null
  enrolled_count: number
  capacity: number
  is_full: boolean
}

export type AdmissionMatchedGuardian = {
  id: string
  full_name: string
  phone: string
  email: string
  children_count: number
}

export type AdmissionDefaultFees = {
  tuition_lrd: number
  registration_id_lrd: number
  total_lrd: number
}

export type AdmissionEnrollmentSummary = {
  student_id: string
  student_code: string
  full_name: string
  classroom_name: string | null
  invoice: {
    id: string
    invoice_number: string
    total_lrd: number
    balance_lrd: number
    status: string
  } | null
}

export type AdmissionApplicantDetail = AdmissionApplicant & {
  classrooms: AdmissionClassroomOption[]
  matched_guardian: AdmissionMatchedGuardian | null
  default_fees: AdmissionDefaultFees
  enrollment_summary: AdmissionEnrollmentSummary | null
}

export type AdmissionsListResponse = {
  stages: AdmissionStageMeta[]
  summary: {
    total: number
    open: number
    archived: number
    by_stage: Record<AdmissionStage, number>
  }
  permissions: {
    can_write: boolean
    can_delete: boolean
    can_enroll: boolean
  }
  applicants: AdmissionApplicant[]
}

export type ApplicantCreatePayload = {
  full_name: string
  date_of_birth: string
  gender: AdmissionGender
  target_campus_id: string
  target_grade_id: string
  previous_school?: string
  guardian_name: string
  guardian_phone: string
  stage?: AdmissionStage
  placement_test_score?: number | null
  notes?: string
}

export type ApplicantUpdatePayload = Partial<ApplicantCreatePayload>

export type EnrollApplicantPayload = {
  classroom_id?: string
  guardian_id?: string
  create_new_guardian?: boolean
  relationship?: string
  tuition_lrd?: number
  registration_id_lrd?: number
  accept_and_enroll?: boolean
}

export function fetchAdmissions(params: {
  q?: string
  campus_id?: string
  grade_level_id?: string
  stage?: string
  archive?: 'active' | 'archived' | 'all'
} = {}) {
  const qs = new URLSearchParams()
  if (params.q) qs.set('q', params.q)
  if (params.campus_id) qs.set('campus_id', params.campus_id)
  if (params.grade_level_id) qs.set('grade_level_id', params.grade_level_id)
  if (params.stage) qs.set('stage', params.stage)
  if (params.archive) qs.set('archive', params.archive)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<AdmissionsListResponse>(`/admissions/${suffix}`)
}

export function fetchApplicantDetail(applicantId: string) {
  return apiRequest<AdmissionApplicantDetail>(`/admissions/${applicantId}/`)
}

export function createApplicant(payload: ApplicantCreatePayload) {
  return apiRequest<AdmissionApplicantDetail>('/admissions/', {
    method: 'POST',
    body: payload,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function updateApplicant(applicantId: string, payload: ApplicantUpdatePayload) {
  return apiRequest<AdmissionApplicantDetail>(`/admissions/${applicantId}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function transitionApplicantStage(
  applicantId: string,
  payload: { stage: AdmissionStage; placement_test_score?: number | null; notes?: string },
) {
  return apiRequest<AdmissionApplicantDetail>(`/admissions/${applicantId}/stage/`, {
    method: 'POST',
    body: payload,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function enrollApplicant(applicantId: string, payload: EnrollApplicantPayload = {}) {
  return apiRequest<AdmissionApplicantDetail>(`/admissions/${applicantId}/enroll/`, {
    method: 'POST',
    body: payload,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function deleteApplicant(applicantId: string) {
  return apiRequest<void>(`/admissions/${applicantId}/`, {
    method: 'DELETE',
  })
}

export type AdmissionsTrendsResponse = {
  filters: {
    campus_id: string | null
    campus_name: string | null
    academic_year_id: string | null
    academic_year_label: string | null
  }
  kpis: {
    total_applications: number
    active_pipeline_count: number
    accepted_only_count: number
    accepted_count: number
    enrolled_count: number
    waitlisted_count: number
    declined_count: number
    approval_rate_pct: number
    enrollment_conversion_rate_pct: number
    acceptance_to_enrollment_rate_pct: number
    avg_placement_score: number | null
  }
  gender_distribution: {
    gender: AdmissionGender
    label: string
    count: number
    pct: number
  }[]
  stage_funnel: {
    stage: AdmissionStage
    label: string
    count: number
    pct_of_total: number
    is_archived: boolean
  }[]
  campus_breakdown: {
    campus_id: string
    campus_name: string
    total: number
    accepted: number
    enrolled: number
    approval_rate_pct: number
    conversion_rate_pct: number
    share_pct: number
  }[]
  division_breakdown: {
    division_id: string
    division_name: string
    total: number
    accepted: number
    enrolled: number
    approval_rate_pct: number
    conversion_rate_pct: number
    share_pct: number
  }[]
  monthly_intake: {
    month: string
    label: string
    applications: number
    accepted: number
    enrolled: number
  }[]
}

export function fetchAdmissionsTrends(params: {
  campus_id?: string
  academic_year_id?: string
} = {}) {
  const qs = new URLSearchParams()
  if (params.campus_id) qs.set('campus_id', params.campus_id)
  if (params.academic_year_id) qs.set('academic_year_id', params.academic_year_id)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<AdmissionsTrendsResponse>(`/admissions/trends/${suffix}`, {
    skipCache: true,
  })
}
