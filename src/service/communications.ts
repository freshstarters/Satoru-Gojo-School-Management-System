import { apiRequest } from './apiClient.ts'

export type AnnouncementAudienceType =
  | 'all_campus'
  | 'parents_only'
  | 'teachers_only'
  | 'students_only'
  | 'campus'
  | 'division'
  | 'grade'
  | 'waec_candidates'

export type AnnouncementStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED'

export type AnnouncementChannel = 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP'

export type AnnouncementEstimate = {
  email_recipients: number
  sms_recipients: number
  whatsapp_recipients: number
  sms_segments: number
  unit_cost_lrd: number
  estimated_sms_cost_lrd: number
}

export type NotificationLogRecord = {
  id: string
  channel: 'email' | 'sms' | 'whatsapp'
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'UNCONFIGURED'
  recipient: string
  subject: string
  provider: string
  provider_message_id: string
  error_message: string
  reference_type: string
  reference_id: string
  created_at: string
}

export type AnnouncementRecord = {
  id: string
  title: string
  body: string
  audience_type: AnnouncementAudienceType
  audience_label: string
  target_campus_id: string | null
  target_campus_name: string | null
  target_division_id: string | null
  target_division_name: string | null
  target_grade_id: string | null
  target_grade_name: string | null
  channels: AnnouncementChannel[]
  whatsapp_template_name: string
  status: AnnouncementStatus
  scheduled_for: string | null
  published_at: string | null
  estimated_sms_recipients: number
  estimated_sms_segments: number
  estimated_sms_cost_lrd: number
  actual_sms_sent: number
  actual_sms_cost_lrd: number
  created_by_name: string | null
  published_by_name: string | null
  created_at: string
  updated_at: string
  estimate?: AnnouncementEstimate
  delivery_logs?: NotificationLogRecord[]
}

export type AnnouncementListResponse = {
  count: number
  results: AnnouncementRecord[]
  summary: {
    total: number
    draft: number
    scheduled: number
    published: number
    archived: number
  }
}

export type SmsWalletTransactionRecord = {
  id: string
  transaction_type: 'TOPUP' | 'DISPATCH_DEBIT' | 'REFUND'
  amount_lrd: number
  balance_after_lrd: number
  payment_method: string
  reference: string
  note: string
  announcement_id: string | null
  created_by_name: string
  created_at: string
}

export type SmsWalletResponse = {
  balance_lrd: number
  unit_cost_lrd: number
  sender_id: string
  allow_platform_credit_override: boolean
  sms_configured: boolean
  sms_provider: string | null
  whatsapp_configured: boolean
  whatsapp_default_template: string
  email_configured: boolean
  updated_at: string
  transactions?: SmsWalletTransactionRecord[]
}

export type ParentInquiryCategory =
  | 'academic'
  | 'fees_clearance'
  | 'welfare'
  | 'transport'
  | 'general'

export type ParentInquiryStatus = 'open' | 'in_review' | 'resolved'

export type ParentInquiryReplyRecord = {
  id: string
  author_name: string
  author_role: string
  body: string
  created_at: string
}

export type ParentInquiryRecord = {
  id: string
  guardian_id: string
  guardian_name: string
  guardian_phone: string
  guardian_email: string
  student_id: string | null
  student_name: string | null
  category: ParentInquiryCategory
  category_label?: string
  subject: string
  body: string
  status: ParentInquiryStatus
  status_label?: string
  staff_reply?: string
  replied_by_id?: string | null
  replied_by_name?: string | null
  is_unread_by_staff: boolean
  is_unread_by_parent: boolean
  assigned_to_id: string | null
  assigned_to_name: string | null
  reply_count: number
  created_at: string
  updated_at: string
  replies?: ParentInquiryReplyRecord[]
}

export type ParentInquiryListResponse = {
  count: number
  unread_count: number
  results: ParentInquiryRecord[]
}

const walletListeners = new Set<() => void>()
const inquiryListeners = new Set<() => void>()

export function subscribeSmsWallet(listener: () => void) {
  walletListeners.add(listener)
  return () => {
    walletListeners.delete(listener)
  }
}

export function notifySmsWalletUpdated() {
  for (const listener of walletListeners) {
    listener()
  }
}

export function subscribeInquiries(listener: () => void) {
  inquiryListeners.add(listener)
  return () => {
    inquiryListeners.delete(listener)
  }
}

export function notifyInquiriesUpdated() {
  for (const listener of inquiryListeners) {
    listener()
  }
}

export function fetchAnnouncements(params: {
  search?: string
  status?: string
  audience_type?: string
  page?: number
  page_size?: number
} = {}) {
  const qs = new URLSearchParams()
  if (params.search?.trim()) qs.set('search', params.search.trim())
  if (params.status) qs.set('status', params.status)
  if (params.audience_type) qs.set('audience_type', params.audience_type)
  if (params.page) qs.set('page', String(params.page))
  if (params.page_size) qs.set('page_size', String(params.page_size))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<AnnouncementListResponse>(`/announcements/${suffix}`)
}

export function fetchAnnouncementDetail(id: string) {
  return apiRequest<AnnouncementRecord>(`/announcements/${id}/`)
}

export function createAnnouncement(body: {
  title: string
  body: string
  audience_type: AnnouncementAudienceType
  target_campus_id?: string | null
  target_division_id?: string | null
  target_grade_id?: string | null
  channels: AnnouncementChannel[]
  whatsapp_template_name?: string
  scheduled_for?: string | null
}) {
  return apiRequest<AnnouncementRecord>('/announcements/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}

export function updateAnnouncement(
  id: string,
  body: Partial<{
    title: string
    body: string
    audience_type: AnnouncementAudienceType
    target_campus_id: string | null
    target_division_id: string | null
    target_grade_id: string | null
    channels: AnnouncementChannel[]
    whatsapp_template_name: string
    scheduled_for: string | null
  }>,
) {
  return apiRequest<AnnouncementRecord>(`/announcements/${id}/`, {
    method: 'PATCH',
    body,
  })
}

export function deleteAnnouncement(id: string) {
  return apiRequest<void>(`/announcements/${id}/`, { method: 'DELETE' })
}

export async function publishAnnouncement(id: string) {
  const result = await apiRequest<AnnouncementRecord>(`/announcements/${id}/publish/`, {
    method: 'POST',
    idempotencyKey: crypto.randomUUID(),
  })
  notifySmsWalletUpdated()
  return result
}

export function archiveAnnouncement(id: string) {
  return apiRequest<AnnouncementRecord>(`/announcements/${id}/archive/`, {
    method: 'POST',
  })
}

export function fetchSmsWallet() {
  return apiRequest<SmsWalletResponse>('/sms-wallet/')
}

export async function updateSmsWallet(body: {
  unit_cost_lrd?: number
  allow_platform_credit_override?: boolean
}) {
  const result = await apiRequest<SmsWalletResponse>('/sms-wallet/', {
    method: 'PATCH',
    body,
  })
  notifySmsWalletUpdated()
  return result
}

export async function topUpSmsWallet(body: {
  amount_lrd: number
  payment_method: string
  reference: string
  note?: string
}) {
  const result = await apiRequest<SmsWalletResponse>('/sms-wallet/topup/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
  notifySmsWalletUpdated()
  return result
}

export function fetchNotificationLogs(params: {
  channel?: string
  status?: string
  announcement_id?: string
  search?: string
  page?: number
  page_size?: number
} = {}) {
  const qs = new URLSearchParams()
  if (params.channel) qs.set('channel', params.channel)
  if (params.status) qs.set('status', params.status)
  if (params.announcement_id) qs.set('announcement_id', params.announcement_id)
  if (params.search?.trim()) qs.set('search', params.search.trim())
  if (params.page) qs.set('page', String(params.page))
  if (params.page_size) qs.set('page_size', String(params.page_size))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<{ count: number; results: NotificationLogRecord[] }>(`/notifications/logs/${suffix}`)
}

export function fetchInquiries(params: {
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
  return apiRequest<ParentInquiryListResponse>(`/inquiries/${suffix}`)
}

export async function fetchInquiryDetail(id: string) {
  const result = await apiRequest<ParentInquiryRecord>(`/inquiries/${id}/`)
  notifyInquiriesUpdated()
  return result
}

export async function createInquiry(body: {
  category: ParentInquiryCategory
  subject: string
  body: string
  student_id?: string | null
}) {
  const result = await apiRequest<ParentInquiryRecord>('/inquiries/', {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
  notifyInquiriesUpdated()
  return result
}

export async function updateInquiry(
  id: string,
  body: { status?: ParentInquiryStatus; is_unread_by_staff?: boolean; staff_reply?: string },
) {
  const result = await apiRequest<ParentInquiryRecord>(`/inquiries/${id}/`, {
    method: 'PATCH',
    body,
  })
  notifyInquiriesUpdated()
  return result
}

export async function replyToInquiry(id: string, body: string) {
  const result = await apiRequest<ParentInquiryRecord>(`/inquiries/${id}/replies/`, {
    method: 'POST',
    body: { body },
    idempotencyKey: crypto.randomUUID(),
  })
  notifyInquiriesUpdated()
  return result
}
