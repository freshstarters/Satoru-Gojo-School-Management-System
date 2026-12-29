import { useEffect, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { downloadStudentReportCard, type ReportScope } from '../../service/grades.ts'
import {
  fetchChildGrades,
  type PortalChildGrades,
} from '../../service/parentPortal.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { Select } from '../Select.tsx'
import { ClearanceBadge } from './portalShared.tsx'
import { standingTone, waecTone } from './portalBadges.ts'
import { LoadingState } from '../LoadingState.tsx'

const SCOPE_OPTIONS = [
  { value: 'annual', label: 'Annual Report Card' },
  { value: 'semester_1', label: 'Semester 1 Report Card' },
  { value: 'semester_2', label: 'Semester 2 Report Card' },
  { value: 'period', label: 'Marking Period Report Card' },
]

const PERIOD_COLUMNS = [
  { code: 'P1', label: 'P1' },
  { code: 'P2', label: 'P2' },
  { code: 'P3', label: 'P3' },
  { code: 'SEM1_EXAM', label: 'S1 Ex' },
  { code: 'P4', label: 'P4' },
  { code: 'P5', label: 'P5' },
  { code: 'P6', label: 'P6' },
  { code: 'SEM2_EXAM', label: 'S2 Ex' },
]

export function ParentGradesTab({ studentId }: { studentId: string }) {
  const [data, setData] = useState<PortalChildGrades | null>(null)
  const [scope, setScope] = useState<ReportScope>('annual')
  const [periodId, setPeriodId] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const loading = loadedId !== studentId

  useEffect(() => {
    let cancelled = false
    void fetchChildGrades(studentId)
      .then((res) => {
        if (cancelled) return
        setError('')
        setData(res)
        if (res.periods.length > 0) {
          setPeriodId(res.periods[0].id)
        }
        setLoadedId(studentId)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load grades.')
          setLoadedId(studentId)
        }
      })
    return () => {
      cancelled = true
    }
  }, [studentId])

  async function handleDownload() {
    if (!data || data.report_card.blocked) return
    setDownloading(true)
    try {
      await downloadStudentReportCard(studentId, {
        scope,
        marking_period_id: scope === 'period' ? periodId : undefined,
      })
      pushToast('Report card PDF downloaded.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to download report card.', 'danger')
    } finally {
      setDownloading(false)
    }
  }

  if (loading) {
    return <LoadingState variant="card" label="Loading grades..." />
  }
  if (error) {
    return <ErrorState>{error}</ErrorState>
  }
  if (!data) {
    return <EmptyState>No grade records available for this child.</EmptyState>
  }

  const { term_summary: term, subjects, waec, report_card, periods } = data

  return (
    <div className="space-y-4">
      {report_card.blocked ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">
              Report Card Download Withheld — Business Manager Clearance Hold
            </span>
            <ClearanceBadge status={report_card.clearance_status} />
          </div>
          <p className="mt-1">{report_card.reason}</p>
        </div>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Overall Standing</div>
          <div className="flex items-center gap-2">
            <span className="num-tabular text-xl font-semibold text-main">
              {term?.yearly_avg != null ? `${term.yearly_avg.toFixed(1)}%` : '—'}
            </span>
            {term?.standing_label ? (
              <Badge tone={standingTone(term.standing)}>{term.standing_label}</Badge>
            ) : null}
          </div>
          <div className="text-[11px] text-sub">
            Sem 1: {term?.sem1_avg != null ? `${term.sem1_avg.toFixed(1)}%` : '—'} · Sem 2:{' '}
            {term?.sem2_avg != null ? `${term.sem2_avg.toFixed(1)}%` : '—'}
            {term?.rank != null ? ` · Rank #${term.rank}` : ''}
          </div>
        </Card>

        <Card className="space-y-2 p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-main">Official PDF Report Card</div>
              <div className="text-[11px] text-sub">
                Pass threshold: {data.pass_threshold}% · Honor Roll: {data.honor_roll_threshold}%
              </div>
            </div>
            <ClearanceBadge status={report_card.clearance_status} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-56">
              <Select
                ariaLabel="Report card scope"
                value={scope}
                options={SCOPE_OPTIONS}
                onChange={(val) => setScope(val as ReportScope)}
              />
            </div>
            {scope === 'period' && periods.length > 0 ? (
              <div className="w-44">
                <Select
                  ariaLabel="Marking period"
                  value={periodId}
                  options={periods.map((p) => ({ value: p.id, label: p.label }))}
                  onChange={setPeriodId}
                />
              </div>
            ) : null}
            <Button
              variant="primary"
              className="px-3 py-1.5 text-xs"
              disabled={downloading || report_card.blocked}
              onClick={() => void handleDownload()}
            >
              {report_card.blocked
                ? 'Download Blocked (Hold)'
                : downloading
                  ? 'Preparing PDF...'
                  : 'Download PDF Report Card'}
            </Button>
          </div>
        </Card>
      </div>

      {waec ? (
        <Card className="space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-main">
                {waec.exam_level_label} Readiness
              </h3>
              <p className="text-[11px] text-sub">
                Candidate No: {waec.candidate_number || 'Pending'} · Registered Subjects:{' '}
                {waec.registered_subjects.length > 0
                  ? waec.registered_subjects.join(', ')
                  : 'None'}
              </p>
            </div>
            <Badge tone={waecTone(waec.readiness_status)}>{waec.readiness_status_label}</Badge>
          </div>
        </Card>
      ) : null}

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Subject</th>
                {PERIOD_COLUMNS.map((col) => (
                  <th key={col.code} className="px-2.5 py-3 text-right">
                    {col.label}
                  </th>
                ))}
                <th className="px-3 py-3 text-right">S1 Avg</th>
                <th className="px-3 py-3 text-right">S2 Avg</th>
                <th className="px-3 py-3 text-right">Yearly</th>
                <th className="px-4 py-3">Standing</th>
              </tr>
            </thead>
            <tbody className="divide-y crm-border text-xs">
              {subjects.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-4 py-6">
                    <EmptyState>No subject grades recorded yet.</EmptyState>
                  </td>
                </tr>
              ) : (
                subjects.map((row) => (
                  <tr key={row.subject_id} className="crm-hover">
                    <td className="px-4 py-3">
                      <div className="font-medium text-main">{row.subject_name}</div>
                      {row.teacher_name ? (
                        <div className="text-[11px] text-sub">{row.teacher_name}</div>
                      ) : null}
                    </td>
                    {PERIOD_COLUMNS.map((col) => {
                      const val = row.scores[col.code]
                      return (
                        <td key={col.code} className="num-tabular px-2.5 py-3 text-right text-body">
                          {val != null ? val.toFixed(0) : '—'}
                        </td>
                      )
                    })}
                    <td className="num-tabular px-3 py-3 text-right font-medium text-body">
                      {row.sem1_avg != null ? row.sem1_avg.toFixed(1) : '—'}
                    </td>
                    <td className="num-tabular px-3 py-3 text-right font-medium text-body">
                      {row.sem2_avg != null ? row.sem2_avg.toFixed(1) : '—'}
                    </td>
                    <td className="num-tabular px-3 py-3 text-right font-semibold text-main">
                      {row.yearly_avg != null ? `${row.yearly_avg.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {row.standing_label ? (
                        <Badge tone={standingTone(row.standing)}>{row.standing_label}</Badge>
                      ) : (
                        <span className="text-sub">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
