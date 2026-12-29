import { apiDownloadBlob, apiRequest, triggerBrowserDownload } from './apiClient.ts'

export type OtherFeeItem = {
  label: string
  amount_lrd: string
}

export type FeeScheduleRecord = {
  id: string
  academic_year_id: string
  academic_year_label: string
  campus_id: string
  campus_name: string
  division_id: string
  division_name: string
  session: 'morning' | 'evening'
  session_label: string
  tuition_lrd: number
  registration_id_lrd: number
  uniform_books_lrd: number
  waec_exam_lrd: number
  pta_activity_lrd: number
  waec_pta_lrd: number
  lab_ict_lrd: number
  medical_lrd: number
  other_fees: OtherFeeItem[]
  total_lrd: number
  is_active: boolean
  updated_at: string
}

export type FeeScheduleListResponse = {
  academic_year_id: string
  academic_year_label: string
  can_write: boolean
  results: FeeScheduleRecord[]
}

export type ExamClearanceDetail = {
  status: 'cleared' | 'conditional' | 'hold'
  status_label: string
  is_manual_override: boolean
  override_reason: string
  override_by_name: string
  expires_at: string | null
  marking_period_id: string | null
  marking_period_code: string | null
}

export type PaymentReceiptRecord = {
  id: string
  receipt_number: string
  invoice_id: string
  invoice_number: string
  student_id: string
  student_code: string
  student_name: string
  campus_name: string
  method: 'cash' | 'bank_deposit' | 'lonestar_mtn_momo' | 'orange_money' | 'payroll_deduction'
  method_label: string
  bank_name: string
  reference_number: string
  tendered_currency: 'LRD' | 'USD'
  tendered_amount: number | null
  fx_rate_lrd_per_usd: number
  settled_amount_lrd: number | null
  status: 'confirmed' | 'voided'
  status_label: string
  notes: string
  recorded_by_name: string
  void_reason: string
  voided_by_name: string
  voided_at: string | null
  paid_at: string
  created_at: string
}

export type CreditEventRecord = {
  id: string
  kind: 'carry_forward' | 'refund'
  kind_label: string
  amount_lrd: number
  source_invoice_id: string
  source_invoice_number: string
  target_invoice_id: string | null
  target_invoice_number: string | null
  refund_method: string
  notes: string
  recorded_by_name: string
  created_at: string
}

export type StudentInvoiceRecord = {
  id: string
  invoice_number: string
  student_id: string
  student_code: string
  student_name: string
  campus_id: string
  campus_name: string
  classroom_id: string | null
  classroom_name: string | null
  grade_name: string | null
  division_name: string | null
  session: string
  session_label: string
  academic_year_id: string
  academic_year_label: string
  fee_schedule_id: string | null
  itemized: Record<string, string | OtherFeeItem[]>
  total_lrd: number | null
  manual_discount_lrd?: number | null
  discount_lrd: number | null
  discount_reason: string
  net_total_lrd: number | null
  paid_lrd: number | null
  credit_applied_lrd?: number | null
  balance_lrd: number | null
  credit_lrd: number | null
  payment_progress_pct: number
  status: 'open' | 'partial' | 'overdue' | 'paid' | 'waived' | 'void'
  status_label: string
  due_date: string | null
  fx_rate_snapshot: number | null
  exam_clearance: 'cleared' | 'conditional' | 'hold'
  exam_clearance_detail: ExamClearanceDetail
  is_staff_ward_protected?: boolean
  scholarships?: {
    id: string
    program_name: string
    program_code: string
    computed_amount_lrd: number
    status: string
  }[]
  staff_ward?: {
    id: string
    staff_id: string
    staff_name: string
    discount_amount_lrd: number
    monthly_installment_lrd: number
    status: string
    status_label: string
  } | null
  receipts?: PaymentReceiptRecord[]
  credit_events?: CreditEventRecord[]
  created_at: string
  updated_at: string
}

export type InvoiceSummary = {
  financial_masked: boolean
  total_billed_lrd: number | null
  total_collected_lrd: number | null
  total_outstanding_lrd: number | null
  total_waived_lrd?: number | null
  total_credit_lrd?: number | null
  total_refunded_lrd?: number | null
  cleared_count: number
  total_students_count: number
}

export type InvoiceListResponse = {
  academic_year_id: string
  academic_year_label: string
  lrd_per_usd: number
  can_write: boolean
  can_void?: boolean
  financial_masked: boolean
  summary: InvoiceSummary
  count: number
  page?: number
  page_size?: number
  total_pages?: number
  has_next?: boolean
  has_previous?: boolean
  results: StudentInvoiceRecord[]
}

export type PaymentListResponse = {
  academic_year_id: string
  can_write: boolean
  can_void?: boolean
  count: number
  page?: number
  page_size?: number
  total_pages?: number
  has_next?: boolean
  has_previous?: boolean
  results: PaymentReceiptRecord[]
}

function key() {
  return crypto.randomUUID()
}

export function fetchFeeSchedules(params: {
  academic_year_id?: string
  campus_id?: string
  division_id?: string
  session?: string
  is_active?: string
} = {}) {
  const q = new URLSearchParams()
  if (params.academic_year_id) q.set('academic_year_id', params.academic_year_id)
  if (params.campus_id) q.set('campus_id', params.campus_id)
  if (params.division_id) q.set('division_id', params.division_id)
  if (params.session) q.set('session', params.session)
  if (params.is_active) q.set('is_active', params.is_active)
  const suffix = q.toString() ? `?${q.toString()}` : ''
  return apiRequest<FeeScheduleListResponse>(`/fees/schedules/${suffix}`)
}

export function createFeeSchedule(
  body: {
    academic_year_id?: string
    campus_id: string
    division_id: string
    session: 'morning' | 'evening'
    tuition_lrd: string | number
    registration_id_lrd: string | number
    uniform_books_lrd: string | number
    waec_exam_lrd: string | number
    pta_activity_lrd: string | number
    lab_ict_lrd: string | number
    medical_lrd: string | number
    other_fees?: OtherFeeItem[]
    is_active?: boolean
  },
  idempotencyKey = key(),
) {
  return apiRequest<FeeScheduleRecord>('/fees/schedules/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function updateFeeSchedule(
  id: string,
  body: Partial<{
    tuition_lrd: string | number
    registration_id_lrd: string | number
    uniform_books_lrd: string | number
    waec_exam_lrd: string | number
    pta_activity_lrd: string | number
    lab_ict_lrd: string | number
    medical_lrd: string | number
    other_fees: OtherFeeItem[]
    is_active: boolean
  }>,
  idempotencyKey = key(),
) {
  return apiRequest<FeeScheduleRecord>(`/fees/schedules/${id}/`, {
    method: 'PATCH',
    body,
    idempotencyKey,
  })
}

export function deleteFeeSchedule(id: string, idempotencyKey = key()) {
  return apiRequest<{ deleted?: boolean; deactivated?: boolean }>(`/fees/schedules/${id}/`, {
    method: 'DELETE',
    idempotencyKey,
  })
}

export function fetchInvoices(params: {
  academic_year_id?: string
  student_id?: string
  campus_id?: string
  session?: string
  status?: string
  clearance?: string
  q?: string
  page?: number
  page_size?: number
} = {}) {
  const q = new URLSearchParams()
  if (params.academic_year_id) q.set('academic_year_id', params.academic_year_id)
  if (params.student_id) q.set('student_id', params.student_id)
  if (params.campus_id) q.set('campus_id', params.campus_id)
  if (params.session) q.set('session', params.session)
  if (params.status) q.set('status', params.status)
  if (params.clearance) q.set('clearance', params.clearance)
  if (params.q) q.set('q', params.q)
  if (params.page) q.set('page', String(params.page))
  if (params.page_size) q.set('page_size', String(params.page_size))
  const suffix = q.toString() ? `?${q.toString()}` : ''
  return apiRequest<InvoiceListResponse>(`/fees/invoices/${suffix}`)
}

export function applyOrRefundCredit(
  invoiceId: string,
  body: {
    kind: 'carry_forward' | 'refund'
    amount_lrd: string | number
    target_invoice_id?: string
    refund_method?: string
    notes?: string
  },
  idempotencyKey = key(),
) {
  return apiRequest<CreditEventRecord>(`/fees/invoices/${invoiceId}/credit/`, {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function fetchInvoiceDetail(id: string) {
  return apiRequest<StudentInvoiceRecord>(`/fees/invoices/${id}/`)
}

export function updateInvoice(
  id: string,
  body: {
    discount_lrd?: string | number
    discount_reason?: string
    status?: 'waived' | 'void'
    due_date?: string | null
  },
  idempotencyKey = key(),
) {
  return apiRequest<StudentInvoiceRecord>(`/fees/invoices/${id}/`, {
    method: 'PATCH',
    body,
    idempotencyKey,
  })
}

export function generateBatchInvoices(
  body: {
    academic_year_id?: string
    campus_id?: string
    session?: string
    due_date?: string | null
  },
  idempotencyKey = key(),
) {
  return apiRequest<{
    academic_year_id: string
    academic_year_label: string
    created: number
    skipped_existing: number
    skipped_no_schedule: number
  }>('/fees/invoices/generate-batch/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function fetchPayments(params: {
  academic_year_id?: string
  status?: string
  method?: string
  currency?: string
  q?: string
  page?: number
  page_size?: number
} = {}) {
  const q = new URLSearchParams()
  if (params.academic_year_id) q.set('academic_year_id', params.academic_year_id)
  if (params.status) q.set('status', params.status)
  if (params.method) q.set('method', params.method)
  if (params.currency) q.set('currency', params.currency)
  if (params.q) q.set('q', params.q)
  if (params.page) q.set('page', String(params.page))
  if (params.page_size) q.set('page_size', String(params.page_size))
  const suffix = q.toString() ? `?${q.toString()}` : ''
  return apiRequest<PaymentListResponse>(`/fees/payments/${suffix}`)
}

export function recordPayment(
  body: {
    invoice_id: string
    method: 'cash' | 'bank_deposit' | 'lonestar_mtn_momo' | 'orange_money' | 'payroll_deduction'
    bank_name?: string
    reference_number?: string
    tendered_currency: 'LRD' | 'USD'
    tendered_amount: string | number
    fx_rate_lrd_per_usd?: string | number
    allow_overpayment?: boolean
    paid_at?: string
    notes?: string
  },
  idempotencyKey = key(),
) {
  return apiRequest<PaymentReceiptRecord>('/fees/payments/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function voidPaymentReceipt(
  receiptId: string,
  reason: string,
  idempotencyKey = key(),
) {
  return apiRequest<PaymentReceiptRecord>(`/fees/payments/${receiptId}/void/`, {
    method: 'POST',
    body: { reason },
    idempotencyKey,
  })
}

export function overrideExamClearance(
  body: {
    student_id: string
    marking_period_id?: string
    status: 'cleared' | 'conditional' | 'hold' | 'auto'
    reason?: string
    expires_at?: string | null
  },
  idempotencyKey = key(),
) {
  return apiRequest<ExamClearanceDetail>('/fees/clearance/override/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export async function downloadReceiptPdf(receiptId: string, fallbackName = 'receipt.pdf') {
  const { blob, filename } = await apiDownloadBlob(
    `/fees/receipts/${receiptId}.pdf`,
    fallbackName,
  )
  triggerBrowserDownload(blob, filename)
}

export type ConcessionType = 'FIXED_LRD' | 'PERCENT_TUITION' | 'PERCENT_TOTAL'

export type ScholarshipProgramRecord = {
  id: string
  name: string
  code: string
  concession_type: ConcessionType
  concession_type_label: string
  value: number
  is_active: boolean
  active_assignments_count?: number | null
  created_at: string
  updated_at: string
}

export type StudentScholarshipRecord = {
  id: string
  student_id: string
  student_code: string
  student_name: string
  campus_id: string
  campus_name: string
  academic_year_id: string
  academic_year_label: string
  invoice_id: string | null
  invoice_number: string | null
  program_id: string
  program_name: string
  program_code: string
  concession_type: ConcessionType
  concession_type_label: string
  custom_amount_lrd: number | null
  computed_amount_lrd: number | null
  reason: string
  status: 'ACTIVE' | 'REVOKED'
  status_label: string
  approved_by_name: string
  revoked_by_name: string
  revoked_reason: string
  revoked_at: string | null
  created_at: string
  updated_at: string
}

export type StaffWardPolicyRecord = {
  id: string
  max_wards_per_staff: number
  max_salary_deduction_pct: number
  ward_discount_pct: number
  discount_scope: 'TUITION_ONLY' | 'TOTAL_FEES'
  discount_scope_label: string
  auto_clear_exams: boolean
  installment_months: number
  can_write?: boolean
  updated_at: string
}

export type StaffWardAssignmentRecord = {
  id: string
  staff_id: string
  staff_code: string
  staff_name: string
  staff_role_label: string
  staff_employment_status: string
  student_id: string
  student_code: string
  student_name: string
  campus_id: string
  campus_name: string
  academic_year_id: string
  academic_year_label: string
  invoice_id: string | null
  invoice_number: string | null
  invoice_balance_lrd: number | null
  discount_amount_lrd: number | null
  monthly_installment_lrd: number | null
  total_covered_lrd: number | null
  settled_via_payroll_lrd: number | null
  remaining_covered_lrd: number | null
  status: 'ACTIVE' | 'STAFF_INACTIVE_REVIEW' | 'COMPLETED' | 'REVOKED'
  status_label: string
  notes: string
  approved_by_name: string
  revoked_by_name: string
  revoked_reason: string
  revoked_at: string | null
  created_at: string
  updated_at: string
}

export type StaffWardCapSummaryRecord = {
  staff_id: string
  staff_name: string
  staff_code: string
  employment_status: string
  has_compensation: boolean
  base_salary_lrd: number
  max_salary_deduction_pct: number
  max_monthly_deduction_lrd: number
  current_monthly_deduction_lrd: number
  remaining_monthly_capacity_lrd: number
  usage_pct: number
  active_ward_count: number
  max_wards_per_staff: number
}

export function fetchScholarshipPrograms(params: { q?: string; is_active?: string } = {}) {
  const q = new URLSearchParams()
  if (params.q) q.set('q', params.q)
  if (params.is_active) q.set('is_active', params.is_active)
  const suffix = q.toString() ? `?${q.toString()}` : ''
  return apiRequest<{ can_write: boolean; results: ScholarshipProgramRecord[] }>(
    `/fees/scholarships/programs/${suffix}`,
  )
}

export function createScholarshipProgram(
  body: {
    name: string
    code: string
    concession_type: ConcessionType
    value: string | number
    is_active?: boolean
  },
  idempotencyKey = key(),
) {
  return apiRequest<ScholarshipProgramRecord>('/fees/scholarships/programs/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function updateScholarshipProgram(
  id: string,
  body: Partial<{
    name: string
    code: string
    concession_type: ConcessionType
    value: string | number
    is_active: boolean
  }>,
  idempotencyKey = key(),
) {
  return apiRequest<ScholarshipProgramRecord>(`/fees/scholarships/programs/${id}/`, {
    method: 'PATCH',
    body,
    idempotencyKey,
  })
}

export function deleteScholarshipProgram(id: string, idempotencyKey = key()) {
  return apiRequest<{ deleted?: boolean; deactivated?: boolean }>(
    `/fees/scholarships/programs/${id}/`,
    { method: 'DELETE', idempotencyKey },
  )
}

export function fetchStudentScholarships(params: {
  academic_year_id?: string
  student_id?: string
  status?: string
  q?: string
} = {}) {
  const q = new URLSearchParams()
  if (params.academic_year_id) q.set('academic_year_id', params.academic_year_id)
  if (params.student_id) q.set('student_id', params.student_id)
  if (params.status) q.set('status', params.status)
  if (params.q) q.set('q', params.q)
  const suffix = q.toString() ? `?${q.toString()}` : ''
  return apiRequest<{
    academic_year_id: string
    academic_year_label: string
    can_write: boolean
    financial_masked: boolean
    results: StudentScholarshipRecord[]
  }>(`/fees/scholarships/assignments/${suffix}`)
}

export function grantStudentScholarship(
  body: {
    student_id: string
    program_id: string
    academic_year_id?: string
    invoice_id?: string
    custom_amount_lrd?: string | number
    reason: string
  },
  idempotencyKey = key(),
) {
  return apiRequest<StudentScholarshipRecord>('/fees/scholarships/assignments/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function revokeStudentScholarship(
  id: string,
  reason: string,
  idempotencyKey = key(),
) {
  return apiRequest<StudentScholarshipRecord>(`/fees/scholarships/assignments/${id}/revoke/`, {
    method: 'POST',
    body: { reason },
    idempotencyKey,
  })
}

export function fetchStaffWardPolicy() {
  return apiRequest<StaffWardPolicyRecord>('/fees/staff-wards/policy/')
}

export function updateStaffWardPolicy(
  body: Partial<{
    max_wards_per_staff: number
    max_salary_deduction_pct: number | string
    ward_discount_pct: number | string
    discount_scope: 'TUITION_ONLY' | 'TOTAL_FEES'
    auto_clear_exams: boolean
    installment_months: number
  }>,
  idempotencyKey = key(),
) {
  return apiRequest<StaffWardPolicyRecord>('/fees/staff-wards/policy/', {
    method: 'PATCH',
    body,
    idempotencyKey,
  })
}

export function fetchStaffWardAssignments(params: {
  academic_year_id?: string
  staff_id?: string
  student_id?: string
  status?: string
  q?: string
} = {}) {
  const q = new URLSearchParams()
  if (params.academic_year_id) q.set('academic_year_id', params.academic_year_id)
  if (params.staff_id) q.set('staff_id', params.staff_id)
  if (params.student_id) q.set('student_id', params.student_id)
  if (params.status) q.set('status', params.status)
  if (params.q) q.set('q', params.q)
  const suffix = q.toString() ? `?${q.toString()}` : ''
  return apiRequest<{
    academic_year_id: string
    academic_year_label: string
    can_write: boolean
    financial_masked: boolean
    policy: StaffWardPolicyRecord
    results: StaffWardAssignmentRecord[]
    staff_summaries: StaffWardCapSummaryRecord[]
  }>(`/fees/staff-wards/assignments/${suffix}`)
}

export function createStaffWardAssignment(
  body: {
    staff_id: string
    student_id: string
    academic_year_id?: string
    invoice_id?: string
    monthly_installment_lrd?: string | number
    notes?: string
  },
  idempotencyKey = key(),
) {
  return apiRequest<StaffWardAssignmentRecord>('/fees/staff-wards/assignments/', {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function resolveStaffWardAssignment(
  id: string,
  body: {
    action: 'transition_guardian' | 'final_pay' | 'reactivate'
    reason?: string
    keep_discount?: boolean
    settlement_amount_lrd?: string | number
  },
  idempotencyKey = key(),
) {
  return apiRequest<StaffWardAssignmentRecord>(`/fees/staff-wards/assignments/${id}/resolve/`, {
    method: 'POST',
    body,
    idempotencyKey,
  })
}

export function upsertStaffCompensation(
  staffId: string,
  body: { base_salary_lrd: string | number; academic_year_id?: string },
  idempotencyKey = key(),
) {
  return apiRequest<StaffWardCapSummaryRecord>(`/fees/staff-wards/compensation/${staffId}/`, {
    method: 'PATCH',
    body,
    idempotencyKey,
  })
}
