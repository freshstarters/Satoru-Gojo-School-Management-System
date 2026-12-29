import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/useAuth.ts'
import {
  setTheme,
  setUsdReference,
  usePreferences,
} from '../../hooks/usePreferences.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  fetchStudentPortalMe,
  type StudentPortalMe,
} from '../../service/studentPortal.ts'
import { Avatar } from '../Avatar.tsx'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { NetworkStatusPill } from '../NetworkStatusPill.tsx'
import { ConflictBanner } from '../offline/ConflictBanner.tsx'
import { SchoolLogo } from '../SchoolLogo.tsx'
import { Subtabs } from '../Subtabs.tsx'
import { StudentAnnouncementsTab } from './StudentAnnouncementsTab.tsx'
import { StudentAttendanceTab } from './StudentAttendanceTab.tsx'
import { StudentFeesTab } from './StudentFeesTab.tsx'
import { StudentGradesTab } from './StudentGradesTab.tsx'
import { StudentLibraryTab } from './StudentLibraryTab.tsx'
import { StudentOverviewTab } from './StudentOverviewTab.tsx'
import { StudentTimetableTab } from './StudentTimetableTab.tsx'
import { StudentTransportTab } from './StudentTransportTab.tsx'
import { ClearanceBadge } from './portalShared.tsx'
import { LoadingState } from '../LoadingState.tsx'

const STUDENT_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'grades', label: 'Grades & Report Cards' },
  { id: 'library', label: 'Library & Materials' },
  { id: 'fees', label: 'Fees & Clearance' },
  { id: 'transport', label: 'Bus Route' },
  { id: 'announcements', label: 'Announcements' },
]

const VALID_TABS = new Set(STUDENT_TABS.map((t) => t.id))

export function StudentPortalLayout() {
  const { user, logout } = useAuth()
  const { tab: rawTab } = useParams()
  const navigate = useNavigate()
  const preferences = usePreferences()

  const activeTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'overview'

  const [data, setData] = useState<StudentPortalMe | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void fetchStudentPortalMe()
      .then((res) => {
        if (!cancelled) {
          setError('')
          setData(res)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load student portal.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  function selectTab(nextTab: string) {
    navigate(nextTab === 'overview' ? '/portal/student' : `/portal/student/${nextTab}`)
  }

  const schoolName = data?.school.school_name || 'Gojo Institute'
  const academicYear = data?.school.academic_year

  return (
    <div className="min-h-full overflow-y-auto px-3 pb-8 pt-3 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="floating-topbar crm-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
          <div className="flex items-center gap-3">
            <SchoolLogo size="md" alt={`${schoolName} logo`} />
            <div>
              <div className="text-sm font-semibold text-main">{schoolName}</div>
              <div className="text-[11px] text-sub">
                Student Portal{academicYear ? ` · ${academicYear}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <NetworkStatusPill />
            <Button
              variant="secondary"
              className="px-2.5 py-1.5 text-xs"
              onClick={() => setUsdReference(!preferences.showUsd)}
            >
              {preferences.showUsd ? 'LRD + USD' : 'LRD only'}
            </Button>
            <Button
              variant="secondary"
              className="px-2.5 py-1.5 text-xs"
              onClick={() => setTheme(preferences.theme === 'dark' ? 'light' : 'dark')}
            >
              {preferences.theme === 'dark' ? 'Light' : 'Dark'}
            </Button>
            <div className="flex items-center gap-2 border-l crm-border pl-2.5">
              <Avatar
                src={user?.avatar_url}
                name={user?.display_name ?? data?.student.full_name ?? 'Student'}
                size="sm"
              />
              <div className="hidden text-left sm:block">
                <div className="text-xs font-medium text-main">
                  {user?.display_name ?? data?.student.full_name}
                </div>
                <div className="text-[10px] text-sub">Student</div>
              </div>
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-xs"
                onClick={() => void logout()}
              >
                Sign out
              </Button>
            </div>
          </div>
        </header>

        <ConflictBanner />

        {loading ? (
          <LoadingState variant="card" label="Loading your student workspace..." />
        ) : error ? (
          <ErrorState>{error}</ErrorState>
        ) : !data ? (
          <EmptyState>No student profile is linked to this account.</EmptyState>
        ) : (
          <>
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-semibold tracking-tight text-main">
                    {data.student.full_name}
                  </h1>
                  <Badge tone="neutral">{data.student.student_code}</Badge>
                  {data.student.status === 'Graduated' ? (
                    <Badge tone="info">Graduated</Badge>
                  ) : null}
                  <ClearanceBadge status={data.student.clearance_status} />
                </div>
                <div className="text-xs text-sub">
                  {data.student.classroom_name || 'Unassigned classroom'} ·{' '}
                  {data.student.campus_name}
                  {data.student.session ? ` · ${data.student.session} session` : ''}
                  {data.student.department_name ? ` · ${data.student.department_name}` : ''}
                </div>
              </div>
            </Card>

            <div className="overflow-x-auto pb-1">
              <Subtabs tabs={STUDENT_TABS} value={activeTab} onChange={selectTab} />
            </div>

            <div>
              {activeTab === 'overview' ? (
                <StudentOverviewTab
                  data={data}
                  showUsd={preferences.showUsd}
                  onSelectTab={selectTab}
                />
              ) : activeTab === 'timetable' ? (
                <StudentTimetableTab
                  classroomName={data.timetable.classroom_name}
                  session={data.timetable.session}
                  slots={data.timetable.slots}
                />
              ) : activeTab === 'attendance' ? (
                <StudentAttendanceTab
                  summary={data.attendance.summary}
                  records={data.attendance.records}
                />
              ) : activeTab === 'grades' ? (
                <StudentGradesTab
                  studentId={data.student.id}
                  grades={data.grades}
                  waec={data.waec}
                />
              ) : activeTab === 'library' ? (
                <StudentLibraryTab
                  loans={data.library.loans}
                  materials={data.library.materials}
                />
              ) : activeTab === 'fees' ? (
                <StudentFeesTab
                  lrdPerUsd={data.fees.lrd_per_usd}
                  summary={data.fees.summary}
                  clearance={data.fees.clearance}
                  invoices={data.fees.invoices}
                  receipts={data.fees.receipts}
                  showUsd={preferences.showUsd}
                />
              ) : activeTab === 'transport' ? (
                <StudentTransportTab assignment={data.transport} />
              ) : activeTab === 'announcements' ? (
                <StudentAnnouncementsTab announcements={data.announcements} />
              ) : null}
            </div>
          </>
        )}

        <p className="text-xs text-sub">Times use Africa/Monrovia.</p>
      </div>
    </div>
  )
}
