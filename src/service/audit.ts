import { apiRequest } from './apiClient.ts'

export type AuditEventRecord = {
  id: string
  actor_id: string | null
  actor_name: string
  role: string
  campus_id: string | null
  app_scope: string
  module: string
  entity_type: string
  entity_id: string
  action: string
  before_json: Record<string, unknown> | null
  after_json: Record<string, unknown> | null
  headline: string
  ip_address: string | null
  created_at: string
}

export type AuditLogResponse = {
  count: number
  next: string | null
  previous: string | null
  results: AuditEventRecord[]
  available_modules: string[]
  available_entity_types: string[]
}

export type AuditLogFilters = {
  actor?: string
  module?: string
  entity_type?: string
  action?: string
  date_from?: string
  date_to?: string
  q?: string
  page?: number
  page_size?: number
}

export function fetchAuditLogs(filters: AuditLogFilters = {}) {
  const query = new URLSearchParams()
  if (filters.actor) query.set('actor', filters.actor)
  if (filters.module) query.set('module', filters.module)
  if (filters.entity_type) query.set('entity_type', filters.entity_type)
  if (filters.action) query.set('action', filters.action)
  if (filters.date_from) query.set('date_from', filters.date_from)
  if (filters.date_to) query.set('date_to', filters.date_to)
  if (filters.q) query.set('q', filters.q)
  if (filters.page) query.set('page', String(filters.page))
  if (filters.page_size) query.set('page_size', String(filters.page_size))
  const suffix = query.toString()
  return apiRequest<AuditLogResponse>(suffix ? `/audit-logs/?${suffix}` : '/audit-logs/')
}
