import { apiDownloadBlob, apiRequest, triggerBrowserDownload } from './apiClient.ts'

export type LibraryBookRecord = {
  id: string
  campus_id: string
  campus_name: string
  code: string
  title: string
  author: string
  subject: string
  grade_level_id: string | null
  grade_level_name: string | null
  total_copies: number
  available_copies: number
  issued_copies: number
  overdue_copies: number
  shelf_location: string
  updated_at: string
}

export type LibraryBooksSummary = {
  total_titles: number
  total_copies: number
  available_copies: number
  issued_copies: number
  overdue_loans: number
  total_materials: number
}

export type LibraryBooksResponse = {
  count: number
  next: string | null
  previous: string | null
  results: LibraryBookRecord[]
  summary: LibraryBooksSummary
}

export type LibraryLoanRecord = {
  id: string
  book_id: string
  book_code: string
  book_title: string
  book_author: string
  campus_id: string
  campus_name: string
  borrower_type: 'student' | 'staff'
  borrower_id: string
  borrower_name: string
  borrower_code: string
  borrower_detail: string
  issued_by_id: string
  issued_by_name: string
  issued_at: string
  due_date: string
  returned_at: string | null
  status: 'ISSUED' | 'RETURNED' | 'OVERDUE'
  status_label: string
  days_overdue: number
  notes: string
  borrower_other_overdue_count?: number
  updated_at: string
}

export type LibraryLoansSummary = {
  total: number
  issued: number
  overdue: number
  returned: number
}

export type LibraryLoansResponse = {
  count: number
  next: string | null
  previous: string | null
  results: LibraryLoanRecord[]
  summary: LibraryLoansSummary
}

export type LibraryMaterialRecord = {
  id: string
  title: string
  subject_id: string
  subject_name: string
  subject_code: string
  grade_level_id: string
  grade_level_name: string
  department_id: string | null
  department_name: string | null
  original_filename: string
  file_size: number
  uploaded_by_id: string
  uploaded_by_name: string
  created_at: string
  updated_at: string
}

export type MaterialUploadOptions = {
  can_upload: boolean
  unrestricted: boolean
  subjects: { id: string; code: string; name: string }[]
  grade_levels: { id: string; name: string; is_senior_high: boolean }[]
  departments: { id: string; name: string }[]
  teacher_scopes: {
    subject_id: string
    grade_level_id: string
    department_id: string | null
  }[]
}

export type LibraryMaterialsResponse = {
  count: number
  next: string | null
  previous: string | null
  results: LibraryMaterialRecord[]
  upload_options: MaterialUploadOptions
}

export type BookInput = {
  campus_id: string
  code: string
  title: string
  author?: string
  subject?: string
  grade_level_id?: string | null
  total_copies: number
  available_copies?: number
  shelf_location?: string
}

export type IssueLoanInput = {
  book_id: string
  borrower_type: 'student' | 'staff'
  borrower_id: string
  due_date: string
  notes?: string
}

export function fetchLibraryBooks(filters: {
  search?: string
  campus?: string
  grade_level?: string
  availability?: string
  page?: number
  page_size?: number
} = {}) {
  const params = new URLSearchParams()
  if (filters.search) params.set('search', filters.search)
  if (filters.campus) params.set('campus', filters.campus)
  if (filters.grade_level) params.set('grade_level', filters.grade_level)
  if (filters.availability) params.set('availability', filters.availability)
  if (filters.page) params.set('page', String(filters.page))
  if (filters.page_size) params.set('page_size', String(filters.page_size))
  const qs = params.toString()
  return apiRequest<LibraryBooksResponse>(`/library/books/${qs ? `?${qs}` : ''}`)
}

export function createLibraryBook(body: BookInput) {
  return apiRequest<LibraryBookRecord>('/library/books/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function updateLibraryBook(id: string, body: Partial<BookInput>) {
  return apiRequest<LibraryBookRecord>(`/library/books/${id}/`, {
    method: 'PATCH',
    body,
  })
}

export function deleteLibraryBook(id: string) {
  return apiRequest<void>(`/library/books/${id}/`, {
    method: 'DELETE',
  })
}

export function fetchLibraryLoans(filters: {
  search?: string
  status?: string
  overdue?: boolean
  student?: string
  staff?: string
  book?: string
  campus?: string
  borrower_type?: string
  page?: number
  page_size?: number
} = {}) {
  const params = new URLSearchParams()
  if (filters.search) params.set('search', filters.search)
  if (filters.status) params.set('status', filters.status)
  if (filters.overdue) params.set('overdue', '1')
  if (filters.student) params.set('student', filters.student)
  if (filters.staff) params.set('staff', filters.staff)
  if (filters.book) params.set('book', filters.book)
  if (filters.campus) params.set('campus', filters.campus)
  if (filters.borrower_type) params.set('borrower_type', filters.borrower_type)
  if (filters.page) params.set('page', String(filters.page))
  if (filters.page_size) params.set('page_size', String(filters.page_size))
  const qs = params.toString()
  return apiRequest<LibraryLoansResponse>(`/library/loans/${qs ? `?${qs}` : ''}`)
}

export function issueLibraryLoan(body: IssueLoanInput) {
  return apiRequest<LibraryLoanRecord>('/library/loans/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function returnLibraryLoan(loanId: string) {
  return apiRequest<LibraryLoanRecord>(`/library/loans/${loanId}/return/`, {
    method: 'POST',
    body: {},
    idempotencyKey: crypto.randomUUID(),
  })
}

export function fetchLibraryMaterials(filters: {
  search?: string
  subject?: string
  grade_level?: string
  department?: string
  page?: number
  page_size?: number
} = {}) {
  const params = new URLSearchParams()
  if (filters.search) params.set('search', filters.search)
  if (filters.subject) params.set('subject', filters.subject)
  if (filters.grade_level) params.set('grade_level', filters.grade_level)
  if (filters.department) params.set('department', filters.department)
  if (filters.page) params.set('page', String(filters.page))
  if (filters.page_size) params.set('page_size', String(filters.page_size))
  const qs = params.toString()
  return apiRequest<LibraryMaterialsResponse>(`/library/materials/${qs ? `?${qs}` : ''}`)
}

export function uploadLibraryMaterial(input: {
  title: string
  subject_id: string
  grade_level_id: string
  department_id?: string | null
  pdf_file: File
}) {
  const form = new FormData()
  form.set('title', input.title)
  form.set('subject_id', input.subject_id)
  form.set('grade_level_id', input.grade_level_id)
  if (input.department_id) form.set('department_id', input.department_id)
  form.set('pdf_file', input.pdf_file)
  return apiRequest<LibraryMaterialRecord>('/library/materials/', {
    method: 'POST',
    body: form,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function deleteLibraryMaterial(materialId: string) {
  return apiRequest<void>(`/library/materials/${materialId}/`, {
    method: 'DELETE',
  })
}

export async function viewMaterialPdf(materialId: string, fallbackName: string) {
  const { blob } = await apiDownloadBlob(
    `/library/materials/${materialId}/file/`,
    fallbackName || 'study-material.pdf',
  )
  const pdfBlob =
    blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' })
  const url = URL.createObjectURL(pdfBlob)
  window.open(url, '_blank', 'noopener,noreferrer')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function downloadMaterialPdf(materialId: string, fallbackName: string) {
  const { blob, filename } = await apiDownloadBlob(
    `/library/materials/${materialId}/file/?download=1`,
    fallbackName || 'study-material.pdf',
  )
  triggerBrowserDownload(blob, filename)
}
