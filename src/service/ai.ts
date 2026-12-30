import { apiRequest } from './apiClient.ts'

export type AiActionType =
  | 'daily_briefing'
  | 'draft_parent_notice'
  | 'at_risk_summary'
  | 'custom_query'

export type AiChatMessage = {
  role: 'user' | 'assistant'
  content: string
}

export type AiAssistStatus = {
  assistant_name?: string
  configured: boolean
  provider: string | null
  model: string | null
  scope_role: string
  allowed_actions: AiActionType[]
}

export type AiAssistRequest = {
  action_type: AiActionType
  prompt?: string
  pane?: string
  subtab?: string
  history?: AiChatMessage[]
  sms_mode?: boolean
}

export type AiAssistResponse = {
  action_type: AiActionType
  answer: string
  provider: string
  model: string
  tokens_used: number
  input_tokens: number
  output_tokens: number
  latency_ms: number
  scope_role: string
  char_count: number
  sms_segments: number
}

export function countSmsSegments(text: string) {
  const length = text.length
  if (length <= 160) return 1
  return Math.ceil(length / 153)
}

export function fetchAiAssistStatus() {
  return apiRequest<AiAssistStatus>('/ai/assist/')
}

export function runAiAssist(payload: AiAssistRequest) {
  return apiRequest<AiAssistResponse>('/ai/assist/', {
    method: 'POST',
    body: payload,
  })
}
