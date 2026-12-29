import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { openAiModalWithSeed } from '../components/ai/aiModalBus.ts'
import { openAuditDrawer, subscribeAuditChanged } from '../components/audit/auditDrawerBus.ts'
import { Badge } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { ErrorState } from '../components/EmptyState.tsx'
import { ArrowRightIcon } from '../components/Icons.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { MyPayslipsCard } from '../components/teachers/MyPayslipsCard.tsx'
import { usePreferences } from '../hooks/usePreferences.ts'
import { canSeeAi, canSeeAudit, roleLabel } from '../navigation.ts'
import { runAiAssist, type AiActionType } from '../service/ai.ts'
import { isApiError } from '../service/apiClient.ts'
import {
  fetchDashboard,
  type DashboardCashflow,
  type DashboardComboPoint,
  type DashboardPayload,
} from '../service/dashboard.ts'
import { formatLrd, formatUsdEquivalent } from '../utils/money.ts'
import { LoadingState } from '../components/LoadingState.tsx'

const COMBO_TABS = [
  { id: 'sem1', label: 'Sem 1' },
  { id: 'all', label: 'P1–P6' },
  { id: 'waec', label: 'WAEC' },
]

const CASH_TABS = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'term', label: 'Term' },
]

const ZONE_COLORS = ['#6366f1', '#34d399', '#fbbf24', '#93c5fd']

export function DashboardScreen() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const preferences = usePreferences()
  const [data, setData] = useState<DashboardPayload | null>(null)
  const [error, setError] = useState('')
  const [aiQuery, setAiQuery] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [aiAnswer, setAiAnswer] = useState('')
  const [aiLastAction, setAiLastAction] = useState<AiActionType>('custom_query')
  const [aiLastPrompt, setAiLastPrompt] = useState('')
  const [aiUnconfigured, setAiUnconfigured] = useState('')
  const [aiError, setAiError] = useState('')
  const role = user?.role ?? ''
  const showAiBar = canSeeAi(role)
  const rawCombo = searchParams.get('combo') || 'all'
  const comboTab = COMBO_TABS.some((t) => t.id === rawCombo) ? rawCombo : 'all'
  const rawCash = searchParams.get('cashflow') || 'month'
  const cashTab = CASH_TABS.some((t) => t.id === rawCash) ? rawCash : 'month'

  function setComboTab(next: string) {
    const params = new URLSearchParams(searchParams)
    if (next && next !== 'all') params.set('combo', next)
    else params.delete('combo')
    setSearchParams(params, { replace: true })
  }

  function setCashTab(next: string) {
    const params = new URLSearchParams(searchParams)
    if (next && next !== 'month') params.set('cashflow', next)
    else params.delete('cashflow')
    setSearchParams(params, { replace: true })
  }

  function loadDashboard() {
    setError('')
    void fetchDashboard()
      .then((payload) => {
        setData(payload)
        setError('')
      })
      .catch((err) => {
        setData(null)
        setError(isApiError(err) ? err.detail : 'Could not load the dashboard.')
      })
  }

  useEffect(() => {
    let cancelled = false
    void fetchDashboard()
      .then((payload) => {
        if (!cancelled) {
          setData(payload)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null)
          setError(isApiError(err) ? err.detail : 'Could not load the dashboard.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    function refreshQuietly() {
      void fetchDashboard()
        .then((payload) => {
          setData(payload)
        })
        .catch(() => {})
    }
    const unsubscribe = subscribeAuditChanged(refreshQuietly)
    window.addEventListener('focus', refreshQuietly)
    return () => {
      unsubscribe()
      window.removeEventListener('focus', refreshQuietly)
    }
  }, [])

  if (error) return <ErrorState onRetry={loadDashboard}>{error}</ErrorState>
  if (!data) return <LoadingState variant="card" label="Loading campus metrics..." />

  const fx = data.meta.lrd_per_usd
  const showUsd = preferences.showUsd && fx != null
  const combo = data.combo[comboTab as keyof typeof data.combo] ?? data.combo.all
  const cashflow = data.cashflow?.[cashTab as keyof Omit<NonNullable<typeof data.cashflow>, 'lrd_per_usd'>] as
    | DashboardCashflow
    | undefined
  const greeting = data.meta.greeting_name
    ? `Good day, ${data.meta.greeting_name.split(' ')[0]}`
    : 'Campus Dashboard'
  const subtitle = [
    data.meta.school_name,
    data.meta.academic_year ? `Academic Year ${data.meta.academic_year}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  async function submitDashboardAi(actionType: AiActionType) {
    if (aiBusy) return
    const trimmed = aiQuery.trim()
    if (actionType === 'custom_query' && !trimmed) {
      setAiError('Enter a question for Gojo.')
      return
    }
    setAiBusy(true)
    setAiError('')
    setAiUnconfigured('')
    try {
      const response = await runAiAssist({
        action_type: actionType,
        prompt: trimmed || undefined,
        pane: 'dashboard',
      })
      setAiAnswer(response.answer)
      setAiLastAction(actionType)
      setAiLastPrompt(
        trimmed || (actionType === 'daily_briefing' ? 'Daily School Briefing' : 'Gojo Query'),
      )
      setAiQuery('')
    } catch (err) {
      setAiAnswer('')
      if (isApiError(err) && (err.status === 503 || err.code === 'ai_not_configured')) {
        setAiUnconfigured(err.detail || 'Gojo is not configured.')
      } else {
        setAiError(isApiError(err) ? err.detail : 'Gojo could not run right now.')
      }
    } finally {
      setAiBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-main">{greeting}</h1>
        <p className="mt-0.5 text-xs text-sub">{subtitle || 'Live campus metrics from the database.'}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="overflow-hidden">
          <div className="flex items-start justify-between p-4 pb-2">
            <div>
              <span className="text-xs font-medium text-sub">Total Enrollment</span>
              <div className="num-tabular mt-1 text-xl font-bold text-main">
                {data.kpis.enrollment.total.toLocaleString('en-US')} Students
              </div>
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {data.kpis.enrollment.campuses.map((row) => `${row.name.split(' ')[0]} ${row.count}`).join(' · ') ||
                  'Active roster'}
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-medium text-sub">School Divisions</span>
              <div className="mt-2 space-y-1 text-[11px]">
                {data.kpis.enrollment.divisions.length === 0 ? (
                  <p className="text-xs text-sub">No division counts yet.</p>
                ) : (
                  data.kpis.enrollment.divisions.map((row) => (
                    <div key={row.name} className="flex justify-between gap-2">
                      <span className="truncate text-main">{row.name}</span>
                      <span className="num-tabular font-semibold text-main">{row.count}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
            <Button variant="plain" className="inline-flex items-center gap-1 text-[11px]" onClick={() => navigate('/students')}>
              <span>Roster</span>
              <ArrowRightIcon />
            </Button>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="p-4 pb-2">
            <span className="text-xs font-medium text-sub">Tuition Outstanding</span>
            {data.kpis.tuition ? (
              <>
                <div className="num-tabular mt-1 text-xl font-bold text-main">
                  {formatLrd(data.kpis.tuition.outstanding_lrd)}
                </div>
                {showUsd ? (
                  <p className="num-tabular text-[11px] text-sub">
                    {formatUsdEquivalent(data.kpis.tuition.outstanding_lrd, fx!)}
                  </p>
                ) : null}
                <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {data.kpis.tuition.exam_hold_count} students on exam hold
                </span>
              </>
            ) : (
              <p className="mt-2 text-xs text-sub">Finance metrics are hidden for this role.</p>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <span className="text-xs font-medium text-sub">Today&apos;s Attendance</span>
          <div className="num-tabular mt-1 text-xl font-bold text-main">{data.kpis.attendance_today.rate_pct}%</div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-sub">Roll-Call Present</span>
            <span className="num-tabular font-semibold text-main">
              {data.kpis.attendance_today.present} / {data.kpis.attendance_today.total}
            </span>
          </div>
          <div className="crm-subtle mt-2 h-2 w-full overflow-hidden rounded-full">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, data.kpis.attendance_today.rate_pct)}%`,
                backgroundColor: 'var(--brand-primary)',
              }}
            />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <Card className="flex flex-col p-5 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b crm-border pb-4">
            <div>
              <h2 className="text-sm font-semibold text-main">6-Period Attendance & Tuition Index</h2>
              <p className="mt-0.5 text-xs text-sub">Marking period attendance vs. LRD fee collection rate</p>
            </div>
            <Subtabs tabs={COMBO_TABS} value={comboTab} onChange={setComboTab} />
          </div>
          <ComboChart points={combo} />
          <div className="mt-2 grid grid-cols-4 gap-2 border-t crm-border pt-4 text-center">
            <div className="crm-subtle rounded p-2">
              <div className="num-tabular text-sm font-bold text-main">{avg(combo, 'attendance_pct')}%</div>
              <div className="text-[11px] text-sub">School Avg</div>
            </div>
            <div className="crm-subtle rounded p-2">
              <div className="num-tabular text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {avg(combo, 'collection_pct')}%
              </div>
              <div className="text-[11px] text-sub">Collected</div>
            </div>
            <div className="crm-subtle rounded p-2">
              <div className="num-tabular text-sm font-bold text-main">{data.kpis.waec_ready}</div>
              <div className="text-[11px] text-sub">WAEC Ready</div>
            </div>
            <div className="crm-subtle rounded p-2">
              <div className="num-tabular text-sm font-bold text-main">{data.kpis.open_admissions}</div>
              <div className="text-[11px] text-sub">Open Admissions</div>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col justify-between space-y-4 p-5 lg:col-span-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b crm-border pb-3">
              <div>
                <h2 className="text-sm font-semibold text-main">Campus Tasks & MoE Alerts</h2>
                <p className="mt-0.5 text-xs text-sub">Principal action items & WAEC compliance</p>
              </div>
            </div>
            <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
              {data.alerts.uncovered_count === 0 &&
              data.alerts.waec_unpaid.length === 0 &&
              data.alerts.waec_missing_docs.length === 0 &&
              data.alerts.clearance_holds.length === 0 ? (
                <p className="text-xs text-sub">No urgent campus tasks right now.</p>
              ) : null}
              {data.alerts.uncovered_count > 0 ? (
                <div className="rounded-lg border crm-border p-3 text-xs">
                  <Badge tone="warn">{data.alerts.uncovered_count} uncovered bell slots</Badge>
                  <p className="mt-1.5 font-semibold text-main">Teachers absent without a substitute today.</p>
                  <Button
                    variant="secondary"
                    className="mt-2 px-2.5 py-1 text-[11px]"
                    onClick={() => navigate('/classes?tab=timetable')}
                  >
                    Open Timetable
                  </Button>
                </div>
              ) : null}
              {data.alerts.waec_unpaid.length > 0 || data.alerts.waec_missing_docs.length > 0 ? (
                <div className="rounded-lg border border-amber-200/60 bg-amber-50/40 p-3 dark:bg-amber-950/15">
                  <Badge tone="warn">WAEC / WASSCE Deadline</Badge>
                  <div className="mt-1.5 text-xs font-semibold text-main">
                    {data.alerts.waec_unpaid.length} unpaid fee
                    {data.alerts.waec_unpaid.length === 1 ? '' : 's'}
                    {data.alerts.waec_missing_docs.length
                      ? ` · ${data.alerts.waec_missing_docs.length} missing documents`
                      : ''}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <Button
                      className="px-2.5 py-1 text-[11px]"
                      onClick={() => navigate('/grades?subtab=waec&readiness=attention')}
                    >
                      Inspect WAEC
                    </Button>
                    {data.meta.can_see_finance ? (
                      <Button variant="secondary" className="px-2.5 py-1 text-[11px]" onClick={() => navigate('/fees')}>
                        Open Fees
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              {data.alerts.clearance_holds.length > 0 ? (
                <div className="rounded-lg border crm-border p-3 text-xs">
                  <Badge tone="danger">{data.alerts.clearance_holds.length} clearance holds</Badge>
                  <p className="mt-1.5 text-main">Overdue balances are blocking exam clearance.</p>
                </div>
              ) : null}
            </div>
          </div>
          {showAiBar ? (
            <div className="border-t crm-border pt-3">
              <form
                className="flex gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault()
                  void submitDashboardAi('custom_query')
                }}
              >
                <input
                  type="text"
                  value={aiQuery}
                  onChange={(event) => setAiQuery(event.target.value)}
                  maxLength={1000}
                  placeholder="Ask Gojo about grades, arrears, or attendance..."
                  className="crm-input min-w-0 flex-1 px-2.5 py-1.5 text-xs"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  className="shrink-0 px-2.5 py-1.5 text-xs"
                  disabled={aiBusy}
                >
                  {aiBusy ? 'Asking…' : 'Ask'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="shrink-0 px-2.5 py-1.5 text-xs"
                  disabled={aiBusy}
                  onClick={() => void submitDashboardAi('daily_briefing')}
                >
                  Briefing
                </Button>
              </form>
              {aiUnconfigured ? (
                <div className="mt-2 rounded border border-amber-300/70 bg-amber-50/60 p-2.5 text-[11px] text-main dark:border-amber-800 dark:bg-amber-950/30">
                  <span className="font-semibold">Gojo is not configured:</span> {aiUnconfigured}
                </div>
              ) : aiError ? (
                <div className="mt-2 rounded crm-subtle p-2.5 text-[11px] text-rose-600 dark:text-rose-400">
                  {aiError}
                </div>
              ) : aiAnswer ? (
                <div className="mt-2 space-y-2 rounded crm-subtle p-2.5 text-[11px] leading-relaxed text-body">
                  <div className="max-h-36 overflow-y-auto whitespace-pre-wrap">{aiAnswer}</div>
                  <div className="flex justify-end">
                    <Button
                      variant="plain"
                      className="text-[11px] font-medium"
                      onClick={() =>
                        openAiModalWithSeed({
                          actionType: aiLastAction,
                          prompt: aiLastPrompt,
                          answer: aiAnswer,
                          pane: 'dashboard',
                        })
                      }
                    >
                      Continue in Gojo
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 rounded crm-subtle p-2.5 text-[11px] leading-relaxed text-body">
                  Scoped to{' '}
                  <strong className="text-main">
                    {user ? `${user.display_name} (${roleLabel(role)})` : roleLabel(role)}
                  </strong>
                  .
                </div>
              )}
            </div>
          ) : null}
        </Card>

        <Card className="flex flex-col p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-main">Tuition Collected</span>
            <Badge tone="success">LRD · MoMo & Bank</Badge>
          </div>
          {cashflow && data.cashflow ? (
            <>
              <div className="num-tabular mt-3 text-2xl font-bold text-main">{formatLrd(cashflow.total_lrd)}</div>
              {showUsd && data.cashflow.lrd_per_usd != null ? (
                <div className="num-tabular mt-0.5 text-[11px] text-sub">
                  {formatUsdEquivalent(cashflow.total_lrd, data.cashflow.lrd_per_usd)} (1 USD ={' '}
                  {data.cashflow.lrd_per_usd} LRD)
                </div>
              ) : null}
              <div className="mt-4">
                <Subtabs tabs={CASH_TABS} value={cashTab} onChange={setCashTab} />
              </div>
              <CashflowChart methods={cashflow.methods} />
              <div className="space-y-1.5 border-t crm-border pt-3 text-xs">
                {cashflow.methods.map((row) => (
                  <div key={row.method} className="flex items-center justify-between">
                    <span className="text-sub">{row.label}</span>
                    <span className="num-tabular font-semibold text-main">{row.pct}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-3 text-xs text-sub">Collections are hidden for this role.</p>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="flex flex-col justify-between p-5 lg:col-span-7">
          <div>
            <div className="flex items-center justify-between border-b crm-border pb-3">
              <div>
                <h2 className="text-sm font-semibold text-main">Student Performance & Clearance Watchlist</h2>
                <p className="mt-0.5 text-xs text-sub">Click any student to open the inspector.</p>
              </div>
              <Button variant="plain" className="inline-flex items-center gap-1 text-xs" onClick={() => navigate('/students')}>
                <span>Open Roster</span>
                <ArrowRightIcon />
              </Button>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                    <th className="py-2.5 pr-3">Student & Grade</th>
                    <th className="px-2 py-2.5">Homeroom</th>
                    <th className="px-2 py-2.5">LRD Balance</th>
                    <th className="py-2.5 pl-2 text-right">Exam Clearance</th>
                  </tr>
                </thead>
                <tbody className="divide-y crm-border text-xs">
                  {data.watchlist.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-4 text-sub">
                        No students on the watchlist.
                      </td>
                    </tr>
                  ) : (
                    data.watchlist.map((row) => (
                      <tr
                        key={row.id}
                        className="crm-hover cursor-pointer"
                        onClick={() => navigate(`/students/${row.id}`)}
                      >
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-main">{row.full_name}</div>
                          <div className="text-[11px] text-sub">
                            {row.student_code}
                            {row.grade ? ` · ${row.grade}` : ''}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-main">{row.homeroom || '—'}</td>
                        <td className="num-tabular px-2 py-2.5 text-main">
                          {row.lrd_balance_lrd == null ? '—' : formatLrd(row.lrd_balance_lrd)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          {row.exam_clearance ? (
                            <Badge tone={row.exam_clearance === 'cleared' ? 'success' : 'danger'}>
                              {row.exam_clearance}
                            </Badge>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t crm-border pt-3 text-xs">
            <div className="flex min-w-0 items-center space-x-2 truncate">
              <Badge tone="info">Latest Log</Badge>
              <span className="truncate text-sub">
                {data.audit_headline?.headline || 'No recent audit activity.'}
              </span>
            </div>
            {canSeeAudit(role) ? (
              <button
                type="button"
                className="ml-2 inline-flex shrink-0 items-center gap-1 font-medium hover:underline"
                style={{ color: 'var(--brand-text)' }}
                onClick={() => openAuditDrawer({ tab: 'log' })}
              >
                <span>Campus Log</span>
                <ArrowRightIcon />
              </button>
            ) : null}
          </div>
        </Card>

        <Card className="flex flex-col justify-between space-y-4 p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b crm-border pb-3">
              <div>
                <h2 className="text-sm font-semibold text-main">Monrovia Catchment & Bus Corridors</h2>
                <p className="mt-0.5 text-xs text-sub">Student distribution across Greater Monrovia zones</p>
              </div>
            </div>
            <div className="mt-3 space-y-2.5 text-xs">
              {data.catchment.length === 0 ? (
                <p className="text-xs text-sub">No catchment data yet.</p>
              ) : (
                data.catchment.map((zone, index) => (
                  <button
                    key={zone.name}
                    type="button"
                    className="w-full text-left"
                    onClick={() => navigate(`/students?catchment=${encodeURIComponent(zone.name)}`)}
                  >
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-main">{zone.name}</span>
                      <span className="num-tabular font-semibold text-main">{zone.pct}%</span>
                    </div>
                    <div className="crm-subtle h-1.5 w-full overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, zone.pct)}%`,
                          backgroundColor: ZONE_COLORS[index % ZONE_COLORS.length],
                        }}
                      />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
          <div className="border-t crm-border pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-main">Open Admissions</span>
              <Button variant="plain" className="inline-flex items-center gap-1 text-[11px]" onClick={() => navigate('/admissions')}>
                <span>Admissions</span>
                <ArrowRightIcon />
              </Button>
            </div>
            <p className="text-xs text-sub">
              {data.kpis.open_admissions === 0
                ? 'No open applicants.'
                : `${data.kpis.open_admissions} applicants are still in the pipeline.`}
            </p>
          </div>
        </Card>
      </div>
      <MyPayslipsCard showUsd={preferences.showUsd} />
    </div>
  )
}

function avg(points: DashboardComboPoint[], key: 'attendance_pct' | 'collection_pct') {
  if (!points.length) return '0.0'
  const total = points.reduce((sum, row) => sum + row[key], 0)
  return (total / points.length).toFixed(1)
}

function ComboChart({ points }: { points: DashboardComboPoint[] }) {
  const width = 520
  const height = 180
  const pad = 28
  const max = Math.max(100, ...points.flatMap((row) => [row.attendance_pct, row.collection_pct]))
  const step = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0
  function y(value: number) {
    return height - pad - (value / max) * (height - pad * 2)
  }
  function path(key: 'attendance_pct' | 'collection_pct') {
    if (!points.length) return ''
    return points
      .map((row, index) => `${index === 0 ? 'M' : 'L'} ${pad + index * step} ${y(row[key])}`)
      .join(' ')
  }
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-4 h-44 w-full overflow-visible">
      <path d={path('attendance_pct')} fill="none" stroke="#3b82f6" strokeWidth="2.5" />
      <path d={path('collection_pct')} fill="none" stroke="#10b981" strokeWidth="2.5" strokeDasharray="4 3" />
      {points.map((row, index) => (
        <g key={row.label}>
          <circle cx={pad + index * step} cy={y(row.attendance_pct)} r="3.5" fill="#3b82f6" />
          <text x={pad + index * step} y={height - 8} textAnchor="middle" className="fill-current text-[10px]" style={{ fill: 'var(--text-secondary, #64748b)' }}>
            {row.label}
          </text>
        </g>
      ))}
    </svg>
  )
}

function CashflowChart({ methods }: { methods: DashboardCashflow['methods'] }) {
  const width = 260
  const height = 120
  const gap = 12
  const barWidth = (width - gap * (methods.length + 1)) / Math.max(methods.length, 1)
  const max = Math.max(1, ...methods.map((row) => row.amount_lrd))
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-4 h-32 w-full overflow-visible">
      {methods.map((row, index) => {
        const h = (row.amount_lrd / max) * (height - 24)
        const x = gap + index * (barWidth + gap)
        return (
          <rect
            key={row.method}
            x={x}
            y={height - 16 - h}
            width={barWidth}
            height={h}
            rx="4"
            fill={ZONE_COLORS[index % ZONE_COLORS.length]}
          />
        )
      })}
    </svg>
  )
}
