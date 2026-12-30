import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
import { Select } from '../Select.tsx'
import { GojoAiIcon } from './GojoAiButton.tsx'
import type { AiModalSeed } from './aiModalBus.ts'

const ACTION_LABELS: Record<AiActionType, string> = {
  custom_query: 'Ask Gojo Anything',
  daily_briefing: 'Daily School Briefing (Attendance, Timetable, WAEC & Fees)',
  draft_parent_notice: 'Draft Parent Notice / SMS',
  at_risk_summary: 'Grade & At-Risk Student Summary',
}

const PANE_SUGGESTIONS: Record<string, string[]> = {
  dashboard: [
    'Who is the Principal and leadership team?',
    'Give me today’s school-wide briefing.',
  ],
  students: [
    'How many students are currently enrolled and at risk?',
    'Summarize recent campus clinic alerts and allergy visits.',
  ],
  'students:clinic': [
    'Summarize today’s clinic visits, sent-home cases, and hospital referrals.',
    'Are there unnotified critical clinic visits or allergy alerts?',
  ],
  admissions: [
    'Summarize the open admissions pipeline by stage.',
    'How many applicants are awaiting acceptance or enrollment?',
  ],
  'admissions:trends': [
    'Summarize the open admissions pipeline by stage and demand.',
    'How many applicants are awaiting acceptance or enrollment?',
  ],
  fees: [
    'Summarize overdue LRD balances and exam clearance holds.',
    'Draft a polite fee reminder SMS for parents.',
  ],
  'fees:invoices': [
    'Summarize overdue LRD balances and exam clearance holds.',
    'Draft a polite fee reminder SMS for parents.',
  ],
  'fees:scholarships': [
    'Summarize active named scholarship programs and total concessions awarded.',
    'Are any Teacher’s Wards flagged STAFF_INACTIVE_REVIEW?',
  ],
  'fees:payroll': [
    'Summarize current payroll run statuses and pending payroll adjustments.',
    'How many active Teacher’s Ward monthly installments are scheduled?',
  ],
  'fees:cashbook': [
    'What is our Net Cashflow this month and academic year?',
    'Break down our top cash-out expense categories and payroll burn.',
  ],
  classes: [
    'Which bell slots are currently uncovered?',
    'Summarize active campuses and divisions.',
  ],
  attendance: [
    'What is today’s locked attendance rate and absence count?',
    'List students flagged for high absenteeism.',
  ],
  grades: [
    'Summarize Grade & At-Risk students below the pass mark.',
    'What is our Grade 9 & Grade 12 WAEC readiness status?',
  ],
  teachers: [
    'Who are the Principal, Vice Principals, Registrar, and Business Manager?',
    'How many active staff and teachers are currently on roster?',
  ],
  parents: [
    'Draft a concise parent notice for upcoming school events.',
    'How many open parent inquiries need a reply?',
  ],
  library: [
    'Summarize library book availability and overdue loans.',
    'How many PDF study materials are published?',
  ],
  transport: [
    'Summarize active bus routes, seat capacity, and rider counts.',
    'Draft a bus route schedule reminder for parents.',
  ],
  announcements: [
    'Summarize published announcements and open parent inquiries.',
    'What is our current SMS wallet balance?',
  ],
}

const SUBTAB_LABELS: Record<string, string> = {
  invoices: 'Invoices',
  schedule: 'Fee Schedule',
  scholarships: 'Scholarships & Wards',
  ledger: 'Ledger',
  payroll: 'Payroll',
  cashbook: 'Cashbook',
  roster: 'Roster',
  clinic: 'Clinic',
  kanban: 'Board',
  table: 'Table',
  trends: 'Trends',
}

const PANE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  students: 'Students',
  admissions: 'Admissions',
  fees: 'Tuition & Fees',
  classes: 'Classes',
  attendance: 'Attendance',
  grades: 'Grades & WAEC',
  teachers: 'Teachers',
  parents: 'Parents',
  library: 'Library',
  transport: 'Transport',
  announcements: 'Announcements',
  settings: 'Settings',
}

const MAX_FOLLOW_UPS = 3

type ChatEntry = AiChatMessage & {
  id: string
  meta?: { tokens: number; latencyMs: number; provider: string }
}

export function AiAssistModal({
  open,
  currentPane = 'dashboard',
  currentSubtab,
  seed,
  onClose,
}: {
  open: boolean
  currentPane?: string
  currentSubtab?: string
  seed?: AiModalSeed | null
  onClose: () => void
}) {
  const { user } = useAuth()
  return (
    <GojoChatSidebar
      key={user?.id ?? 'anon'}
      open={open}
      currentPane={currentPane}
      currentSubtab={currentSubtab}
      seed={seed}
      onClose={onClose}
    />
  )
}

function GojoChatSidebar({
  open,
  currentPane = 'dashboard',
  currentSubtab,
  seed,
  onClose,
}: {
  open: boolean
  currentPane?: string
  currentSubtab?: string
  seed?: AiModalSeed | null
  onClose: () => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const role = user?.role ?? ''
  const canOpenAnnouncements = role === 'principal' || role === 'registrar'

  const [status, setStatus] = useState<AiAssistStatus | null>(null)
  const [actionType, setActionType] = useState<AiActionType>('custom_query')
  const [activePane, setActivePane] = useState<string>(currentPane)
  const [activeSubtab, setActiveSubtab] = useState<string | undefined>(currentSubtab)
  const [prompt, setPrompt] = useState('')
  const [smsMode, setSmsMode] = useState(true)
  const [thread, setThread] = useState<ChatEntry[]>([])
  const [draftText, setDraftText] = useState('')
  const [busy, setBusy] = useState(false)
  const [unconfiguredDetail, setUnconfiguredDetail] = useState('')
  const [errorDetail, setErrorDetail] = useState('')
  const [appliedSeed, setAppliedSeed] = useState<AiModalSeed | null>(null)
  const [wasOpen, setWasOpen] = useState(false)
  const [seedCounter, setSeedCounter] = useState(0)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const statusLoadedRef = useRef(false)

  // Sync activePane/activeSubtab to the current route when opened from Topbar, and handle pane/dashboard seeds
  if (open && !wasOpen) {
    setWasOpen(true)
    const nextPane = seed?.pane ?? currentPane
    const nextSubtab = seed?.subtab ?? currentSubtab
    if (nextPane && nextPane !== activePane) {
      setActivePane(nextPane)
    }
    if (nextSubtab !== activeSubtab) {
      setActiveSubtab(nextSubtab)
    }
    setErrorDetail('')
  } else if (!open && wasOpen) {
    setWasOpen(false)
  }

  if (seed && seed !== appliedSeed) {
    setAppliedSeed(seed)
    setActivePane(seed.pane ?? currentPane)
    setActiveSubtab(seed.subtab ?? currentSubtab)
    setErrorDetail('')
    const hasActiveContext = thread.length > 0 || Boolean(draftText.trim())
    if (!hasActiveContext || seed.actionType !== 'custom_query') {
      setActionType(seed.actionType)
    }
    if (seed.answer) {
      const lastAssistant = [...thread].reverse().find((item) => item.role === 'assistant')
      if (lastAssistant?.content !== seed.answer) {
        const nextId = seedCounter + 1
        setSeedCounter(nextId)
        setThread((prev) => [
          ...prev,
          { id: `seed-u-${nextId}`, role: 'user', content: seed.prompt },
          { id: `seed-a-${nextId}`, role: 'assistant', content: seed.answer ?? '' },
        ])
      }
      if (seed.actionType === 'draft_parent_notice') {
        setDraftText(seed.answer)
      }
      setPrompt('')
    } else if (seed.prompt) {
      setPrompt(seed.prompt)
    }
  }

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open || statusLoadedRef.current) return
    let cancelled = false
    void fetchAiAssistStatus()
      .then((payload) => {
        if (cancelled) return
        statusLoadedRef.current = true
        setStatus(payload)
        if (!payload.configured) {
          setUnconfiguredDetail(
            'Gojo is not configured. Set AI_PROVIDER, AI_API_KEY, and AI_MODEL in the server environment.',
          )
        }
      })
      .catch(() => {
        // Capability pre-check failure falls back to live POST handling
      })
    return () => {
      cancelled = true
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [open, thread.length, busy])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 60)
    return () => window.clearTimeout(timer)
  }, [open])

  if (!open) return null

  const allowedActions: AiActionType[] = status?.allowed_actions.length
    ? status.allowed_actions
    : ['custom_query', 'daily_briefing', 'draft_parent_notice', 'at_risk_summary']
  const effectiveAction: AiActionType = allowedActions.includes(actionType)
    ? actionType
    : allowedActions[0]

  const followUpsUsed = Math.max(0, Math.floor(thread.length / 2) - 1)
  const hasConversation = thread.length > 0
  const followUpCapReached = hasConversation && followUpsUsed >= MAX_FOLLOW_UPS
  const subtabKey = activeSubtab ? `${activePane}:${activeSubtab}` : ''
  const suggestions =
    (subtabKey && PANE_SUGGESTIONS[subtabKey]) ||
    PANE_SUGGESTIONS[activePane] ||
    PANE_SUGGESTIONS.dashboard
  const basePaneLabel = PANE_LABELS[activePane] ?? 'Dashboard'
  const activePaneLabel =
    activeSubtab && SUBTAB_LABELS[activeSubtab]
      ? `${basePaneLabel} · ${SUBTAB_LABELS[activeSubtab]}`
      : basePaneLabel

  function handleActionChange(nextAction: AiActionType) {
    setActionType(nextAction)
    setErrorDetail('')
  }

  function handleNewChat() {
    setThread([])
    setDraftText('')
    setPrompt('')
    setErrorDetail('')
    inputRef.current?.focus()
  }

  async function handleSubmit(overridePrompt?: string, overrideAction?: AiActionType) {
    if (busy || followUpCapReached) return
    const targetAction = overrideAction ?? effectiveAction
    const trimmed = (overridePrompt ?? prompt).trim()
    if (targetAction === 'custom_query' && !trimmed) {
      setErrorDetail('Enter a message for Gojo.')
      return
    }
    if (hasConversation && !trimmed) {
      setErrorDetail('Enter a follow-up question or instruction.')
      return
    }

    const userLabel =
      trimmed ||
      (targetAction === 'daily_briefing'
        ? 'Generate Daily School Briefing'
        : targetAction === 'at_risk_summary'
          ? 'Summarize Grade & At-Risk Students'
          : 'Draft Parent Notice')

    const priorHistory: AiChatMessage[] = hasConversation
      ? thread.slice(-6).map((item) => ({ role: item.role, content: item.content }))
      : []

    const userEntryId = `u-${Date.now()}`
    setThread((prev) => [...prev, { id: userEntryId, role: 'user', content: userLabel }])
    setPrompt('')
    setBusy(true)
    setErrorDetail('')

    try {
      const response = await runAiAssist({
        action_type: targetAction,
        prompt: trimmed || undefined,
        pane: activePane,
        subtab: activeSubtab,
        history: priorHistory.length ? priorHistory : undefined,
        sms_mode: targetAction === 'draft_parent_notice' ? smsMode : undefined,
      })
      setThread((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: response.answer,
          meta: {
            tokens: response.tokens_used,
            latencyMs: response.latency_ms,
            provider: response.provider,
          },
        },
      ])
      if (targetAction === 'draft_parent_notice') {
        setDraftText(response.answer)
      }
      setUnconfiguredDetail('')
    } catch (err) {
      setThread((prev) => prev.filter((item) => item.id !== userEntryId))
      setPrompt(trimmed)
      if (isApiError(err) && (err.status === 503 || err.code === 'ai_not_configured')) {
        setUnconfiguredDetail(err.detail || 'Gojo is not configured.')
      } else {
        setErrorDetail(isApiError(err) ? err.detail : 'Gojo request failed.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function copyText(text: string, label = 'Copied to clipboard.') {
    if (!text.trim()) return
    try {
      await navigator.clipboard.writeText(text)
      pushToast(label, 'success')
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
  const scopeRoleName = user?.is_dev ? 'Dev' : roleLabel(role)
  const scopeDisplay = user ? `${user.display_name} · ${scopeRoleName}` : scopeRoleName

  return createPortal(
    <div className="crm-drawer-backdrop fixed inset-0 z-[70] flex" onMouseDown={onClose}>
      <aside
        className="crm-drawer-panel flex h-full flex-col"
        style={{ width: 'min(100%, 30rem)' }}
        onMouseDown={(event) => event.stopPropagation()}
        aria-label="Gojo AI Chat"
      >
        {/* Pinned Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b crm-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="brand-soft flex h-8 w-8 shrink-0 items-center justify-center rounded-full border crm-border">
              <GojoAiIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-main">Gojo</h2>
                {hasConversation ? (
                  <Badge tone={followUpCapReached ? 'warn' : 'info'}>
                    {followUpsUsed}/{MAX_FOLLOW_UPS}
                  </Badge>
                ) : null}
              </div>
              <p className="truncate text-[11px] text-sub">{scopeDisplay}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {hasConversation || draftText ? (
              <Button variant="secondary" className="px-2.5 py-1 text-[11px]" onClick={handleNewChat}>
                New chat
              </Button>
            ) : null}
            <Button variant="secondary" className="p-1.5" aria-label="Close Gojo" onClick={onClose}>
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            </Button>
          </div>
        </div>

        {/* Mode & Options Bar */}
        <div className="shrink-0 space-y-2 border-b crm-border px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Select
                ariaLabel="Gojo mode"
                value={effectiveAction}
                options={allowedActions.map((item) => ({ value: item, label: ACTION_LABELS[item] }))}
                onChange={(value) => handleActionChange(value as AiActionType)}
              />
            </div>
            <Badge tone="neutral">{activePaneLabel}</Badge>
          </div>
          {effectiveAction === 'draft_parent_notice' ? (
            <label className="crm-checkbox w-full justify-between rounded-lg p-2 crm-subtle">
              <span className="text-[11px] font-medium text-main">SMS-concise (160/153-char segments)</span>
              <input
                type="checkbox"
                checked={smsMode}
                onChange={(event) => setSmsMode(event.target.checked)}
                className="crm-checkbox-input"
              />
            </label>
          ) : null}
        </div>

        {/* Full-Height Scrollable Chat Feed */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-xs">
          {unconfiguredDetail ? (
            <div className="rounded-lg border border-amber-300/70 bg-amber-50/60 p-3 text-xs text-main dark:border-amber-800 dark:bg-amber-950/30">
              <div className="font-semibold">Gojo is not configured</div>
              <p className="mt-1 text-sub">{unconfiguredDetail}</p>
            </div>
          ) : null}

          {!hasConversation && !busy ? (
            <div className="space-y-4 pt-4">
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-main">
                  Hello{user?.display_name ? `, ${user.display_name.split(' ')[0]}` : ''}. How can I help?
                </p>
                <p className="text-xs leading-relaxed text-sub">
                  Ask about school leadership, attendance, fees, scholarships, Teacher&apos;s Wards, payroll, cashbook cashflow, clinic alerts, WAEC readiness, or draft parent notices.
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-sub">Suggested for this view</p>
                <div className="flex flex-col gap-1.5">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className="btn-secondary justify-start px-3 py-2 text-left text-xs leading-snug"
                      onClick={() => void handleSubmit(suggestion, 'custom_query')}
                    >
                      {suggestion}
                    </button>
                  ))}
                  {effectiveAction !== 'custom_query' ? (
                    <button
                      type="button"
                      className="btn-primary justify-center px-3 py-2 text-xs font-medium"
                      onClick={() => void handleSubmit('', effectiveAction)}
                    >
                      Run {ACTION_LABELS[effectiveAction].split(' (')[0]}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {thread.map((item) =>
            item.role === 'user' ? (
              <div key={item.id} className="flex justify-end">
                <div className="brand-soft max-w-[85%] rounded-2xl rounded-br-sm border crm-border px-3.5 py-2.5 text-xs leading-relaxed text-main">
                  <div className="whitespace-pre-wrap">{item.content}</div>
                </div>
              </div>
            ) : (
              <div key={item.id} className="flex items-start gap-2">
                <div className="brand-soft mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border crm-border">
                  <GojoAiIcon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 max-w-[88%] space-y-1.5">
                  <div className="crm-subtle rounded-2xl rounded-tl-sm border crm-border px-3.5 py-2.5 text-xs leading-relaxed text-body">
                    <div className="whitespace-pre-wrap">{item.content}</div>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-sub">
                    <span>
                      {item.meta ? (
                        <span className="num-tabular">
                          {item.meta.provider} · {item.meta.tokens} tokens · {item.meta.latencyMs} ms
                        </span>
                      ) : (
                        'Gojo'
                      )}
                    </span>
                    <button
                      type="button"
                      className="font-medium text-sub hover:text-main"
                      onClick={() => void copyText(item.content, 'Response copied.')}
                    >
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            ),
          )}

          {busy ? (
            <div className="flex items-start gap-2">
              <div className="brand-soft mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border crm-border">
                <GojoAiIcon className="h-3.5 w-3.5" />
              </div>
              <div className="crm-subtle inline-flex items-center gap-1 rounded-2xl rounded-tl-sm border crm-border px-3.5 py-2.5 text-sub">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" style={{ animationDelay: '0ms' }} />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" style={{ animationDelay: '150ms' }} />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          ) : null}

          {hasConversation && !busy && !followUpCapReached ? (
            <div className="space-y-1.5 pt-1">
              <p className="text-[10px] font-medium uppercase tracking-wide text-sub">
                Suggested for {activePaneLabel}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="btn-secondary px-2.5 py-1 text-left text-[11px] leading-snug"
                    onClick={() => void handleSubmit(suggestion, 'custom_query')}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {draftText ? (
            <div className="space-y-2 rounded-xl border crm-border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-main">Editable Parent Notice Draft</span>
                <Badge tone={draftSegments <= 2 ? 'success' : 'warn'}>
                  <span className="num-tabular">
                    {draftChars} chars · {draftSegments} SMS {draftSegments === 1 ? 'seg' : 'segs'}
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
                <Button
                  variant="secondary"
                  className="px-2.5 py-1 text-[11px]"
                  onClick={() => void copyText(draftText, 'Notice text copied to clipboard.')}
                >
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

          <div ref={messagesEndRef} />
        </div>

        {/* Pinned Bottom Composer */}
        <div className="shrink-0 space-y-2 border-t crm-border px-4 py-3">
          {errorDetail ? <p className="text-xs text-rose-600 dark:text-rose-400">{errorDetail}</p> : null}
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void handleSubmit()
                }
              }}
              maxLength={1000}
              rows={2}
              disabled={busy || followUpCapReached}
              placeholder={
                followUpCapReached
                  ? 'Turn limit reached. Click New chat to continue.'
                  : hasConversation
                    ? 'Reply to Gojo... (Enter to send)'
                    : effectiveAction === 'custom_query'
                      ? 'Message Gojo... (Enter to send)'
                      : effectiveAction === 'draft_parent_notice'
                        ? 'Topic for notice (or press Send for default)...'
                        : 'Optional focus note (or press Send)...'
              }
              className="crm-input min-w-0 flex-1 resize-none px-3 py-2 text-xs leading-relaxed"
            />
            <Button
              variant="primary"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full p-0"
              aria-label="Send message to Gojo"
              data-tooltip="Send (Enter)"
              disabled={busy || followUpCapReached}
              onClick={() => void handleSubmit()}
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </Button>
          </div>
          <div className="flex items-center justify-between text-[10px] text-sub">
            <span>No student names, phones, or emails are sent to the AI provider.</span>
            <span className="num-tabular">{prompt.length}/1000</span>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  )
}
