import { useEffect, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'
import {
  fetchAdmissionsTrends,
  type AdmissionsTrendsResponse,
} from '../../service/admissions.ts'
import { isApiError } from '../../service/apiClient.ts'
import { stageTone } from './admissionsBadges.ts'

const GENDER_COLORS: Record<string, string> = {
  female: '#3b82f6',
  male: '#10b981',
}

const FUNNEL_COLORS: Record<string, string> = {
  inquiry: '#64748b',
  application: '#6366f1',
  placement_test: '#8b5cf6',
  accepted: '#0ea5e9',
  enrolled: '#10b981',
  waitlisted: '#f59e0b',
  declined: '#ef4444',
}

export function AdmissionsTrendsTab({
  campusId,
  academicYearId,
  reloadKey = 0,
}: {
  campusId: string
  academicYearId: string
  reloadKey?: number
}) {
  const [data, setData] = useState<AdmissionsTrendsResponse | null>(null)
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [localRetry, setLocalRetry] = useState(0)
  const requestKey = `${campusId}|${academicYearId}|${reloadKey}|${localRetry}`
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let cancelled = false
    void fetchAdmissionsTrends({
      campus_id: campusId || undefined,
      academic_year_id: academicYearId || undefined,
    })
      .then((res) => {
        if (cancelled) return
        setError('')
        setData(res)
        setLoadedKey(requestKey)
      })
      .catch((err) => {
        if (cancelled) return
        setData(null)
        setError(isApiError(err) ? err.detail : 'Unable to load admissions trend analytics.')
        setLoadedKey(requestKey)
      })
    return () => {
      cancelled = true
    }
  }, [campusId, academicYearId, requestKey])

  if (error) {
    return <ErrorState onRetry={() => setLocalRetry((k) => k + 1)}>{error}</ErrorState>
  }
  if (loading && !data) {
    return <LoadingState variant="card" label="Loading live admissions analytics..." />
  }
  if (!data) {
    return <EmptyState>No admissions trend data available.</EmptyState>
  }

  const { kpis, gender_distribution, stage_funnel, campus_breakdown, division_breakdown, monthly_intake } = data
  const activeFunnel = stage_funnel.filter((row) => !row.is_archived)
  const archivedFunnel = stage_funnel.filter((row) => row.is_archived)
  const maxStage = Math.max(1, ...activeFunnel.map((row) => row.count))
  const totalGender = gender_distribution.reduce((sum, row) => sum + row.count, 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="p-4">
          <div className="text-[11px] text-sub">Total Applications</div>
          <div className="num-tabular mt-1 text-xl font-bold text-main">
            {kpis.total_applications}
          </div>
          <div className="mt-0.5 text-[11px] text-sub">
            {kpis.active_pipeline_count} active in pipeline
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-sub">Approval Rate</div>
          <div className="num-tabular mt-1 text-xl font-bold text-main">
            {kpis.approval_rate_pct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-sub">
            {kpis.accepted_count} accepted or enrolled
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-sub">Enrollment Conversion</div>
          <div className="num-tabular mt-1 text-xl font-bold text-main">
            {kpis.enrollment_conversion_rate_pct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-sub">
            {kpis.enrolled_count} enrolled total
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-sub">Offer-to-Enrolled Yield</div>
          <div className="num-tabular mt-1 text-xl font-bold text-main">
            {kpis.acceptance_to_enrollment_rate_pct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-sub">
            {kpis.accepted_only_count} awaiting enrollment
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-sub">Avg Placement Score</div>
          <div className="num-tabular mt-1 text-xl font-bold text-main">
            {kpis.avg_placement_score != null ? `${kpis.avg_placement_score.toFixed(1)}%` : '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-sub">
            {kpis.waitlisted_count} waitlisted · {kpis.declined_count} declined
          </div>
        </Card>
      </div>

      {kpis.total_applications === 0 ? (
        <Card className="p-6">
          <EmptyState>
            No admissions records match the selected campus and academic year filters.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="space-y-3 p-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-main">Monthly Admissions Intake</h2>
                  <p className="text-[11px] text-sub">
                    Rolling 12-month live intake series (applications vs. enrolled)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-sub">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: '#3b82f6' }} />
                    Applications
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: '#10b981' }} />
                    Enrolled
                  </span>
                </div>
              </div>
              <MonthlyIntakeChart points={monthly_intake} />
            </Card>

            <Card className="space-y-3 p-4">
              <div>
                <h2 className="text-sm font-semibold text-main">Gender Ratio</h2>
                <p className="text-[11px] text-sub">Applicant distribution across current filters</p>
              </div>
              <div className="flex items-center justify-center py-2">
                <GenderDoughnut distribution={gender_distribution} total={totalGender} />
              </div>
              <div className="space-y-2 text-xs">
                {gender_distribution.map((row) => (
                  <div
                    key={row.gender}
                    className="crm-subtle flex items-center justify-between rounded-lg px-3 py-2"
                  >
                    <span className="inline-flex items-center gap-2 font-medium text-main">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: GENDER_COLORS[row.gender] ?? '#64748b' }}
                      />
                      {row.label}
                    </span>
                    <span className="num-tabular text-body">
                      {row.count} ({row.pct.toFixed(1)}%)
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="space-y-3 p-4">
              <div>
                <h2 className="text-sm font-semibold text-main">Stage Funnel</h2>
                <p className="text-[11px] text-sub">Distribution across the 5-stage admissions pipeline</p>
              </div>
              <div className="space-y-2.5 text-xs">
                {activeFunnel.map((row) => {
                  const widthPct = row.count === 0 ? 0 : Math.max(4, (row.count / maxStage) * 100)
                  return (
                    <div key={row.stage} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={stageTone(row.stage)}>{row.label}</Badge>
                        <span className="num-tabular text-body">
                          <span className="font-semibold text-main">{row.count}</span>{' '}
                          <span className="text-sub">({row.pct_of_total.toFixed(1)}%)</span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-700/60">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: FUNNEL_COLORS[row.stage] ?? '#3b82f6',
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="border-t crm-border pt-3 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase text-sub">Archived Statuses</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {archivedFunnel.map((row) => (
                    <div key={row.stage} className="crm-subtle flex items-center justify-between rounded-lg px-2.5 py-2">
                      <Badge tone={stageTone(row.stage)}>{row.label}</Badge>
                      <span className="num-tabular font-semibold text-main">{row.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="space-y-3 p-4">
              <div>
                <h2 className="text-sm font-semibold text-main">Campus Demand</h2>
                <p className="text-[11px] text-sub">Applications and enrollment conversion by campus</p>
              </div>
              {campus_breakdown.length === 0 ? (
                <EmptyState>No campus demand records yet.</EmptyState>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {campus_breakdown.map((row) => (
                    <div key={row.campus_id} className="crm-subtle space-y-1.5 rounded-lg p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-main">{row.campus_name}</span>
                        <span className="num-tabular text-main">
                          {row.total} <span className="text-sub">({row.share_pct.toFixed(1)}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-700/60">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, row.share_pct)}%`,
                            backgroundColor: 'var(--brand-primary, #3b82f6)',
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-sub num-tabular">
                        <span>{row.accepted} accepted · {row.enrolled} enrolled</span>
                        <span>{row.conversion_rate_pct.toFixed(1)}% conv.</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="space-y-3 p-4">
              <div>
                <h2 className="text-sm font-semibold text-main">Division Demand</h2>
                <p className="text-[11px] text-sub">Target grade demand across academic divisions</p>
              </div>
              {division_breakdown.length === 0 ? (
                <EmptyState>No division demand records yet.</EmptyState>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {division_breakdown.map((row) => (
                    <div key={row.division_id} className="crm-subtle space-y-1.5 rounded-lg p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-main">{row.division_name}</span>
                        <span className="num-tabular text-main">
                          {row.total} <span className="text-sub">({row.share_pct.toFixed(1)}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-700/60">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, row.share_pct)}%`,
                            backgroundColor: '#6366f1',
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-sub num-tabular">
                        <span>{row.accepted} accepted · {row.enrolled} enrolled</span>
                        <span>{row.conversion_rate_pct.toFixed(1)}% conv.</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}

function MonthlyIntakeChart({
  points,
}: {
  points: AdmissionsTrendsResponse['monthly_intake']
}) {
  const width = 640
  const height = 210
  const padLeft = 28
  const padRight = 10
  const padTop = 14
  const padBottom = 30
  const chartW = width - padLeft - padRight
  const chartH = height - padTop - padBottom
  const rawMax = Math.max(1, ...points.flatMap((p) => [p.applications, p.enrolled]))
  const maxVal = rawMax <= 2 ? rawMax : Math.ceil(rawMax / 2) * 2
  const slotW = chartW / Math.max(points.length, 1)
  const barW = Math.min(18, Math.max(6, (slotW - 10) / 2))

  const tickValues = Array.from(new Set([0, maxVal / 2, maxVal]))

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-52 w-full min-w-[460px] overflow-visible">
        {tickValues.map((tick) => {
          const y = padTop + chartH - (tick / maxVal) * chartH
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.12"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="num-tabular text-[10px]"
                style={{ fill: 'var(--text-secondary, #64748b)' }}
              >
                {tick}
              </text>
            </g>
          )
        })}

        {points.map((point, index) => {
          const centerX = padLeft + index * slotW + slotW / 2
          const appH = (point.applications / maxVal) * chartH
          const enrH = (point.enrolled / maxVal) * chartH
          return (
            <g key={point.month}>
              <rect
                x={centerX - barW - 1}
                y={padTop + chartH - appH}
                width={barW}
                height={Math.max(appH, point.applications > 0 ? 2 : 0)}
                rx="3"
                fill="#3b82f6"
              >
                <title>{`${point.label}: ${point.applications} applications`}</title>
              </rect>
              <rect
                x={centerX + 1}
                y={padTop + chartH - enrH}
                width={barW}
                height={Math.max(enrH, point.enrolled > 0 ? 2 : 0)}
                rx="3"
                fill="#10b981"
              >
                <title>{`${point.label}: ${point.enrolled} enrolled`}</title>
              </rect>
              <text
                x={centerX}
                y={height - 10}
                textAnchor="middle"
                className="text-[10px]"
                style={{ fill: 'var(--text-secondary, #64748b)' }}
              >
                {point.label}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function GenderDoughnut({
  distribution,
  total,
}: {
  distribution: AdmissionsTrendsResponse['gender_distribution']
  total: number
}) {
  const size = 148
  const stroke = 20
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const segments = distribution.reduce<
    { gender: string; label: string; count: number; pct: number; dash: number; offset: number; next: number }[]
  >((acc, row) => {
    const start = acc.length > 0 ? acc[acc.length - 1].next : 0
    const fraction = total > 0 ? row.count / total : 0
    acc.push({
      ...row,
      dash: fraction * circumference,
      offset: -start * circumference,
      next: start + fraction,
    })
    return acc
  }, [])

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.1"
        strokeWidth={stroke}
      />
      {total > 0
        ? segments.map((row) => (
            <circle
              key={row.gender}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={GENDER_COLORS[row.gender] ?? '#64748b'}
              strokeWidth={stroke}
              strokeDasharray={`${row.dash} ${circumference - row.dash}`}
              strokeDashoffset={row.offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            >
              <title>{`${row.label}: ${row.count} (${row.pct.toFixed(1)}%)`}</title>
            </circle>
          ))
        : null}
      <text
        x="50%"
        y="48%"
        textAnchor="middle"
        className="num-tabular text-lg font-bold"
        style={{ fill: 'var(--text-primary, #0f172a)' }}
      >
        {total}
      </text>
      <text
        x="50%"
        y="61%"
        textAnchor="middle"
        className="text-[10px]"
        style={{ fill: 'var(--text-secondary, #64748b)' }}
      >
        Applicants
      </text>
    </svg>
  )
}
