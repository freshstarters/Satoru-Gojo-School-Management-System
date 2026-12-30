import { useEffect, useState } from 'react'
import { isApiError } from '../../service/apiClient.ts'
import {
  fetchChildOverview,
  type PortalChildOverview,
} from '../../service/parentPortal.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { ClearanceBadge, DualMoney } from './portalShared.tsx'
import { standingTone, waecTone } from './portalBadges.ts'
import { dispositionTone } from '../clinic/clinicBadges.ts'
import { LoadingState } from '../LoadingState.tsx'

export function ParentOverviewTab({
  studentId,
  showUsd,
  onSelectTab,
}: {
  studentId: string
  showUsd: boolean
  onSelectTab: (tabId: string) => void
}) {
  const [data, setData] = useState<PortalChildOverview | null>(null)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const loading = loadedId !== studentId

  useEffect(() => {
    let cancelled = false
    void fetchChildOverview(studentId)
      .then((res) => {
        if (!cancelled) {
          setError('')
          setData(res)
          setLoadedId(studentId)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load child overview.')
          setLoadedId(studentId)
        }
      })
    return () => {
      cancelled = true
    }
  }, [studentId])

  if (loading) {
    return <LoadingState variant="card" label="Loading overview..." />
  }
  if (error) {
    return <ErrorState>{error}</ErrorState>
  }
  if (!data) {
    return <EmptyState>No overview data available for this child.</EmptyState>
  }

  const {
    student,
    term_summary: term,
    attendance,
    waec,
    report_card,
    bus_assignment,
    library,
    recent_conduct,
    welfare_summary: welfare,
    recent_clinic_visits: clinicVisits = [],
    lrd_per_usd,
  } = data

  return (
    <div className="space-y-4">
      {report_card.blocked ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          <div className="font-semibold">Business Manager Clearance Hold</div>
          <p className="mt-1">{report_card.reason}</p>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sub">
            Attendance Rate
          </div>
          <div className="num-tabular text-xl font-semibold text-main">
            {attendance.attendance_pct != null ? `${attendance.attendance_pct}%` : '—'}
          </div>
          <div className="text-[11px] text-sub">
            {attendance.present} present · {attendance.late} late · {attendance.absent} absent
          </div>
        </Card>

        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sub">
            Academic Standing
          </div>
          <div className="flex items-center gap-2">
            <span className="num-tabular text-xl font-semibold text-main">
              {term?.yearly_avg != null
                ? `${term.yearly_avg.toFixed(1)}%`
                : term?.sem1_avg != null
                  ? `${term.sem1_avg.toFixed(1)}%`
                  : '—'}
            </span>
            {term?.standing_label ? (
              <Badge tone={standingTone(term.standing)}>{term.standing_label}</Badge>
            ) : null}
          </div>
          <div className="text-[11px] text-sub">
            {term?.rank != null ? `Class Rank #${term.rank}` : 'Rank pending period lock'}
          </div>
        </Card>

        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sub">
            Tuition Balance
          </div>
          <DualMoney
            lrd={student.balance_lrd}
            lrdPerUsd={lrd_per_usd}
            showUsd={showUsd}
            className="text-xl font-semibold text-main"
          />
          <div className="flex items-center gap-1.5 text-[11px] text-sub">
            <span>Exam Clearance:</span>
            <ClearanceBadge status={student.clearance_status} />
          </div>
        </Card>

        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sub">
            Homeroom &amp; Campus
          </div>
          <div className="truncate text-sm font-semibold text-main">
            {student.classroom_name || 'Unassigned'}
          </div>
          <div className="truncate text-[11px] text-sub">
            {student.campus_name}
            {student.homeroom_teacher_name ? ` · ${student.homeroom_teacher_name}` : ''}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {waec ? (
          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-main">WAEC Readiness Status</h2>
                <p className="text-[11px] text-sub">{waec.exam_level_label}</p>
              </div>
              <Badge tone={waecTone(waec.readiness_status)}>
                {waec.readiness_status_label}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="crm-subtle rounded-lg p-2.5">
                <div className="text-[11px] text-sub">Candidate No.</div>
                <div className="num-tabular font-medium text-main">
                  {waec.candidate_number || 'Pending'}
                </div>
              </div>
              <div className="crm-subtle rounded-lg p-2.5">
                <div className="text-[11px] text-sub">Exam Fee Status</div>
                <div className="font-medium text-main">{waec.exam_fee_status_label}</div>
              </div>
              <div className="crm-subtle rounded-lg p-2.5">
                <div className="text-[11px] text-sub">Mock Exam Avg</div>
                <div className="num-tabular font-medium text-main">
                  {waec.mock_avg != null ? `${waec.mock_avg.toFixed(1)}%` : '—'}
                </div>
              </div>
              <div className="crm-subtle rounded-lg p-2.5">
                <div className="text-[11px] text-sub">Documents</div>
                <div className="font-medium text-main">
                  {waec.documents_complete ? 'Complete' : waec.missing_document_label || 'Incomplete'}
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                onClick={() => onSelectTab('grades')}
              >
                View Grades &amp; Report Card
              </Button>
            </div>
          </Card>
        ) : null}

        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-main">Daily Bus &amp; Library</h2>
              <p className="text-[11px] text-sub">Campus transport and book circulation</p>
            </div>
          </div>
          <div className="space-y-2 text-xs">
            <div className="crm-subtle flex items-center justify-between rounded-lg p-3">
              <div>
                <div className="font-medium text-main">
                  {bus_assignment
                    ? `${bus_assignment.route_code} · ${bus_assignment.route_name}`
                    : 'No bus route assigned'}
                </div>
                <div className="text-[11px] text-sub">
                  {bus_assignment
                    ? `Stop: ${bus_assignment.stop_name}${
                        bus_assignment.pickup_time ? ` (${bus_assignment.pickup_time})` : ''
                      }`
                    : 'Contact administration to request transport.'}
                </div>
              </div>
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-[11px]"
                onClick={() => onSelectTab('transport')}
              >
                Details
              </Button>
            </div>

            <div className="crm-subtle flex items-center justify-between rounded-lg p-3">
              <div>
                <div className="font-medium text-main">
                  {library.active_loans} Active Library Loan{library.active_loans === 1 ? '' : 's'}
                </div>
                <div className="text-[11px] text-sub">
                  {library.overdue_loans > 0
                    ? `${library.overdue_loans} overdue item(s)`
                    : 'All borrowed books are in good standing'}
                </div>
              </div>
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-[11px]"
                onClick={() => onSelectTab('library')}
              >
                Library
              </Button>
            </div>
          </div>
        </Card>

        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-main">Recent Conduct &amp; Homeroom Notes</h2>
          </div>
          {recent_conduct.length === 0 ? (
            <p className="text-xs text-sub">No conduct notes recorded for this student.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {recent_conduct.map((note) => (
                <div key={note.id} className="crm-subtle rounded-lg p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={note.note_type === 'merit' ? 'success' : 'warn'}>
                      {note.note_type_label}
                    </Badge>
                    <span className="text-[11px] text-sub">
                      {formatMonroviaDateTime(note.created_at)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-body">{note.description}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-main">Campus Clinic &amp; Welfare</h2>
              <p className="text-[11px] text-sub">Read-only infirmary log and medical profile</p>
            </div>
            {welfare?.blood_group ? (
              <Badge tone="info">Blood {welfare.blood_group}</Badge>
            ) : null}
          </div>
          {welfare?.has_allergy_alert ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-800 dark:text-rose-200"
            >
              <span className="font-semibold">Recorded Allergies:</span> {welfare.allergies}
            </div>
          ) : null}
          {clinicVisits.length === 0 ? (
            <p className="text-xs text-sub">No clinic visits recorded for this student.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {clinicVisits.map((visit) => (
                <div key={visit.id} className="crm-subtle rounded-lg p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone={dispositionTone(visit.disposition)}>
                      {visit.disposition_label}
                    </Badge>
                    <span className="num-tabular text-[11px] text-sub">
                      {formatMonroviaDateTime(visit.visited_at)}
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium text-main">{visit.complaint}</p>
                  {visit.treatment ? (
                    <p className="mt-0.5 text-[11px] text-body">Care: {visit.treatment}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
