import { apiDownloadBlob, apiRequest, triggerBrowserDownload } from './apiClient.ts'

export type PayrollPaymentMethod =
  | ''
  | 'bank_transfer'
  | 'cash'
  | 'lonestar_mtn_momo'
  | 'orange_money'
  | 'cheque'

export type PayrollMethodOption = {
  value: PayrollPaymentMethod
  label: string
}

export type StaffCompensationSummary = {
  id: string
  base_salary_lrd: number
  allowances_lrd: number
  gross_pay_lrd: number
  flat_lra_tax_lrd: number
  flat_nasscorp_lrd: number
  estimated_net_pay_lrd: number
  payment_method: PayrollPaymentMethod
  payment_method_label: string
  account_reference: string
  effective_date: string | null
  updated_at: string
}

export type PayrollCompensationRow = {
  staff_id: string
  staff_code: string
  full_name: string
  role: string
  role_label: string
  job_title: string
  campus_id: string | null
  campus_name: string
  employment_status: string
  employment_status_label: string
  has_compensation: boolean
  base_salary_lrd: number
  allowances_lrd: number
  gross_pay_lrd: number
  flat_lra_tax_lrd: number
  flat_nasscorp_lrd: number
  active_ward_deduction_lrd: number
  estimated_net_pay_lrd: number
  payment_method: PayrollPaymentMethod
  payment_method_label: string
  account_reference: string
  effective_date: string | null
  updated_at: string | null
}

export type PayrollCompensationListResponse = {
  academic_year_id: string
  academic_year_label: string
  lrd_per_usd: number
  payment_methods: PayrollMethodOption[]
  results: PayrollCompensationRow[]
}

export type WardDeductionBreakdownItem = {
  assignment_id: string
  student_id: string
  student_code: string
  student_name: string
  invoice_id: string
  invoice_number: string
  planned_amount_lrd: number
  amount_lrd: number
  receipt_id: string | null
  receipt_number: string | null
}

export type PayrollLineRecord = {
  id: string
  payroll_run_id: string
  pay_month: string
  run_status: 'DRAFT' | 'APPROVED' | 'PAID'
  campus_name: string
  staff_id: string
  staff_code: string
  staff_name: string
  staff_role_label: string
  staff_employment_status: string
  base_salary_lrd: number
  allowances_lrd: number
  gross_pay_lrd: number
  ward_deduction_lrd: number
  ward_deduction_capped: boolean
  ward_deduction_breakdown: WardDeductionBreakdownItem[]
  custom_deductions_lrd: number
  custom_deduction_note: string
  flat_lra_tax_lrd: number
  flat_nasscorp_lrd: number
  adjustment_net_lrd?: number
  adjustment_breakdown?: {
    adjustment_id: string
    adjustment_type: 'PAYOUT' | 'CLAWBACK'
    amount_lrd: number
    signed_amount_lrd: number
    reason: string
    effective_date: string
  }[]
  total_deductions_lrd: number
  net_pay_lrd: number
  net_pay_usd: number | null
  payment_method: PayrollPaymentMethod
  payment_method_label: string
  account_reference: string
  status: 'DRAFT' | 'APPROVED' | 'PAID'
  status_label: string
  paid_at: string | null
  updated_at: string
}

export type SkippedUnconfiguredStaff = {
  staff_id: string
  staff_code: string
  full_name: string
  role_label: string
}

export type SkippedAdjustmentWarning = {
  adjustment_id: string
  staff_id: string
  staff_code: string
  staff_name: string
  adjustment_type: 'PAYOUT' | 'CLAWBACK'
  amount_lrd: number
  available_net_lrd: number
  reason: string
}

export type PayrollAdjustmentType = 'PAYOUT' | 'CLAWBACK'
export type PayrollAdjustmentMode = 'OFF_CYCLE' | 'NEXT_DRAFT_RUN'
export type PayrollAdjustmentStatus = 'PENDING' | 'APPLIED' | 'PAID_OFF_CYCLE' | 'VOIDED'

export type PayrollAdjustmentRecord = {
  id: string
  staff_id: string
  staff_code: string
  staff_name: string
  campus_id: string | null
  campus_name: string
  academic_year_id: string
  academic_year_label: string
  source_payroll_run_id: string | null
  source_pay_month: string | null
  source_payroll_line_id: string | null
  adjustment_type: PayrollAdjustmentType
  adjustment_type_label: string
  settlement_mode: PayrollAdjustmentMode
  settlement_mode_label: string
  amount_lrd: number
  signed_amount_lrd: number
  amount_usd: number | null
  reason: string
  effective_date: string
  payment_method: PayrollPaymentMethod
  payment_method_label: string
  reference_number: string
  status: PayrollAdjustmentStatus
  status_label: string
  applied_payroll_run_id: string | null
  applied_pay_month: string | null
  applied_payroll_line_id: string | null
  cashbook_expense_id: string | null
  created_by_name: string
  void_reason: string
  voided_by_name: string
  voided_at: string | null
  created_at: string
}

export type PayrollAdjustmentListResponse = {
  lrd_per_usd: number
  pending_count: number
  results: PayrollAdjustmentRecord[]
}

export type StaffCompensationHistoryEntry = {
  id: string
  staff_id: string
  effective_date: string
  base_salary_lrd: number
  allowances_lrd: number
  gross_pay_lrd: number
  flat_lra_tax_lrd: number
  flat_nasscorp_lrd: number
  estimated_net_pay_lrd: number
  payment_method: PayrollPaymentMethod
  payment_method_label: string
  account_reference: string
  change_reason: string
  changed_by_name: string
  created_at: string
}

export type StaffCompensationHistoryResponse = {
  staff_id: string
  staff_code: string
  full_name: string
  results: StaffCompensationHistoryEntry[]
}

export type OwnWardRecord = {
  id: string
  student_id: string
  student_code: string
  student_name: string
  academic_year_label: string
  invoice_number: string
  invoice_balance_lrd: number
  discount_amount_lrd: number
  monthly_installment_lrd: number
  total_covered_lrd: number
  settled_via_payroll_lrd: number
  remaining_covered_lrd: number
  status: string
  status_label: string
}

export type OwnWardsSummary = {
  active_count: number
  total_monthly_installment_lrd: number
  total_settled_lrd: number
  total_remaining_lrd: number
}

export type PayrollRunRecord = {
  id: string
  campus_id: string | null
  campus_name: string
  academic_year_id: string
  academic_year_label: string
  pay_month: string
  status: 'DRAFT' | 'APPROVED' | 'PAID'
  status_label: string
  total_gross_lrd: number
  total_deductions_lrd: number
  total_net_lrd: number
  line_count: number
  notes: string
  created_by_name: string
  approved_by_name: string
  approved_at: string | null
  paid_by_name: string
  paid_at: string | null
  created_at: string
  updated_at: string
  lines?: PayrollLineRecord[]
  has_inactive_staff?: boolean
  skipped_unconfigured_staff?: SkippedUnconfiguredStaff[]
  skipped_adjustments?: SkippedAdjustmentWarning[]
}

export type PayrollRunListResponse = {
  lrd_per_usd: number
  academic_year_id: string | null
  academic_year_label: string
  results: PayrollRunRecord[]
}

export type PayrollRunDetailResponse = {
  lrd_per_usd: number
  run: PayrollRunRecord
}

export type MyPayslipsResponse = {
  has_staff_profile: boolean
  staff_id?: string
  academic_year_label?: string
  lrd_per_usd: number
  count: number
  page: number
  page_size: number
  total_pages: number
  has_next: boolean
  has_previous: boolean
  results: PayrollLineRecord[]
  own_wards: OwnWardRecord[]
  own_wards_summary: OwnWardsSummary
  off_cycle_adjustments: PayrollAdjustmentRecord[]
}

export function fetchPayrollCompensations(params: {
  campus_id?: string
  employment_status?: string
  q?: string
} = {}) {
  const qs = new URLSearchParams()
  if (params.campus_id) qs.set('campus_id', params.campus_id)
  if (params.employment_status) qs.set('employment_status', params.employment_status)
  if (params.q) qs.set('q', params.q)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<PayrollCompensationListResponse>(`/payroll/compensation/${suffix}`)
}

export function updatePayrollCompensation(
  staffId: string,
  body: {
    base_salary_lrd: string
    allowances_lrd?: string
    flat_lra_tax_lrd?: string
    flat_nasscorp_lrd?: string
    payment_method?: PayrollPaymentMethod
    account_reference?: string
    effective_date?: string | null
    change_reason?: string
  },
) {
  return apiRequest<{
    staff_id: string
    staff_code: string
    full_name: string
    compensation: StaffCompensationSummary
  }>(`/payroll/compensation/${staffId}/`, {
    method: 'PATCH',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function fetchPayrollRuns(params: {
  campus_id?: string
  status?: string
  pay_month?: string
} = {}) {
  const qs = new URLSearchParams()
  if (params.campus_id) qs.set('campus_id', params.campus_id)
  if (params.status) qs.set('status', params.status)
  if (params.pay_month) qs.set('pay_month', params.pay_month)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<PayrollRunListResponse>(`/payroll/runs/${suffix}`)
}

export function fetchPayrollRun(runId: string) {
  return apiRequest<PayrollRunDetailResponse>(`/payroll/runs/${runId}/`)
}

export function createPayrollRun(body: {
  campus_id: string | null
  pay_month: string
  notes?: string
}) {
  return apiRequest<PayrollRunRecord>('/payroll/runs/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function deletePayrollRun(runId: string) {
  return apiRequest<{ deleted: boolean }>(`/payroll/runs/${runId}/`, {
    method: 'DELETE',
    idempotencyKey: crypto.randomUUID(),
  })
}

export function updatePayrollLine(
  runId: string,
  lineId: string,
  body: {
    allowances_lrd?: string
    custom_deductions_lrd?: string
    custom_deduction_note?: string
    flat_lra_tax_lrd?: string
    flat_nasscorp_lrd?: string
  },
) {
  return apiRequest<{ line: PayrollLineRecord; run: PayrollRunRecord }>(
    `/payroll/runs/${runId}/lines/${lineId}/`,
    {
      method: 'PATCH',
      body,
      idempotencyKey: crypto.randomUUID(),
    },
  )
}

export function deletePayrollLine(runId: string, lineId: string) {
  return apiRequest<PayrollRunRecord>(`/payroll/runs/${runId}/lines/${lineId}/`, {
    method: 'DELETE',
    idempotencyKey: crypto.randomUUID(),
  })
}

export function approvePayrollRun(runId: string) {
  return apiRequest<PayrollRunRecord>(`/payroll/runs/${runId}/approve/`, {
    method: 'POST',
    body: {},
    idempotencyKey: crypto.randomUUID(),
  })
}

export function reopenPayrollRun(runId: string) {
  return apiRequest<PayrollRunRecord>(`/payroll/runs/${runId}/reopen/`, {
    method: 'POST',
    body: {},
    idempotencyKey: crypto.randomUUID(),
  })
}

export function markPayrollRunPaid(runId: string) {
  return apiRequest<PayrollRunRecord>(`/payroll/runs/${runId}/mark-paid/`, {
    method: 'POST',
    body: {},
    idempotencyKey: crypto.randomUUID(),
  })
}

export function fetchMyPayslips(params: { page?: number; page_size?: number; show_all?: boolean } = {}) {
  const qs = new URLSearchParams()
  if (params.show_all) qs.set('show_all', 'true')
  else {
    if (params.page) qs.set('page', String(params.page))
    if (params.page_size) qs.set('page_size', String(params.page_size))
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<MyPayslipsResponse>(`/payroll/my-payslips/${suffix}`)
}

export function fetchCompensationHistory(staffId: string) {
  return apiRequest<StaffCompensationHistoryResponse>(`/payroll/compensation/${staffId}/history/`)
}

export function fetchPayrollAdjustments(params: {
  staff_id?: string
  campus_id?: string
  status?: string
  adjustment_type?: string
  settlement_mode?: string
  source_payroll_run_id?: string
  q?: string
} = {}) {
  const qs = new URLSearchParams()
  if (params.staff_id) qs.set('staff_id', params.staff_id)
  if (params.campus_id) qs.set('campus_id', params.campus_id)
  if (params.status) qs.set('status', params.status)
  if (params.adjustment_type) qs.set('adjustment_type', params.adjustment_type)
  if (params.settlement_mode) qs.set('settlement_mode', params.settlement_mode)
  if (params.source_payroll_run_id) qs.set('source_payroll_run_id', params.source_payroll_run_id)
  if (params.q) qs.set('q', params.q)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<PayrollAdjustmentListResponse>(`/payroll/adjustments/${suffix}`)
}

export function createPayrollAdjustment(body: {
  staff_id: string
  adjustment_type: PayrollAdjustmentType
  settlement_mode: PayrollAdjustmentMode
  amount_lrd: string
  reason: string
  effective_date?: string
  payment_method?: PayrollPaymentMethod
  reference_number?: string
  source_payroll_run_id?: string
  source_payroll_line_id?: string
  target_payroll_run_id?: string
}) {
  return apiRequest<PayrollAdjustmentRecord>('/payroll/adjustments/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function voidPayrollAdjustment(adjustmentId: string, reason: string) {
  return apiRequest<PayrollAdjustmentRecord>(`/payroll/adjustments/${adjustmentId}/void/`, {
    method: 'POST',
    body: { reason },
    idempotencyKey: crypto.randomUUID(),
  })
}

export async function downloadPayslipPdf(lineId: string, fallbackName: string) {
  const { blob, filename } = await apiDownloadBlob(
    `/payroll/lines/${lineId}/payslip.pdf`,
    `${fallbackName}.pdf`,
  )
  triggerBrowserDownload(blob, filename || `${fallbackName}.pdf`)
}
