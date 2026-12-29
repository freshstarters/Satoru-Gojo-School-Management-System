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
  lrd_per_usd: number
  results: PayrollLineRecord[]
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

export function fetchMyPayslips() {
  return apiRequest<MyPayslipsResponse>('/payroll/my-payslips/')
}

export async function downloadPayslipPdf(lineId: string, fallbackName: string) {
  const { blob, filename } = await apiDownloadBlob(
    `/payroll/lines/${lineId}/payslip.pdf`,
    `${fallbackName}.pdf`,
  )
  triggerBrowserDownload(blob, filename || `${fallbackName}.pdf`)
}
