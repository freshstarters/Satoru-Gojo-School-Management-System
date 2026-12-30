export type OfflinePolicy =
  | { allowed: true; resource: string; resourceKey: string; label: string }
  | { allowed: false; reason: string }

function stripQuery(path: string): string {
  const idx = path.indexOf('?')
  return idx >= 0 ? path.slice(0, idx) : path
}

export function resourceForPath(path: string): string {
  const clean = stripQuery(path).replace(/^\/+/, '')
  if (clean.startsWith('students')) return 'students'
  if (clean.startsWith('admissions')) return 'admissions'
  if (clean.startsWith('attendance')) return 'attendance'
  if (clean.startsWith('grades')) return 'grades'
  if (clean.startsWith('fees/schedules')) return 'fee_schedules'
  if (clean.startsWith('fees/invoices')) return 'invoices'
  if (clean.startsWith('fees/payments')) return 'payments'
  if (clean.startsWith('fees/expenses')) return 'expenses'
  if (clean.startsWith('fees/cashbook')) return 'cashbook'
  if (clean.startsWith('fees/scholarships/programs')) return 'scholarship_programs'
  if (clean.startsWith('fees/scholarships/assignments')) return 'scholarship_assignments'
  if (clean.startsWith('fees/staff-wards/assignments')) return 'staff_wards'
  if (clean.startsWith('fees')) return 'fees'
  if (clean.startsWith('payroll/runs')) return 'payroll_runs'
  if (clean.startsWith('payroll')) return 'payroll'
  if (clean.startsWith('library/books')) return 'library_books'
  if (clean.startsWith('library/loans')) return 'library_loans'
  if (clean.startsWith('library/materials')) return 'library_materials'
  if (clean.startsWith('library')) return 'library'
  if (clean.startsWith('transport/routes')) return 'bus_routes'
  if (clean.startsWith('transport/assignments')) return 'bus_assignments'
  if (clean.startsWith('transport')) return 'transport'
  if (clean.startsWith('announcements')) return 'announcements'
  if (clean.startsWith('inquiries')) return 'inquiries'
  if (clean.startsWith('sms-wallet')) return 'sms_wallet'
  if (clean.startsWith('notifications')) return 'notifications'
  if (clean.startsWith('teachers')) return 'teachers'
  if (clean.startsWith('parents')) return 'parents'
  if (clean.startsWith('classes') || clean.startsWith('classrooms') || clean.startsWith('timetable')) return 'classes'
  if (clean.startsWith('departments')) return 'departments'
  if (clean.startsWith('waec')) return 'waec'
  if (clean.startsWith('dashboard')) return 'dashboard'
  if (clean.startsWith('settings')) return 'settings'
  if (clean.startsWith('campuses')) return 'campuses'
  if (clean.startsWith('academic-years')) return 'academic_years'
  if (clean.startsWith('grade-levels')) return 'grade_levels'
  if (clean.startsWith('portal/parent')) return 'portal_parent'
  if (clean.startsWith('portal/student')) return 'portal_student'
  if (clean.startsWith('audit')) return 'audit'
  return clean.split('/')[0] || 'general'
}

export function resourceKeyForMutation(path: string, body: unknown): string {
  const clean = stripQuery(path)
  const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}

  if (clean === '/attendance/bulk/' && payload.classroom_id && payload.date) {
    return `attendance:${String(payload.classroom_id)}:${String(payload.date)}`
  }
  if (clean === '/grades/sheet/' && payload.classroom_id && payload.subject_id && payload.marking_period_id) {
    return `grades:${String(payload.classroom_id)}:${String(payload.subject_id)}:${String(payload.marking_period_id)}`
  }
  if (clean.startsWith('/fees/payments/') && payload.invoice_id) {
    return `invoice:${String(payload.invoice_id)}`
  }
  const detailMatch = clean.match(/^\/([a-z-]+)\/([a-z0-9-]+)\/?/i)
  if (detailMatch) {
    return `${detailMatch[1]}:${detailMatch[2]}`
  }
  return resourceForPath(clean)
}

export function mutationLabel(method: string, path: string, body: unknown): string {
  const clean = stripQuery(path)
  const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const upper = method.toUpperCase()

  if (clean === '/attendance/bulk/') {
    const count = Array.isArray(payload.records) ? payload.records.length : 0
    return `Attendance roll call (${payload.date ?? 'today'}, ${count} students)`
  }
  if (clean === '/grades/sheet/') {
    const count = Array.isArray(payload.entries) ? payload.entries.length : 0
    return `Grade sheet save (${count} entries)`
  }
  if (clean === '/fees/payments/' && upper === 'POST') {
    const label = payload.method === 'bank_deposit' ? 'Bank deposit' : 'Cash payment'
    return `${label} (${payload.tendered_currency ?? 'LRD'} ${payload.tendered_amount ?? ''})`
  }
  if (/^\/students\/[^/]+\/conduct\/$/.test(clean)) return 'Log student conduct note'
  if (/^\/students\/[^/]+\/welfare\/$/.test(clean)) return 'Update student welfare record'
  if (/^\/students\/[^/]+\/pickups\//.test(clean)) return `${upper === 'DELETE' ? 'Remove' : 'Save'} authorized pickup`
  if (clean === '/students/' && upper === 'POST') return `Enroll student ${String(payload.full_name ?? '')}`.trim()
  if (clean.startsWith('/students/')) return `${upper === 'POST' ? 'Update' : upper} student record`
  if (clean === '/admissions/' && upper === 'POST') return `Add applicant ${String(payload.full_name ?? '')}`.trim()
  if (clean.startsWith('/admissions/')) return 'Update admission applicant'
  if (clean === '/library/loans/' && upper === 'POST') return 'Issue library book loan'
  if (/^\/library\/loans\/[^/]+\/return\/$/.test(clean)) return 'Return library book loan'
  if (clean.startsWith('/library/books/')) return `${upper === 'POST' ? 'Add' : 'Update'} library book`
  if (clean === '/announcements/' && upper === 'POST') return `Draft announcement: ${String(payload.title ?? '').slice(0, 40)}`
  if (clean.startsWith('/announcements/')) return 'Update announcement'
  if (clean.startsWith('/settings/')) return 'Update school settings'
  if (clean.startsWith('/portal/parent/preferences/')) return 'Update portal preferences'
  if (clean.startsWith('/portal/parent/inquiries')) return 'Submit parent inquiry'
  if (clean.startsWith('/inquiries/')) return 'Update parent inquiry'
  if (clean.startsWith('/transport/')) return 'Update bus route / assignment'
  if (clean.startsWith('/waec/')) return 'Update WAEC candidate'
  if (clean.startsWith('/teachers/')) return 'Update staff member'
  if (clean.startsWith('/parents/')) return 'Update guardian record'
  if (clean.startsWith('/classes/') || clean.startsWith('/classrooms/') || clean.startsWith('/timetable/')) {
    return 'Update class / timetable'
  }
  return `${upper} ${clean}`
}

export function classifyOfflineMutation(
  method: string,
  path: string,
  body: unknown,
): OfflinePolicy {
  const clean = stripQuery(path)
  const upper = method.toUpperCase()

  if (clean.startsWith('/auth/')) {
    return {
      allowed: false,
      reason: 'Authentication actions require an active online connection.',
    }
  }
  if (clean.startsWith('/ai/')) {
    return {
      allowed: false,
      reason: 'AI Assist requires an active online connection.',
    }
  }
  if (clean.startsWith('/reports/')) {
    return {
      allowed: false,
      reason: 'Report PDF/CSV generation requires an active online connection.',
    }
  }
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    return {
      allowed: false,
      reason: 'File and photo uploads require an active online connection.',
    }
  }
  if (/^\/fees\/payments\/[^/]+\/void\/$/.test(clean)) {
    return {
      allowed: false,
      reason: 'Voiding a payment receipt requires an active online connection.',
    }
  }
  if (/^\/fees\/expenses\/[^/]+\/void\/$/.test(clean)) {
    return {
      allowed: false,
      reason: 'Voiding a cashbook expense requires an active online connection.',
    }
  }
  if (clean === '/fees/expenses/' && upper === 'POST') {
    return {
      allowed: false,
      reason: 'Recording a cashbook expense requires an active online connection.',
    }
  }
  if (clean === '/fees/cashbook/export.csv') {
    return {
      allowed: false,
      reason: 'Exporting the cashbook CSV requires an active online connection.',
    }
  }
  if (clean.startsWith('/payroll/')) {
    return {
      allowed: false,
      reason: 'Payroll management and pay-run settlement require an active online connection.',
    }
  }
  if (clean.startsWith('/fees/scholarships/') || clean.startsWith('/fees/staff-wards/')) {
    return {
      allowed: false,
      reason: "Scholarship and Teacher's Ward changes require an active online connection.",
    }
  }
  if (/^\/fees\/invoices\/[^/]+\/credit\/$/.test(clean)) {
    return {
      allowed: false,
      reason: 'Applying or refunding overpayment credits requires an active online connection.',
    }
  }
  if (clean === '/fees/payments/' && upper === 'POST') {
    const methodName =
      body && typeof body === 'object' ? String((body as Record<string, unknown>).method ?? '') : ''
    if (methodName === 'lonestar_mtn_momo' || methodName === 'orange_money') {
      return {
        allowed: false,
        reason: 'Live Mobile Money collections (MTN MoMo / Orange Money) require an active online connection.',
      }
    }
  }
  if (clean === '/fees/invoices/generate-batch/') {
    return {
      allowed: false,
      reason: 'Batch invoice generation requires an active online connection.',
    }
  }
  if (/^\/announcements\/[^/]+\/publish\/$/.test(clean)) {
    return {
      allowed: false,
      reason: 'Publishing announcements and sending SMS alerts requires an active online connection.',
    }
  }
  if (clean === '/attendance/alerts/dispatch/') {
    return {
      allowed: false,
      reason: 'Dispatching absence SMS alerts requires an active online connection.',
    }
  }

  return {
    allowed: true,
    resource: resourceForPath(clean),
    resourceKey: resourceKeyForMutation(clean, body),
    label: mutationLabel(upper, clean, body),
  }
}

export const DELTA_COLLECTION_RESOURCES: Record<string, string> = {
  '/students/': 'students',
  '/admissions/': 'admissions',
  '/fees/schedules/': 'fee_schedules',
  '/fees/invoices/': 'invoices',
  '/fees/payments/': 'payments',
  '/fees/expenses/': 'expenses',
  '/fees/scholarships/programs/': 'scholarship_programs',
  '/fees/scholarships/assignments/': 'scholarship_assignments',
  '/fees/staff-wards/assignments/': 'staff_wards',
  '/payroll/runs/': 'payroll_runs',
  '/library/books/': 'library_books',
  '/library/loans/': 'library_loans',
  '/announcements/': 'announcements',
  '/inquiries/': 'inquiries',
  '/transport/routes/': 'bus_routes',
  '/transport/assignments/': 'bus_assignments',
  '/waec/candidates/': 'waec',
}

export function deltaResourceForGet(path: string): string | null {
  const clean = stripQuery(path)
  return DELTA_COLLECTION_RESOURCES[clean] ?? null
}

export function isTempOfflineId(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('offline-')
}

export function createTempOfflineId(): string {
  return `offline-${crypto.randomUUID()}`
}

export function findTempIdInValue(value: unknown): string | null {
  if (isTempOfflineId(value)) return value
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findTempIdInValue(item)
      if (found) return found
    }
    return null
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) {
      const found = findTempIdInValue(item)
      if (found) return found
    }
  }
  return null
}

export function replaceTempIdInValue<T>(value: T, tempId: string, realId: string): T {
  if (value === tempId) return realId as unknown as T
  if (typeof value === 'string' && value.includes(tempId)) {
    return value.split(tempId).join(realId) as unknown as T
  }
  if (Array.isArray(value)) {
    return value.map((item) => replaceTempIdInValue(item, tempId, realId)) as unknown as T
  }
  if (value && typeof value === 'object') {
    const next: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      next[key] = replaceTempIdInValue(item, tempId, realId)
    }
    return next as T
  }
  return value
}
