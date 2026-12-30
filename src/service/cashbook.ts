import { apiDownloadBlob, apiRequest, triggerBrowserDownload } from './apiClient.ts'

export type ExpenseCategory =
  | 'UTILITIES_FUEL'
  | 'SUPPLIES_LAB'
  | 'MAINTENANCE'
  | 'TRANSPORT_FUEL'
  | 'STAFF_PAYROLL'
  | 'ADMIN_MISC'

export type ExpensePaymentMethod =
  | 'cash'
  | 'bank_transfer'
  | 'lonestar_mtn_momo'
  | 'orange_money'
  | 'cheque'
  | 'payroll_disbursement'

export type ExpenseCategoryOption = {
  value: ExpenseCategory
  label: string
  manual: boolean
}

export type ExpenseMethodOption = {
  value: ExpensePaymentMethod
  label: string
}

export type ExpenseEntryRecord = {
  id: string
  campus_id: string | null
  campus_name: string
  academic_year_id: string
  academic_year_label: string
  category: ExpenseCategory
  category_label: string
  description: string
  payee: string
  expense_date: string
  tendered_currency: 'LRD' | 'USD'
  tendered_amount: number
  fx_rate_lrd_per_usd: number
  settled_amount_lrd: number
  payment_method: ExpensePaymentMethod
  payment_method_label: string
  reference_number: string
  payroll_run_id: string | null
  payroll_run_month: string | null
  is_payroll_linked: boolean
  status: 'CONFIRMED' | 'VOIDED'
  status_label: string
  void_reason: string
  voided_by_name: string
  voided_at: string | null
  created_by_name: string
  created_at: string
  updated_at: string
}

export type ExpenseListResponse = {
  lrd_per_usd: number
  academic_year_id: string | null
  academic_year_label: string
  categories: ExpenseCategoryOption[]
  payment_methods: ExpenseMethodOption[]
  count: number
  page: number
  page_size: number
  total_pages: number
  has_next: boolean
  has_previous: boolean
  results: ExpenseEntryRecord[]
}

export type CashbookCategoryBreakdown = {
  category: ExpenseCategory
  category_label: string
  total_lrd: number
  count: number
  share_pct: number
  is_payroll: boolean
}

export type CashbookMonthlyPoint = {
  month: string
  cash_in_lrd: number
  payroll_out_lrd: number
  operational_out_lrd: number
  cash_out_lrd: number
  net_cashflow_lrd: number
}

export type CashbookSummaryResponse = {
  lrd_per_usd: number
  date_from: string | null
  date_to: string | null
  cash_in_lrd: number
  cash_in_count: number
  cash_out_lrd: number
  cash_out_count: number
  payroll_out_lrd: number
  operational_out_lrd: number
  net_cashflow_lrd: number
  payroll_ward_offsets_lrd: number
  payroll_clawbacks_in_lrd?: number
  refunded_credits_lrd: number
  voided_expenses_count: number
  voided_expenses_lrd: number
  category_breakdown: CashbookCategoryBreakdown[]
  monthly_series: CashbookMonthlyPoint[]
}

export type CashbookFilterParams = {
  date_from?: string
  date_to?: string
  month?: string
  campus_id?: string
  academic_year_id?: string
  category?: string
  status?: string
  q?: string
  page?: number
  page_size?: number
  include_voided?: boolean
}

function buildQuery(params: CashbookFilterParams) {
  const qs = new URLSearchParams()
  if (params.date_from) qs.set('date_from', params.date_from)
  if (params.date_to) qs.set('date_to', params.date_to)
  if (params.month) qs.set('month', params.month)
  if (params.campus_id) qs.set('campus_id', params.campus_id)
  if (params.academic_year_id) qs.set('academic_year_id', params.academic_year_id)
  if (params.category) qs.set('category', params.category)
  if (params.status) qs.set('status', params.status)
  if (params.q) qs.set('q', params.q)
  if (params.page) qs.set('page', String(params.page))
  if (params.page_size) qs.set('page_size', String(params.page_size))
  if (params.include_voided) qs.set('include_voided', 'true')
  const str = qs.toString()
  return str ? `?${str}` : ''
}

export function fetchExpenses(params: CashbookFilterParams = {}) {
  return apiRequest<ExpenseListResponse>(`/fees/expenses/${buildQuery(params)}`)
}

export function createExpense(body: {
  campus_id: string | null
  academic_year_id?: string
  category: Exclude<ExpenseCategory, 'STAFF_PAYROLL'>
  description: string
  payee: string
  expense_date: string
  tendered_currency: 'LRD' | 'USD'
  tendered_amount: string
  fx_rate_lrd_per_usd?: number
  payment_method: Exclude<ExpensePaymentMethod, 'payroll_disbursement'>
  reference_number?: string
}) {
  return apiRequest<ExpenseEntryRecord>('/fees/expenses/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function voidExpense(expenseId: string, reason: string) {
  return apiRequest<ExpenseEntryRecord>(`/fees/expenses/${expenseId}/void/`, {
    method: 'POST',
    body: { reason },
    idempotencyKey: crypto.randomUUID(),
  })
}

export function fetchCashbookSummary(params: CashbookFilterParams = {}) {
  return apiRequest<CashbookSummaryResponse>(`/fees/cashbook/summary/${buildQuery(params)}`)
}

export async function downloadCashbookCsv(params: CashbookFilterParams = {}) {
  const { blob, filename } = await apiDownloadBlob(
    `/fees/cashbook/export.csv${buildQuery(params)}`,
    'cashbook-ledger.csv',
  )
  triggerBrowserDownload(blob, filename || 'cashbook-ledger.csv')
}
