import { apiRequest } from './apiClient.ts'

export type ClinicDisposition =
  | 'RETURNED_TO_CLASS'
  | 'RESTED_IN_INFIRMARY'
  | 'SENT_HOME'
  | 'HOSPITAL_REFERRAL'

export type ClinicWelfareSnapshot = {
  blood_group: string
  allergies: string
  medical_notes: string
  emergency_contact: string
  has_allergy_alert: boolean
}

export type ClinicNotificationSummary = {
  requested: boolean
  guardians_count: number
  attempted: number
  sent: number
  failed: number
  unconfigured: number
  skipped_no_consent: number
  skipped_no_contact: number
  channels: {
    sms: { sent: number; failed: number; unconfigured: number }
    email: { sent: number; failed: number; unconfigured: number }
  }
}

export type ClinicVisitRecord = {
  id: string
  student_id: string
  student_code: string
  student_name: string
  classroom_name: string | null
  grade_name: string | null
  campus_id: string
  campus_name: string
  academic_year_id: string
  academic_year_label: string
  visited_at: string
  complaint: string
  vital_notes: string
  treatment: string
  disposition: ClinicDisposition
  disposition_label: string
  guardian_notified: boolean
  notified_at: string | null
  recorded_by_id: string
  recorded_by_name: string
  welfare: ClinicWelfareSnapshot
  created_at: string
  updated_at: string
  notification?: ClinicNotificationSummary
}

export type ClinicSummary = {
  total: number
  today_count: number
  sent_home: number
  hospital_referral: number
  allergy_alerts: number
  guardian_notified_count: number
}

export type ClinicVisitsListResponse = {
  count: number
  next: string | null
  previous: string | null
  total_pages?: number
  results: ClinicVisitRecord[]
  summary: ClinicSummary
  permissions: {
    can_write: boolean
    can_delete: boolean
  }
}

export type StudentClinicVisitsResponse = {
  student_id: string
  student_code: string
  student_name: string
  welfare: ClinicWelfareSnapshot
  can_write: boolean
  results: ClinicVisitRecord[]
}

export type ClinicVisitFilters = {
  q?: string
  campus_id?: string
  academic_year_id?: string
  disposition?: string
  student_id?: string
  guardian_notified?: string
  has_allergy_alert?: string
  date_from?: string
  date_to?: string
  page?: number
  page_size?: number
}

export type ClinicVisitPayload = {
  student_id?: string
  academic_year_id?: string
  visited_at?: string
  complaint: string
  vital_notes?: string
  treatment?: string
  disposition: ClinicDisposition
  guardian_notified?: boolean
  send_guardian_alert?: boolean
}

function buildQuery(filters: ClinicVisitFilters) {
  const params = new URLSearchParams()
  if (filters.q) params.set('q', filters.q)
  if (filters.campus_id) params.set('campus_id', filters.campus_id)
  if (filters.academic_year_id) params.set('academic_year_id', filters.academic_year_id)
  if (filters.disposition) params.set('disposition', filters.disposition)
  if (filters.student_id) params.set('student_id', filters.student_id)
  if (filters.guardian_notified) params.set('guardian_notified', filters.guardian_notified)
  if (filters.has_allergy_alert) params.set('has_allergy_alert', filters.has_allergy_alert)
  if (filters.date_from) params.set('date_from', filters.date_from)
  if (filters.date_to) params.set('date_to', filters.date_to)
  if (filters.page) params.set('page', String(filters.page))
  if (filters.page_size) params.set('page_size', String(filters.page_size))
  const text = params.toString()
  return text ? `?${text}` : ''
}

export function fetchClinicVisits(filters: ClinicVisitFilters = {}) {
  return apiRequest<ClinicVisitsListResponse>(`/clinic/visits/${buildQuery(filters)}`, {
    skipCache: true,
  })
}

export function fetchStudentClinicVisits(studentId: string) {
  return apiRequest<StudentClinicVisitsResponse>(`/students/${studentId}/clinic-visits/`, {
    skipCache: true,
  })
}

export function createClinicVisit(payload: ClinicVisitPayload) {
  return apiRequest<ClinicVisitRecord>('/clinic/visits/', {
    method: 'POST',
    body: payload,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function updateClinicVisit(visitId: string, payload: Partial<ClinicVisitPayload>) {
  return apiRequest<ClinicVisitRecord>(`/clinic/visits/${visitId}/`, {
    method: 'PATCH',
    body: payload,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function deleteClinicVisit(visitId: string) {
  return apiRequest<void>(`/clinic/visits/${visitId}/`, {
    method: 'DELETE',
    idempotencyKey: crypto.randomUUID(),
  })
}
