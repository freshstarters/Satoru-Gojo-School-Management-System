import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/useAuth.ts'
import {
  setTheme,
  setUsdReference,
  usePreferences,
} from '../../hooks/usePreferences.ts'
import {
  fetchPortalChildren,
  fetchPortalInquiries,
  type PortalChildSummary,
  type PortalPreferences,
} from '../../service/parentPortal.ts'
import { isApiError } from '../../service/apiClient.ts'
import { Avatar } from '../Avatar.tsx'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { NetworkStatusPill } from '../NetworkStatusPill.tsx'
import { ConflictBanner } from '../offline/ConflictBanner.tsx'
import { SchoolLogo } from '../SchoolLogo.tsx'
import { Select } from '../Select.tsx'
import { Subtabs } from '../Subtabs.tsx'
import { ParentAnnouncementsTab } from './ParentAnnouncementsTab.tsx'
import { ParentAttendanceTab } from './ParentAttendanceTab.tsx'
import { ParentFeesTab } from './ParentFeesTab.tsx'
import { ParentGradesTab } from './ParentGradesTab.tsx'
import { ParentInquiriesTab } from './ParentInquiriesTab.tsx'
import { ParentLibraryTab } from './ParentLibraryTab.tsx'
import { ParentOverviewTab } from './ParentOverviewTab.tsx'
import { ParentTimetableTab } from './ParentTimetableTab.tsx'
import { ParentTransportTab } from './ParentTransportTab.tsx'
import { ClearanceBadge } from './portalShared.tsx'
import { LoadingState } from '../LoadingState.tsx'

const PORTAL_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'grades', label: 'Grades & Report Card' },
  { id: 'fees', label: 'Fees & Receipts' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'transport', label: 'Bus Route' },
  { id: 'library', label: 'Library' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'inquiries', label: 'Inquiries' },
]

const VALID_TABS = new Set(PORTAL_TABS.map((t) => t.id))

export function ParentPortalLayout() {
  const { user, logout } = useAuth()
  const { tab: rawTab } = useParams()
  const navigate = useNavigate()
  const preferences = usePreferences()

  const activeTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'overview'

  const [schoolName, setSchoolName] = useState('Gojo Institute')
  const [academicYear, setAcademicYear] = useState<string | null>(null)
  const [guardianPrefs, setGuardianPrefs] = useState<PortalPreferences | null>(null)
  const [childrenList, setChildrenList] = useState<PortalChildSummary[]>([])
  const [selectedChildId, setSelectedChildId] = useState('')
  const [unreadInquiries, setUnreadInquiries] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void fetchPortalInquiries({ page: 1, page_size: 1 })
      .then((res) => {
        if (!cancelled) setUnreadInquiries(res.unread_count)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchPortalChildren()
      .then((res) => {
        if (cancelled) return
        setError('')
        setSchoolName(res.school.school_name || 'Gojo Institute')
        setAcademicYear(res.school.academic_year)
        setGuardianPrefs(res.guardian)
        setChildrenList(res.children)
        setSelectedChildId((prev) => {
          if (prev && res.children.some((c) => c.id === prev)) return prev
          return res.children[0]?.id ?? ''
        })
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load parent portal.')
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
    navigate(nextTab === 'overview' ? '/portal/parent' : `/portal/parent/${nextTab}`)
  }

  const activeChild = childrenList.find((c) => c.id === selectedChildId) ?? childrenList[0] ?? null

  return (
    <div className="min-h-full overflow-y-auto px-3 pb-8 pt-3 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="floating-topbar crm-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
          <div className="flex items-center gap-3">
            <SchoolLogo size="md" alt={`${schoolName} logo`} />
            <div>
              <div className="text-sm font-semibold text-main">{schoolName}</div>
              <div className="text-[11px] text-sub">
                Parent &amp; Guardian Portal{academicYear ? ` · ${academicYear}` : ''}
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
                name={user?.display_name ?? guardianPrefs?.full_name ?? 'Parent'}
                size="sm"
              />
              <div className="hidden text-left sm:block">
                <div className="text-xs font-medium text-main">
                  {user?.display_name ?? guardianPrefs?.full_name}
                </div>
                <div className="text-[10px] text-sub">Guardian</div>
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
          <LoadingState variant="card" label="Loading your family workspace..." />
        ) : error ? (
          <ErrorState>{error}</ErrorState>
        ) : childrenList.length === 0 ? (
          <EmptyState>
            No students are currently linked to your guardian profile. Contact the Registrar for
            assistance.
          </EmptyState>
        ) : (
          <>
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-semibold tracking-tight text-main">
                    {activeChild?.full_name}
                  </h1>
                  <Badge tone="neutral">{activeChild?.student_code}</Badge>
                  <ClearanceBadge status={activeChild?.clearance_status} />
                </div>
                <div className="text-xs text-sub">
                  {activeChild?.classroom_name || 'Unassigned classroom'} ·{' '}
                  {activeChild?.campus_name}
                  {activeChild?.relationship_label ? ` · ${activeChild.relationship_label}` : ''}
                </div>
              </div>

              {childrenList.length > 1 ? (
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-[11px] font-semibold uppercase text-sub">
                    Child
                  </span>
                  <div className="w-60">
                    <Select
                      ariaLabel="Switch child"
                      value={activeChild?.id ?? ''}
                      options={childrenList.map((c) => ({
                        value: c.id,
                        label: `${c.full_name} (${c.grade_name || c.student_code})`,
                      }))}
                      onChange={setSelectedChildId}
                    />
                  </div>
                </div>
              ) : null}
            </Card>

            <div className="overflow-x-auto pb-1">
              <Subtabs
                tabs={PORTAL_TABS.map((t) =>
                  t.id === 'inquiries' ? { ...t, badgeCount: unreadInquiries } : t,
                )}
                value={activeTab}
                onChange={selectTab}
              />
            </div>

            {activeChild ? (
              <div>
                {activeTab === 'overview' ? (
                  <ParentOverviewTab
                    studentId={activeChild.id}
                    showUsd={preferences.showUsd}
                    onSelectTab={selectTab}
                  />
                ) : activeTab === 'attendance' ? (
                  <ParentAttendanceTab studentId={activeChild.id} />
                ) : activeTab === 'grades' ? (
                  <ParentGradesTab studentId={activeChild.id} />
                ) : activeTab === 'fees' ? (
                  <ParentFeesTab studentId={activeChild.id} showUsd={preferences.showUsd} />
                ) : activeTab === 'timetable' ? (
                  <ParentTimetableTab studentId={activeChild.id} />
                ) : activeTab === 'transport' ? (
                  <ParentTransportTab studentId={activeChild.id} />
                ) : activeTab === 'library' ? (
                  <ParentLibraryTab studentId={activeChild.id} />
                ) : activeTab === 'announcements' && guardianPrefs ? (
                  <ParentAnnouncementsTab
                    preferences={guardianPrefs}
                    onPreferencesUpdated={setGuardianPrefs}
                  />
                ) : activeTab === 'inquiries' ? (
                  <ParentInquiriesTab
                    childrenList={childrenList}
                    activeStudentId={activeChild.id}
                    onUnreadChange={setUnreadInquiries}
                  />
                ) : null}
              </div>
            ) : null}
          </>
        )}

        <p className="text-xs text-sub">Times use Africa/Monrovia.</p>
      </div>
    </div>
  )
}
