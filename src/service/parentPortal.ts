import { apiRequest } from './apiClient.ts'
import type { ClinicVisitRecord, ClinicWelfareSnapshot } from './clinic.ts'
import type {
  ParentInquiryCategory,
  ParentInquiryListResponse,
  ParentInquiryRecord,
} from './communications.ts'

export type PortalPreferences = {
  guardian_id: string
  full_name: string
  phone: string
  whatsapp_phone: string
  email: string
  sms_consent: boolean
  email_consent: boolean
}

export type PortalChildSummary = {
  id: string
  student_code: string
  full_name: string
  status: string
  relationship: string
  relationship_label: string
  is_primary: boolean
  is_financial_responsible: boolean
  campus_id: string
  campus_name: string
  classroom_id: string | null
  classroom_name: string | null
  grade_name: string | null
  division_name: string | null
  department_name: string | null
  session: string | null
  homeroom_teacher_name: string | null
  attendance_pct: number | null
  yearly_attendance_pct: number | null
  is_waec_candidate: boolean
  balance_lrd: number
  clearance_status: 'cleared' | 'conditional' | 'hold' | null
  report_card_blocked: boolean
}

export type PortalChildrenResponse = {
  guardian: PortalPreferences
  school: {
    school_name: string
    lrd_per_usd: number
    hold_blocks_portal_report_card: boolean
    academic_year: string | null
    active_marking_period: string | null
  }
  children: PortalChildSummary[]
}

export type PortalWaecReadiness = {
  id: string
  exam_level: string
  exam_level_label: string
  candidate_number: string
  registered_subjects: string[]
  lab_practical_complete: boolean
  mock_avg: number | null
  exam_fee_status: string
  exam_fee_status_label: string
  documents_complete: boolean
  missing_document_label: string
  readiness_status: string
  readiness_status_label: string
  notes: string
}

export type PortalReportCardGate = {
  blocked: boolean
  reason: string
  clearance_status: 'cleared' | 'conditional' | 'hold' | null
  hold_blocks_portal_report_card: boolean
}

export type PortalChildOverview = {
  student: PortalChildSummary
  term_summary: {
    sem1_avg: number | null
    sem2_avg: number | null
    yearly_avg: number | null
    rank: number | null
    standing: string | null
    standing_label: string | null
  } | null
  attendance: {
    attendance_pct: number | null
    yearly_attendance_pct: number | null
    present: number
    late: number
    absent: number
    excused: number
    total: number
  }
  waec: PortalWaecReadiness | null
  report_card: PortalReportCardGate
  bus_assignment: {
    route_code: string
    route_name: string
    stop_name: string
    pickup_time: string | null
    dropoff_time: string | null
    driver_name: string
    driver_phone: string
  } | null
  library: {
    active_loans: number
    overdue_loans: number
  }
  recent_conduct: {
    id: string
    note_type: string
    note_type_label: string
    severity: string
    description: string
    created_at: string
  }[]
  welfare_summary?: ClinicWelfareSnapshot
  recent_clinic_visits?: ClinicVisitRecord[]
  lrd_per_usd: number
}

export type PortalChildAttendance = {
  student: PortalChildSummary
  summary: PortalChildOverview['attendance']
  records: {
    id: string
    date: string
    classroom_name: string
    status: 'Present' | 'Late' | 'Absent' | 'Excused'
    arrival_time: string | null
    remark: string
  }[]
}

export type PortalChildGrades = {
  student: PortalChildSummary
  academic_year: string | null
  pass_threshold: number
  honor_roll_threshold: number
  periods: {
    id: string
    code: string
    label: string
    semester: number
    is_locked: boolean
  }[]
  term_summary: PortalChildOverview['term_summary']
  subjects: {
    subject_id: string
    subject_code: string
    subject_name: string
    teacher_name: string | null
    scores: Record<string, number | null>
    sem1_avg: number | null
    sem2_avg: number | null
    yearly_avg: number | null
    rank: number | null
    standing: string | null
    standing_label: string | null
    remarks: { period: string; remark: string }[]
  }[]
  waec: PortalWaecReadiness | null
  report_card: PortalReportCardGate
}

export type PortalChildFees = {
  student: PortalChildSummary
  lrd_per_usd: number
  summary: {
    total_billed_lrd: number
    total_paid_lrd: number
    total_balance_lrd: number
    total_credit_lrd: number
  }
  clearance: PortalReportCardGate
  invoices: {
    id: string
    invoice_number: string
    academic_year: string
    session: string
    itemized: Record<string, unknown>
    total_lrd: number
    discount_lrd: number
    credit_applied_lrd?: number
    net_total_lrd: number
    paid_lrd: number
    balance_lrd: number
    credit_lrd: number
    status: string
    status_label: string
    due_date: string | null
    scholarships?: {
      id: string
      program_name: string
      program_code: string
      concession_amount_lrd: number
    }[]
    staff_ward?: {
      id: string
      status: string
      status_label: string
      staff_backed: boolean
      discount_amount_lrd: number
      monthly_installment_lrd: number
      total_covered_lrd: number
      settled_via_payroll_lrd: number
      remaining_covered_lrd: number
    } | null
  }[]
  receipts: {
    id: string
    receipt_number: string
    invoice_id: string
    invoice_number: string
    method: string
    method_label: string
    tendered_currency: 'LRD' | 'USD'
    tendered_amount: number
    fx_rate_lrd_per_usd: number
    settled_amount_lrd: number
    status: 'confirmed' | 'voided'
    status_label: string
    reference_number: string
    paid_at: string
    pdf_url: string
  }[]
}

export type PortalChildTimetable = {
  student: PortalChildSummary
  classroom_name: string | null
  session: string | null
  slots: {
    id: string
    day_of_week: number
    day_name: string
    period_number: number
    period_label: string
    time_range: string
    subject_name: string
    subject_code: string
    teacher_name: string
    room_label: string
  }[]
}

export type PortalChildTransport = {
  student: PortalChildSummary
  assignment: {
    id: string
    academic_year: string
    route_code: string
    route_name: string
    campus_name: string
    vehicle_plate: string
    driver_name: string
    driver_phone: string
    conductor_name: string
    conductor_phone: string
    assigned_stop: {
      id: string
      order: number
      stop_name: string
      pickup_time: string | null
      dropoff_time: string | null
    }
    stops: {
      id: string
      order: number
      stop_name: string
      pickup_time: string | null
      dropoff_time: string | null
      is_assigned_stop: boolean
    }[]
  } | null
}

export type PortalChildLibrary = {
  student: PortalChildSummary
  loans: {
    id: string
    book_code: string
    book_title: string
    book_author: string
    shelf_location: string
    issued_at: string
    due_date: string
    returned_at: string | null
    status: 'ISSUED' | 'OVERDUE' | 'RETURNED'
    notes: string
  }[]
  materials: {
    id: string
    title: string
    subject_name: string
    grade_name: string
    department_name: string | null
    original_filename: string
    file_size: number
    created_at: string
  }[]
}

export function fetchPortalChildren() {
  return apiRequest<PortalChildrenResponse>('/portal/parent/children/')
}

export function fetchChildOverview(studentId: string) {
  return apiRequest<PortalChildOverview>(`/portal/parent/children/${studentId}/overview/`)
}

export function fetchChildAttendance(
  studentId: string,
  params: { status?: string; from_date?: string; to_date?: string } = {},
) {
  const qs = new URLSearchParams()
  if (params.status) qs.set('status', params.status)
  if (params.from_date) qs.set('from_date', params.from_date)
  if (params.to_date) qs.set('to_date', params.to_date)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<PortalChildAttendance>(`/portal/parent/children/${studentId}/attendance/${suffix}`)
}

export function fetchChildGrades(studentId: string) {
  return apiRequest<PortalChildGrades>(`/portal/parent/children/${studentId}/grades/`)
}

export function fetchChildFees(studentId: string) {
  return apiRequest<PortalChildFees>(`/portal/parent/children/${studentId}/fees/`)
}

export function fetchChildTimetable(studentId: string) {
  return apiRequest<PortalChildTimetable>(`/portal/parent/children/${studentId}/timetable/`)
}

export function fetchChildTransport(studentId: string) {
  return apiRequest<PortalChildTransport>(`/portal/parent/children/${studentId}/transport/`)
}

export function fetchChildLibrary(studentId: string) {
  return apiRequest<PortalChildLibrary>(`/portal/parent/children/${studentId}/library/`)
}

export function updateParentPreferences(body: {
  sms_consent?: boolean
  email_consent?: boolean
  whatsapp_phone?: string
}) {
  return apiRequest<PortalPreferences>('/portal/parent/preferences/', {
    method: 'PATCH',
    body,
  })
}

export function fetchPortalInquiries(params: {
  status?: string
  category?: string
  search?: string
  page?: number
  page_size?: number
} = {}) {
  const qs = new URLSearchParams()
  if (params.status) qs.set('status', params.status)
  if (params.category) qs.set('category', params.category)
  if (params.search?.trim()) qs.set('search', params.search.trim())
  if (params.page) qs.set('page', String(params.page))
  if (params.page_size) qs.set('page_size', String(params.page_size))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<ParentInquiryListResponse>(`/portal/parent/inquiries/${suffix}`)
}

export function fetchPortalInquiryDetail(id: string) {
  return apiRequest<ParentInquiryRecord>(`/portal/parent/inquiries/${id}/`)
}

export function createPortalInquiry(body: {
  student_id?: string | null
  category: ParentInquiryCategory
  subject: string
  message: string
}) {
  return apiRequest<ParentInquiryRecord>('/portal/parent/inquiries/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function replyToPortalInquiry(id: string, body: string) {
  return apiRequest<ParentInquiryRecord>(`/portal/parent/inquiries/${id}/replies/`, {
    method: 'POST',
    body: { body },
    idempotencyKey: crypto.randomUUID(),
  })
}
