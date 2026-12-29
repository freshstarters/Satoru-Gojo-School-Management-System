import { apiRequest, type PublicUser } from './apiClient.ts'
import type { GuardianRecord } from './parents.ts'
import type { StudentRecord } from './students.ts'
import type { StaffRecord } from './teachers.ts'

export function changePassword(current_password: string, new_password: string) {
  return apiRequest<{ access?: string; user: PublicUser }>('/auth/password/', {
    method: 'POST',
    body: { current_password, new_password },
    idempotencyKey: crypto.randomUUID(),
  })
}

export function openStaffAccount(staffId: string, password: string) {
  return apiRequest<StaffRecord>(`/teachers/${staffId}/account/`, {
    method: 'POST',
    body: { password },
    idempotencyKey: crypto.randomUUID(),
  })
}

export function openStudentAccount(studentId: string, password: string) {
  return apiRequest<StudentRecord>(`/students/${studentId}/account/`, {
    method: 'POST',
    body: { password },
    idempotencyKey: crypto.randomUUID(),
  })
}

export function openParentAccount(parentId: string, password: string, username: string) {
  return apiRequest<GuardianRecord>(`/parents/${parentId}/account/`, {
    method: 'POST',
    body: { password, username },
    idempotencyKey: crypto.randomUUID(),
  })
}

export type ResetPasswordMode = 'password' | 'link'

export function resetStaffPassword(
  staffId: string,
  mode: ResetPasswordMode,
  password?: string,
) {
  return apiRequest<StaffRecord | { detail: string }>(`/teachers/${staffId}/reset-password/`, {
    method: 'POST',
    body: mode === 'link' ? { mode } : { mode, password },
    idempotencyKey: crypto.randomUUID(),
  })
}

export function resetStudentPassword(
  studentId: string,
  mode: ResetPasswordMode,
  password?: string,
) {
  return apiRequest<StudentRecord | { detail: string }>(`/students/${studentId}/reset-password/`, {
    method: 'POST',
    body: mode === 'link' ? { mode } : { mode, password },
    idempotencyKey: crypto.randomUUID(),
  })
}

export function resetParentPassword(
  parentId: string,
  mode: ResetPasswordMode,
  password?: string,
  username?: string,
) {
  const body: Record<string, string> = { mode }
  if (mode === 'password') {
    if (password) body.password = password
    if (username) body.username = username
  }
  return apiRequest<GuardianRecord | { detail: string }>(`/parents/${parentId}/reset-password/`, {
    method: 'POST',
    body,
    idempotencyKey: crypto.randomUUID(),
  })
}