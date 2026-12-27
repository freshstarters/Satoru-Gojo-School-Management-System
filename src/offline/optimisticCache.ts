import {
  readCachedResponse,
  readResponsesByResource,
  upsertCollectionRecords,
  writeCachedResponse,
} from './db.ts'
import { resourceForPath } from './guardrails.ts'

function stripQuery(path: string): string {
  const idx = path.indexOf('?')
  return idx >= 0 ? path.slice(0, idx) : path
}

function nowIso() {
  return new Date().toISOString()
}

export async function applyOptimisticOfflineMutation(
  method: string,
  path: string,
  body: unknown,
  tempId?: string | null,
): Promise<unknown> {
  const clean = stripQuery(path)
  const upper = method.toUpperCase()
  const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}

  if (clean === '/attendance/bulk/' && upper === 'POST') {
    return optimisticAttendanceBulk(payload)
  }
  if (clean === '/grades/sheet/' && upper === 'POST') {
    return optimisticGradeSheet(payload)
  }
  if (clean === '/fees/payments/' && upper === 'POST') {
    return optimisticCashOrBankPayment(payload, tempId)
  }
  if (clean === '/students/' && upper === 'POST') {
    return optimisticListCreate('students', payload, tempId, {
      student_code: 'PENDING',
      status: 'active',
      status_label: 'Active',
      _offlinePending: true,
    })
  }
  if (clean === '/admissions/' && upper === 'POST') {
    return optimisticListCreate('admissions', payload, tempId, {
      applicant_code: 'PENDING',
      stage: 'inquiry',
      stage_label: 'Inquiry',
      _offlinePending: true,
    })
  }
  if (clean === '/library/books/' && upper === 'POST') {
    return optimisticListCreate('library_books', payload, tempId, {
      available_copies: Number(payload.total_copies ?? 1),
      _offlinePending: true,
    })
  }
  if (clean === '/announcements/' && upper === 'POST') {
    return optimisticListCreate('announcements', payload, tempId, {
      status: 'draft',
      status_label: 'Draft',
      _offlinePending: true,
    })
  }
  if (/^\/students\/[^/]+\/conduct\/$/.test(clean) && upper === 'POST') {
    return optimisticConductCreate(clean, payload, tempId)
  }

  return {
    id: tempId ?? undefined,
    ...payload,
    updated_at: nowIso(),
    _offlinePending: true,
  }
}

async function optimisticAttendanceBulk(payload: Record<string, unknown>) {
  const classroomId = String(payload.classroom_id ?? '')
  const date = String(payload.date ?? '')
  const records = Array.isArray(payload.records)
    ? (payload.records as Array<Record<string, unknown>>)
    : []

  const counters = { Present: 0, Late: 0, Absent: 0, Excused: 0 }
  const byStudent = new Map<string, Record<string, unknown>>()
  for (const row of records) {
    const sid = String(row.student_id ?? '')
    const status = String(row.status ?? '')
    if (status in counters) counters[status as keyof typeof counters] += 1
    byStudent.set(sid, row)
  }

  const cachedEntries = await readResponsesByResource('attendance')
  for (const entry of cachedEntries) {
    if (!entry.path.startsWith('/attendance/summary/')) continue
    const data = entry.data as Record<string, unknown> | null
    if (!data) continue
    if (String(data.classroom_id ?? '') !== classroomId || String(data.date ?? '') !== date) {
      continue
    }
    const updateRows = (list: unknown) =>
      Array.isArray(list)
        ? list.map((item) => {
            const rec = item as Record<string, unknown>
            const draft = byStudent.get(String(rec.student_id ?? ''))
            if (!draft) return rec
            return {
              ...rec,
              status: draft.status,
              arrival_time: draft.arrival_time ?? null,
              remark: draft.remark ?? '',
            }
          })
        : list
    await writeCachedResponse({
      ...entry,
      data: {
        ...data,
        counters,
        records: updateRows(data.records),
        students: updateRows(data.students),
        _offlinePending: true,
      },
      cachedAt: nowIso(),
    })
  }

  return {
    id: `offline-att-${classroomId}-${date}`,
    session_id: `offline-att-${classroomId}-${date}`,
    classroom_id: classroomId,
    date,
    locked: false,
    locked_at: null,
    updated_at: nowIso(),
    counters,
    records,
    alerts_queued: 0,
    alerts_dispatch_deferred: true,
    _offlinePending: true,
  }
}

async function optimisticGradeSheet(payload: Record<string, unknown>) {
  const classroomId = String(payload.classroom_id ?? '')
  const subjectId = String(payload.subject_id ?? '')
  const periodId = String(payload.marking_period_id ?? '')
  const entries = Array.isArray(payload.entries)
    ? (payload.entries as Array<Record<string, unknown>>)
    : []

  const byStudent = new Map<string, Record<string, unknown>>()
  for (const entry of entries) {
    byStudent.set(String(entry.student_id ?? ''), entry)
  }

  const cachedEntries = await readResponsesByResource('grades')
  let updatedSheet: unknown = null

  for (const entry of cachedEntries) {
    if (!entry.path.startsWith('/grades/sheet/')) continue
    const data = entry.data as Record<string, unknown> | null
    if (!data) continue
    const mp = (data.marking_period ?? {}) as Record<string, unknown>
    if (
      String(data.classroom_id ?? '') !== classroomId ||
      String(data.subject_id ?? '') !== subjectId ||
      String(mp.id ?? '') !== periodId
    ) {
      continue
    }
    const code = String(mp.code ?? '')
    const rows = Array.isArray(data.rows)
      ? data.rows.map((item) => {
          const row = item as Record<string, unknown>
          const patch = byStudent.get(String(row.student_id ?? ''))
          if (!patch) return row
          const scores = { ...((row.scores ?? {}) as Record<string, unknown>) }
          const rawScore = patch.score
          scores[code] =
            rawScore === null || rawScore === undefined || String(rawScore).trim() === ''
              ? null
              : Number(rawScore)
          return {
            ...row,
            scores,
            teacher_remark:
              patch.teacher_remark !== undefined
                ? String(patch.teacher_remark ?? '')
                : row.teacher_remark,
          }
        })
      : []

    updatedSheet = {
      ...data,
      rows,
      _offlinePending: true,
    }
    await writeCachedResponse({
      ...entry,
      data: updatedSheet,
      cachedAt: nowIso(),
    })
  }

  return (
    updatedSheet ?? {
      classroom_id: classroomId,
      subject_id: subjectId,
      marking_period: { id: periodId, code: '', label: '', is_locked: false },
      rows: [],
      _offlinePending: true,
    }
  )
}

async function optimisticCashOrBankPayment(
  payload: Record<string, unknown>,
  tempId?: string | null,
) {
  const receiptId = tempId ?? `offline-${crypto.randomUUID()}`
  const invoiceId = String(payload.invoice_id ?? '')
  const method = String(payload.method ?? 'cash')
  const currency = String(payload.tendered_currency ?? 'LRD')
  const tenderedAmount = Number(payload.tendered_amount ?? 0)
  const fxRate = Number(payload.fx_rate_lrd_per_usd ?? 192)
  const settledLrd =
    currency === 'USD'
      ? Math.round(tenderedAmount * fxRate * 100) / 100
      : Math.round(tenderedAmount * 100) / 100

  let studentCode = ''
  let studentName = ''
  let studentId = ''
  let invoiceNumber = ''
  let campusName = ''

  const invoiceEntries = await readResponsesByResource('invoices')
  for (const entry of invoiceEntries) {
    const data = entry.data as Record<string, unknown> | null
    if (!data) continue
    if (Array.isArray(data.results)) {
      let changed = false
      const nextResults = data.results.map((item) => {
        const inv = item as Record<string, unknown>
        if (String(inv.id ?? '') !== invoiceId) return inv
        changed = true
        studentId = String(inv.student_id ?? '')
        studentCode = String(inv.student_code ?? '')
        studentName = String(inv.student_name ?? '')
        invoiceNumber = String(inv.invoice_number ?? '')
        campusName = String(inv.campus_name ?? '')
        const prevPaid = Number(inv.paid_lrd ?? 0)
        const netTotal = Number(inv.net_total_lrd ?? 0)
        const nextPaid = Math.round((prevPaid + settledLrd) * 100) / 100
        const nextBalance = Math.max(0, Math.round((netTotal - nextPaid) * 100) / 100)
        return {
          ...inv,
          paid_lrd: nextPaid,
          balance_lrd: nextBalance,
          status: nextBalance <= 0 ? 'paid' : 'partial',
          status_label: nextBalance <= 0 ? 'Paid (Pending sync)' : 'Partial (Pending sync)',
          payment_progress_pct: netTotal > 0 ? Math.min(100, Math.round((nextPaid / netTotal) * 100)) : 100,
        }
      })
      if (changed) {
        await writeCachedResponse({
          ...entry,
          data: { ...data, results: nextResults },
          cachedAt: nowIso(),
        })
      }
    } else if (String(data.id ?? '') === invoiceId) {
      const prevPaid = Number(data.paid_lrd ?? 0)
      const netTotal = Number(data.net_total_lrd ?? 0)
      const nextPaid = Math.round((prevPaid + settledLrd) * 100) / 100
      const nextBalance = Math.max(0, Math.round((netTotal - nextPaid) * 100) / 100)
      await writeCachedResponse({
        ...entry,
        data: {
          ...data,
          paid_lrd: nextPaid,
          balance_lrd: nextBalance,
          status: nextBalance <= 0 ? 'paid' : 'partial',
        },
        cachedAt: nowIso(),
      })
    }
  }

  const syntheticReceipt: Record<string, unknown> = {
    id: receiptId,
    receipt_number: 'PENDING-SYNC',
    invoice_id: invoiceId,
    invoice_number: invoiceNumber,
    student_id: studentId,
    student_code: studentCode,
    student_name: studentName,
    campus_name: campusName,
    method,
    method_label: method === 'bank_deposit' ? 'Bank Deposit (Pending sync)' : 'Cash (Pending sync)',
    bank_name: String(payload.bank_name ?? ''),
    reference_number: String(payload.reference_number ?? ''),
    tendered_currency: currency,
    tendered_amount: tenderedAmount,
    fx_rate_lrd_per_usd: fxRate,
    settled_amount_lrd: settledLrd,
    status: 'confirmed',
    status_label: 'Pending sync',
    notes: String(payload.notes ?? ''),
    recorded_by_name: 'Queued offline',
    void_reason: '',
    voided_by_name: '',
    voided_at: null,
    paid_at: String(payload.paid_at ?? nowIso().slice(0, 10)),
    created_at: nowIso(),
    _offlinePending: true,
  }

  await upsertCollectionRecords('payments', [syntheticReceipt])
  const paymentEntries = await readResponsesByResource('payments')
  for (const entry of paymentEntries) {
    const data = entry.data as Record<string, unknown> | null
    if (!data || !Array.isArray(data.results)) continue
    await writeCachedResponse({
      ...entry,
      data: {
        ...data,
        count: Number(data.count ?? data.results.length) + 1,
        results: [syntheticReceipt, ...data.results],
      },
      cachedAt: nowIso(),
    })
  }

  return syntheticReceipt
}

async function optimisticListCreate(
  resource: string,
  payload: Record<string, unknown>,
  tempId?: string | null,
  defaults: Record<string, unknown> = {},
) {
  const record: Record<string, unknown> = {
    id: tempId ?? `offline-${crypto.randomUUID()}`,
    ...defaults,
    ...payload,
    created_at: nowIso(),
    updated_at: nowIso(),
    _offlinePending: true,
  }
  await upsertCollectionRecords(resource, [record])
  const entries = await readResponsesByResource(resource)
  for (const entry of entries) {
    const data = entry.data as Record<string, unknown> | null
    if (!data) continue
    if (Array.isArray(data.results)) {
      await writeCachedResponse({
        ...entry,
        data: {
          ...data,
          count: Number(data.count ?? data.results.length) + 1,
          results: [record, ...data.results],
        },
        cachedAt: nowIso(),
      })
    }
  }
  return record
}

async function optimisticConductCreate(
  path: string,
  payload: Record<string, unknown>,
  tempId?: string | null,
) {
  const record = {
    id: tempId ?? `offline-${crypto.randomUUID()}`,
    student_id: path.split('/')[2] ?? '',
    note_type: String(payload.note_type ?? 'note'),
    note_type_label: String(payload.note_type ?? 'Note'),
    severity: String(payload.severity ?? 'low'),
    severity_label: String(payload.severity ?? 'Low'),
    description: String(payload.description ?? ''),
    author_id: '',
    author_name: 'Queued offline',
    created_at: nowIso(),
    _offlinePending: true,
  }
  const existing = await readCachedResponse(path)
  const list = Array.isArray(existing?.data) ? (existing.data as unknown[]) : []
  await writeCachedResponse({
    path,
    resource: resourceForPath(path),
    data: [record, ...list],
    cachedAt: nowIso(),
    syncTimestamp: existing?.syncTimestamp ?? null,
  })
  return record
}
