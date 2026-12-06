import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/useAuth.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { roleLabel } from '../../navigation.ts'
import {
  countSmsSegments,
  fetchAiAssistStatus,
  runAiAssist,
  type AiActionType,
  type AiAssistStatus,
  type AiChatMessage,
} from '../../service/ai.ts'
import { isApiError } from '../../service/apiClient.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import type { AiModalSeed } from './aiModalBus.ts'

const ACTION_LABELS: Record<AiActionType, string> = {
  daily_briefing: 'Daily School Briefing (Attendance, Timetable, WAEC & Fees)',
  draft_parent_notice: 'Draft Parent Notice / SMS',
  at_risk_summary: 'Grade & At-Risk Student Summary',
  custom_query: 'Custom School Question',
}

const MAX_FOLLOW_UPS = 3

export function AiAssistModal({
  open,
  seed,
  onClose,
}: {
  open: boolean
  seed?: AiModalSeed | null
  onClose: () => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const role = user?.role ?? ''
  const canOpenAnnouncements = role === 'principal' || role === 'registrar'

  const [status, setStatus] = useState<AiAssistStatus | null>(null)
  const [actionType, setActionType] = useState<AiActionType>('daily_briefing')
  const [prompt, setPrompt] = useState('')
  const [smsMode, setSmsMode] = useState(true)
  const [thread, setThread] = useState<AiChatMessage[]>([])
  const [draftText, setDraftText] = useState('')
  const [busy, setBusy] = useState(false)
  const [unconfiguredDetail, setUnconfiguredDetail] = useState('')
  const [errorDetail, setErrorDetail] = useState('')
  const [lastMeta, setLastMeta] = useState<{ tokens: number; latencyMs: number; provider: string } | null>(null)

  useEffect(() => {
    if (!open) {
      setThread([])
      setPrompt('')
      setDraftText('')
      setErrorDetail('')
      setUnconfiguredDetail('')
      setLastMeta(null)
      return
    }

    let cancelled = false
    setErrorDetail('')
    setUnconfiguredDetail('')

    if (seed) {
      setActionType(seed.actionType)
      setThread([
        { role: 'user', content: seed.prompt },
        { role: 'assistant', content: seed.answer },
      ])
      if (seed.actionType === 'draft_parent_notice') {
        setDraftText(seed.answer)
      }
      setPrompt('')
    }

    void fetchAiAssistStatus()
      .then((payload) => {
        if (cancelled) return
        setStatus(payload)
        if (!payload.configured) {
          setUnconfiguredDetail(
            'AI Assist is not configured. Set AI_PROVIDER, AI_API_KEY, and AI_MODEL in the server environment.',
          )
        }
        if (!seed && payload.allowed_actions.length && !payload.allowed_actions.includes(actionType)) {
          setActionType(payload.allowed_actions[0])
        }
      })
      .catch(() => {
        // Capability pre-check failure falls back to live POST handling
      })

    return () => {
      cancelled = true
    }
  }, [open, seed]) // eslint-disable-line react-hooks/exhaustive-deps

  const allowedActions: AiActionType[] = status?.allowed_actions.length
    ? status.allowed_actions
    : ['daily_briefing', 'draft_parent_notice', 'at_risk_summary', 'custom_query']

  const followUpsUsed = Math.max(0, Math.floor(thread.length / 2) - 1)
  const hasConversation = thread.length > 0
  const followUpCapReached = hasConversation && followUpsUsed >= MAX_FOLLOW_UPS

  function handleActionChange(nextAction: AiActionType) {
    setActionType(nextAction)
    setThread([])
    setDraftText('')
    setPrompt('')
    setErrorDetail('')
    setLastMeta(null)
  }

  function handleClearThread() {
    setThread([])
    setDraftText('')
    setPrompt('')
    setErrorDetail('')
    setLastMeta(null)
  }

  async function handleSubmit() {
    if (busy || followUpCapReached) return
    const trimmed = prompt.trim()
    if (actionType === 'custom_query' && !trimmed) {
      setErrorDetail('Enter a question for School AI.')
      return
    }
    if (hasConversation && !trimmed) {
      setErrorDetail('Enter a follow-up question or instruction.')
      return
    }

    setBusy(true)
    setErrorDetail('')
    try {
      const response = await runAiAssist({
        action_type: actionType,
        prompt: trimmed || undefined,
        history: hasConversation ? thread.slice(-6) : undefined,
        sms_mode: actionType === 'draft_parent_notice' ? smsMode : undefined,
      })
      const userLabel =
        trimmed ||
        (actionType === 'daily_briefing'
          ? 'Generate Daily School Briefing'
          : actionType === 'at_risk_summary'
            ? 'Summarize Grade & At-Risk Students'
            : 'Draft Parent Notice')
      setThread((prev) => [
        ...prev,
        { role: 'user', content: userLabel },
        { role: 'assistant', content: response.answer },
      ])
      if (actionType === 'draft_parent_notice') {
        setDraftText(response.answer)
      }
      setLastMeta({
        tokens: response.tokens_used,
        latencyMs: response.latency_ms,
        provider: response.provider,
      })
      setUnconfiguredDetail('')
      setPrompt('')
    } catch (err) {
      if (isApiError(err) && (err.status === 503 || err.code === 'ai_not_configured')) {
        setUnconfiguredDetail(err.detail || 'AI Assist is not configured.')
      } else {
        setErrorDetail(isApiError(err) ? err.detail : 'AI Assist request failed.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function copyDraft() {
    if (!draftText.trim()) return
    try {
      await navigator.clipboard.writeText(draftText)
      pushToast('Notice text copied to clipboard.', 'success')
    } catch {
      pushToast('Could not access clipboard.', 'danger')
    }
  }

  function openInAnnouncements() {
    if (!draftText.trim()) return
    onClose()
    navigate('/announcements', {
      state: {
        draftBody: draftText,
        draftSmsMode: smsMode,
      },
    })
  }

  const draftChars = draftText.length
  const draftSegments = countSmsSegments(draftText)
  const scopeDisplay = user ? `${user.display_name} (${roleLabel(role)})` : roleLabel(role)

  return (
    <Modal
      open={open}
      title="Gojo School AI Assistant"
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div className="text-[11px] text-sub">
            {lastMeta ? (
              <span className="num-tabular">
                {lastMeta.provider} · {lastMeta.tokens} tokens · {lastMeta.latencyMs} ms
              </span>
            ) : (
              <span>Scoped to {scopeDisplay}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {hasConversation ? (
              <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={handleClearThread}>
                Clear
              </Button>
            ) : null}
            <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
              Done
            </Button>
            <Button
              variant="primary"
              className="px-3 py-1.5 text-xs"
              disabled={busy || followUpCapReached}
              onClick={() => void handleSubmit()}
            >
              {busy ? 'Thinking…' : hasConversation ? 'Send Follow-up' : 'Run Assistant'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sub">
            Scoped to <strong className="text-main">{scopeDisplay}</strong>
          </p>
          {hasConversation ? (
            <Badge tone={followUpCapReached ? 'warn' : 'info'}>
              Follow-up {followUpsUsed} of {MAX_FOLLOW_UPS}
            </Badge>
          ) : null}
        </div>

        {unconfiguredDetail ? (
          <div className="rounded-lg border border-amber-300/70 bg-amber-50/60 p-3 text-xs text-main dark:border-amber-800 dark:bg-amber-950/30">
            <div className="font-semibold">AI Assist is not configured</div>
            <p className="mt-1 text-sub">{unconfiguredDetail}</p>
          </div>
        ) : null}

        <Select
          ariaLabel="AI Assist action"
          value={actionType}
          options={allowedActions.map((item) => ({ value: item, label: ACTION_LABELS[item] }))}
          onChange={(value) => handleActionChange(value as AiActionType)}
        />

        {actionType === 'draft_parent_notice' ? (
          <label className="crm-checkbox w-full justify-between p-2.5 crm-subtle">
            <span className="text-xs font-medium text-main">SMS-concise format (160/153-char segments)</span>
            <input
              type="checkbox"
              checked={smsMode}
              onChange={(event) => setSmsMode(event.target.checked)}
              className="crm-checkbox-input"
            />
          </label>
        ) : null}

        {thread.length > 0 ? (
          <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border crm-border p-3 crm-subtle">
            {thread.map((item, idx) => (
              <div
                key={`${item.role}-${idx}`}
                className={
                  item.role === 'user'
                    ? 'rounded-md border crm-border bg-white/60 p-2 text-main dark:bg-slate-900/40'
                    : 'whitespace-pre-wrap leading-relaxed text-body'
                }
              >
                <span className="mb-0.5 block text-[10px] font-semibold uppercase text-sub">
                  {item.role === 'user' ? 'Request' : 'School AI'}
                </span>
                {item.content}
              </div>
            ))}
          </div>
        ) : null}

        {actionType === 'draft_parent_notice' && draftText ? (
          <div className="space-y-2 rounded-lg border crm-border p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-main">Editable Parent Notice Draft</span>
              <Badge tone={draftSegments <= 2 ? 'success' : 'warn'}>
                <span className="num-tabular">
                  {draftChars} chars · {draftSegments} SMS {draftSegments === 1 ? 'segment' : 'segments'}
                </span>
              </Badge>
            </div>
            <textarea
              value={draftText}
              onChange={(event) => setDraftText(event.target.value)}
              rows={3}
              className="crm-input w-full px-2.5 py-2 text-xs leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" className="px-2.5 py-1 text-[11px]" onClick={() => void copyDraft()}>
                Copy Draft
              </Button>
              {canOpenAnnouncements ? (
                <Button variant="primary" className="px-2.5 py-1 text-[11px]" onClick={openInAnnouncements}>
                  Open in Announcements
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div>
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            maxLength={1000}
            rows={2}
            disabled={followUpCapReached}
            placeholder={
              followUpCapReached
                ? 'Maximum 3 follow-up turns reached. Click Clear to start a new thread.'
                : hasConversation
                  ? 'Ask a follow-up question or refine the response...'
                  : actionType === 'custom_query'
                    ? 'Ask a question about your scoped school metrics...'
                    : actionType === 'draft_parent_notice'
                      ? 'Optional topic (e.g., Period 2 fee clearance deadline on Friday)...'
                      : 'Optional focus note (leave blank for full summary)...'
            }
            className="crm-input w-full px-3 py-2 text-xs"
          />
          <div className="mt-1 flex justify-between text-[11px] text-sub">
            <span>Student names, phones, and emails are never sent to the AI provider.</span>
            <span className="num-tabular">{prompt.length}/1000</span>
          </div>
        </div>

        {errorDetail ? <p className="text-xs text-rose-600 dark:text-rose-400">{errorDetail}</p> : null}
      </div>
    </Modal>
  )
}
