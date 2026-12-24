import { useMemo, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { downloadStudentReportCard, type ReportScope } from '../../service/grades.ts'
import type { PortalWaecReadiness } from '../../service/parentPortal.ts'
import type { StudentPortalGrades } from '../../service/studentPortal.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState } from '../EmptyState.tsx'
import { Select } from '../Select.tsx'
import { ClearanceBadge } from './portalShared.tsx'
import { standingTone, waecTone } from './portalBadges.ts'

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

export function StudentGradesTab({
  studentId,
  grades,
  waec,
}: {
  studentId: string
  grades: StudentPortalGrades
  waec: PortalWaecReadiness | null
}) {
  const lockedPeriods = useMemo(
    () => grades.periods.filter((p) => p.is_locked),
    [grades.periods],
  )
  const scopeOptions = useMemo(() => {
    const opts: { value: ReportScope; label: string }[] = []
    if (grades.published_scopes.annual) {
      opts.push({ value: 'annual', label: 'Annual Report Card' })
    }
    if (grades.published_scopes.semester_1) {
      opts.push({ value: 'semester_1', label: 'Semester 1 Report Card' })
    }
    if (grades.published_scopes.semester_2) {
      opts.push({ value: 'semester_2', label: 'Semester 2 Report Card' })
    }
    if (grades.published_scopes.period && lockedPeriods.length > 0) {
      opts.push({ value: 'period', label: 'Marking Period Report Card' })
    }
    return opts
  }, [grades.published_scopes, lockedPeriods.length])

  const [scope, setScope] = useState<ReportScope>(scopeOptions[0]?.value ?? 'annual')
  const [periodId, setPeriodId] = useState(lockedPeriods[0]?.id ?? '')
  const [downloading, setDownloading] = useState(false)

  const resolvedScope = scopeOptions.some((o) => o.value === scope)
    ? scope
    : (scopeOptions[0]?.value ?? 'annual')
  const resolvedPeriodId = lockedPeriods.some((p) => p.id === periodId)
    ? periodId
    : (lockedPeriods[0]?.id ?? '')

  const canDownload = !grades.report_card.blocked && scopeOptions.length > 0

  async function handleDownload() {
    if (!canDownload) return
    setDownloading(true)
    try {
      await downloadStudentReportCard(studentId, {
        scope: resolvedScope,
        marking_period_id: resolvedScope === 'period' ? resolvedPeriodId : undefined,
      })
      pushToast('Report card PDF downloaded.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to download report card.', 'danger')
    } finally {
      setDownloading(false)
    }
  }

  const { term_summary: term, subjects, report_card, has_unpublished_periods } = grades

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

      {has_unpublished_periods ? (
        <Card className="p-3.5 text-xs text-sub">
          Only published (locked) marking periods are shown below. Scores and class rank for
          unpublished periods remain hidden until finalized by school leadership.
        </Card>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Published Standing</div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="num-tabular text-xl font-semibold text-main">
              {term?.yearly_avg != null ? `${term.yearly_avg.toFixed(1)}%` : '—'}
            </span>
            {term?.standing_label ? (
              <Badge tone={standingTone(term.standing)}>{term.standing_label}</Badge>
            ) : null}
          </div>
          <div className="text-[11px] text-sub">
            {term?.rank != null ? `Class Rank #${term.rank}` : 'Rank pending full year lock'}
            {' · '}Pass mark {grades.pass_threshold}%
          </div>
        </Card>

        <Card className="space-y-2 p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-main">Report Card PDF</div>
              <div className="text-[11px] text-sub">
                Download official PDF report cards for published periods.
              </div>
            </div>
            <ClearanceBadge status={report_card.clearance_status} />
          </div>
          {scopeOptions.length === 0 ? (
            <p className="text-xs text-sub">
              No marking periods have been published yet for this academic year.
            </p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="w-full sm:w-56">
                <Select
                  ariaLabel="Report card scope"
                  value={resolvedScope}
                  options={scopeOptions}
                  onChange={(val) => setScope(val as ReportScope)}
                />
              </div>
              {resolvedScope === 'period' && lockedPeriods.length > 0 ? (
                <div className="w-full sm:w-44">
                  <Select
                    ariaLabel="Published marking period"
                    value={resolvedPeriodId}
                    options={lockedPeriods.map((p) => ({
                      value: p.id,
                      label: p.label,
                    }))}
                    onChange={setPeriodId}
                  />
                </div>
              ) : null}
              <Button
                className="px-3 py-1.5 text-xs"
                disabled={!canDownload || downloading}
                onClick={() => void handleDownload()}
              >
                {downloading
                  ? 'Preparing PDF...'
                  : report_card.blocked
                    ? 'Blocked (Hold)'
                    : 'Download PDF'}
              </Button>
            </div>
          )}
        </Card>
      </div>

      {waec ? (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-main">WAEC Readiness</h2>
              <p className="text-[11px] text-sub">{waec.exam_level_label}</p>
            </div>
            <Badge tone={waecTone(waec.readiness_status)}>{waec.readiness_status_label}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="crm-subtle rounded-lg p-2.5">
              <div className="text-[10px] uppercase text-sub">Candidate No.</div>
              <div className="num-tabular mt-0.5 font-medium text-main">
                {waec.candidate_number || 'Pending'}
              </div>
            </div>
            <div className="crm-subtle rounded-lg p-2.5">
              <div className="text-[10px] uppercase text-sub">Mock Average</div>
              <div className="num-tabular mt-0.5 font-medium text-main">
                {waec.mock_avg != null ? `${waec.mock_avg.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div className="crm-subtle rounded-lg p-2.5">
              <div className="text-[10px] uppercase text-sub">Exam Fee</div>
              <div className="mt-0.5 font-medium text-main">{waec.exam_fee_status_label}</div>
            </div>
            <div className="crm-subtle rounded-lg p-2.5">
              <div className="text-[10px] uppercase text-sub">Documents</div>
              <div className="mt-0.5 font-medium text-main">
                {waec.documents_complete
                  ? 'Complete'
                  : waec.missing_document_label || 'Incomplete'}
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {subjects.length === 0 ? (
        <EmptyState>No published subject grades are available yet.</EmptyState>
      ) : (
        <>
          {/* Mobile: stacked per-subject cards with zero horizontal overflow */}
          <div className="space-y-3 md:hidden">
            {subjects.map((sub) => (
              <Card key={sub.subject_id} className="space-y-2.5 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-main">{sub.subject_name}</div>
                    <div className="text-[11px] text-sub">
                      {sub.teacher_name || 'Instructor TBA'}
                    </div>
                  </div>
                  {sub.standing_label ? (
                    <Badge tone={standingTone(sub.standing)}>{sub.standing_label}</Badge>
                  ) : null}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {PERIOD_COLUMNS.map((col) => {
                    const val = sub.scores[col.code]
                    return (
                      <div key={col.code} className="crm-subtle rounded px-2 py-1.5 text-center">
                        <div className="text-[10px] text-sub">{col.label}</div>
                        <div className="num-tabular font-semibold text-main">
                          {val != null ? val.toFixed(0) : '—'}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t crm-border pt-2 text-[11px]">
                  <span className="num-tabular text-sub">
                    S1: <strong className="text-main">{sub.sem1_avg != null ? sub.sem1_avg.toFixed(1) : '—'}</strong>
                    {' · '}
                    S2: <strong className="text-main">{sub.sem2_avg != null ? sub.sem2_avg.toFixed(1) : '—'}</strong>
                  </span>
                  <span className="num-tabular font-semibold text-main">
                    Avg: {sub.yearly_avg != null ? `${sub.yearly_avg.toFixed(1)}%` : '—'}
                  </span>
                </div>
                {sub.remarks.length > 0 ? (
                  <div className="space-y-1 border-t crm-border pt-2 text-[11px] text-sub">
                    {sub.remarks.map((r) => (
                      <p key={`${sub.subject_id}-${r.period}`}>
                        <strong className="text-body">{r.period}:</strong> {r.remark}
                      </p>
                    ))}
                  </div>
                ) : null}
              </Card>
            ))}
          </div>

          {/* Desktop/Tablet: full grades matrix table */}
          <div className="crm-card hidden overflow-hidden md:block">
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
                    <th className="px-3 py-3 text-right">S1</th>
                    <th className="px-3 py-3 text-right">S2</th>
                    <th className="px-3 py-3 text-right">Avg</th>
                    <th className="px-4 py-3">Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y crm-border text-xs">
                  {subjects.map((sub) => (
                    <tr key={sub.subject_id} className="crm-hover">
                      <td className="px-4 py-3">
                        <div className="font-medium text-main">{sub.subject_name}</div>
                        <div className="text-[11px] text-sub">
                          {sub.teacher_name || 'Instructor TBA'}
                        </div>
                      </td>
                      {PERIOD_COLUMNS.map((col) => {
                        const val = sub.scores[col.code]
                        return (
                          <td key={col.code} className="num-tabular px-2.5 py-3 text-right text-body">
                            {val != null ? val.toFixed(0) : '—'}
                          </td>
                        )
                      })}
                      <td className="num-tabular px-3 py-3 text-right text-body">
                        {sub.sem1_avg != null ? sub.sem1_avg.toFixed(1) : '—'}
                      </td>
                      <td className="num-tabular px-3 py-3 text-right text-body">
                        {sub.sem2_avg != null ? sub.sem2_avg.toFixed(1) : '—'}
                      </td>
                      <td className="num-tabular px-3 py-3 text-right font-semibold text-main">
                        {sub.yearly_avg != null ? `${sub.yearly_avg.toFixed(1)}%` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        {sub.standing_label ? (
                          <Badge tone={standingTone(sub.standing)}>{sub.standing_label}</Badge>
                        ) : (
                          <span className="text-sub">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
