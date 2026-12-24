import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import type { StudentPortalMe } from '../../service/studentPortal.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState } from '../EmptyState.tsx'
import { ClearanceBadge, DualMoney } from './portalShared.tsx'
import { standingTone, waecTone } from './portalBadges.ts'

export function StudentOverviewTab({
  data,
  showUsd,
  onSelectTab,
}: {
  data: StudentPortalMe
  showUsd: boolean
  onSelectTab: (tabId: string) => void
}) {
  const { student, overview, waec, announcements } = data
  const term = overview.term_summary
  const attendance = overview.attendance
  const reportCard = overview.report_card
  const bus = overview.bus_assignment
  const library = overview.library
  const recentAnnouncements = announcements.slice(0, 3)

  return (
    <div className="space-y-4">
      {reportCard.blocked ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          <div className="font-semibold">Business Manager Clearance Hold</div>
          <p className="mt-1">{reportCard.reason}</p>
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
          <Button
            variant="secondary"
            className="mt-1 px-2.5 py-1 text-[11px]"
            onClick={() => onSelectTab('attendance')}
          >
            View record
          </Button>
        </Card>

        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sub">
            Published Standing
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            {term?.rank != null
              ? `Class Rank #${term.rank}`
              : 'Published periods only'}
          </div>
          <Button
            variant="secondary"
            className="mt-1 px-2.5 py-1 text-[11px]"
            onClick={() => onSelectTab('grades')}
          >
            Grades &amp; report card
          </Button>
        </Card>

        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sub">
            Tuition Balance
          </div>
          <DualMoney
            lrd={student.balance_lrd}
            lrdPerUsd={overview.lrd_per_usd}
            showUsd={showUsd}
            className="text-xl font-semibold text-main"
          />
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-sub">
            <span>Exam Clearance:</span>
            <ClearanceBadge status={student.clearance_status} />
          </div>
          <Button
            variant="secondary"
            className="mt-1 px-2.5 py-1 text-[11px]"
            onClick={() => onSelectTab('fees')}
          >
            Fees &amp; receipts
          </Button>
        </Card>

        <Card className="space-y-1.5 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sub">
            Homeroom &amp; Session
          </div>
          <div className="truncate text-sm font-semibold text-main">
            {student.classroom_name || 'Unassigned'}
          </div>
          <div className="truncate text-[11px] text-sub">
            {student.campus_name}
            {student.session ? ` · ${student.session}` : ''}
          </div>
          <Button
            variant="secondary"
            className="mt-1 px-2.5 py-1 text-[11px]"
            onClick={() => onSelectTab('timetable')}
          >
            Weekly timetable
          </Button>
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
                <div className="text-[10px] uppercase text-sub">Candidate Number</div>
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
                <div className="text-[10px] uppercase text-sub">Exam Fee Status</div>
                <div className="mt-0.5 font-medium text-main">{waec.exam_fee_status_label}</div>
              </div>
              <div className="crm-subtle rounded-lg p-2.5">
                <div className="text-[10px] uppercase text-sub">Lab Practicals</div>
                <div className="mt-0.5 font-medium text-main">
                  {waec.lab_practical_complete ? 'Complete' : 'Pending'}
                </div>
              </div>
            </div>
          </Card>
        ) : null}

        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-main">Library &amp; Materials</h2>
              <p className="text-[11px] text-sub">
                {data.library.materials.length} PDF study material(s) for your grade
              </p>
            </div>
            <Button
              variant="secondary"
              className="px-2.5 py-1 text-[11px]"
              onClick={() => onSelectTab('library')}
            >
              Open library
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="crm-subtle rounded-lg p-2.5">
              <div className="text-[10px] uppercase text-sub">Active Loans</div>
              <div className="num-tabular mt-0.5 text-base font-semibold text-main">
                {library.active_loans}
              </div>
            </div>
            <div className="crm-subtle rounded-lg p-2.5">
              <div className="text-[10px] uppercase text-sub">Overdue Books</div>
              <div className="num-tabular mt-0.5 text-base font-semibold text-main">
                {library.overdue_loans}
              </div>
            </div>
          </div>
        </Card>

        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-main">Assigned Bus Route</h2>
              <p className="text-[11px] text-sub">Pickup &amp; drop-off assignment</p>
            </div>
            <Button
              variant="secondary"
              className="px-2.5 py-1 text-[11px]"
              onClick={() => onSelectTab('transport')}
            >
              View route
            </Button>
          </div>
          {bus ? (
            <div className="crm-subtle space-y-1 rounded-lg p-3 text-xs">
              <div className="font-semibold text-main">
                {bus.route_code} — {bus.route_name}
              </div>
              <div className="text-sub">
                Stop: <span className="font-medium text-main">{bus.stop_name}</span>
              </div>
              <div className="num-tabular text-[11px] text-sub">
                Pickup {bus.pickup_time || '—'} · Drop-off {bus.dropoff_time || '—'}
              </div>
            </div>
          ) : (
            <EmptyState>No school bus route is assigned to you.</EmptyState>
          )}
        </Card>

        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-main">Recent Announcements</h2>
              <p className="text-[11px] text-sub">
                {overview.announcements_count} published notice(s)
              </p>
            </div>
            <Button
              variant="secondary"
              className="px-2.5 py-1 text-[11px]"
              onClick={() => onSelectTab('announcements')}
            >
              View all
            </Button>
          </div>
          {recentAnnouncements.length === 0 ? (
            <EmptyState>No school announcements published for you yet.</EmptyState>
          ) : (
            <div className="space-y-2">
              {recentAnnouncements.map((item) => (
                <div key={item.id} className="crm-subtle rounded-lg p-2.5 text-xs">
                  <div className="font-semibold text-main">{item.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-[11px] text-sub">{item.body}</div>
                  <div className="mt-1 text-[10px] text-sub">
                    {formatMonroviaDateTime(item.published_at || item.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {overview.recent_conduct.length > 0 ? (
        <Card className="space-y-2.5 p-4">
          <h2 className="text-sm font-semibold text-main">Recent Conduct Notes</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            {overview.recent_conduct.map((note) => (
              <div key={note.id} className="crm-subtle space-y-1 rounded-lg p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={note.severity === 'High' ? 'danger' : 'neutral'}>
                    {note.note_type_label}
                  </Badge>
                  <span className="text-[10px] text-sub">
                    {formatMonroviaDateTime(note.created_at)}
                  </span>
                </div>
                <p className="text-body">{note.description}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  )
}
