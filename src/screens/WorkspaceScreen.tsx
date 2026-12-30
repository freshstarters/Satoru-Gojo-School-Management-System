import { lazy, Suspense } from 'react'
import { Navigate, useParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Card } from '../components/Card.tsx'
import { EmptyState } from '../components/EmptyState.tsx'
import { LoadingState } from '../components/LoadingState.tsx'
import { usePreferences } from '../hooks/usePreferences.ts'
import { firstPane, paneById, panesForRole } from '../navigation.ts'
import { useSchoolProfile } from '../school/school-profile.ts'
import { formatLrd, formatUsdEquivalent } from '../utils/money.ts'

const AdmissionsScreen = lazy(() => import('./AdmissionsScreen.tsx').then((m) => ({ default: m.AdmissionsScreen })))
const AnnouncementsScreen = lazy(() => import('./AnnouncementsScreen.tsx').then((m) => ({ default: m.AnnouncementsScreen })))
const AttendanceScreen = lazy(() => import('./AttendanceScreen.tsx').then((m) => ({ default: m.AttendanceScreen })))
const ClassesScreen = lazy(() => import('./ClassesScreen.tsx').then((m) => ({ default: m.ClassesScreen })))
const DashboardScreen = lazy(() => import('./DashboardScreen.tsx').then((m) => ({ default: m.DashboardScreen })))
const FeesScreen = lazy(() => import('./FeesScreen.tsx').then((m) => ({ default: m.FeesScreen })))
const GradesScreen = lazy(() => import('./GradesScreen.tsx').then((m) => ({ default: m.GradesScreen })))
const LibraryScreen = lazy(() => import('./LibraryScreen.tsx').then((m) => ({ default: m.LibraryScreen })))
const ParentsScreen = lazy(() => import('./ParentsScreen.tsx').then((m) => ({ default: m.ParentsScreen })))
const SettingsScreen = lazy(() => import('./SettingsScreen.tsx').then((m) => ({ default: m.SettingsScreen })))
const StudentsScreen = lazy(() => import('./StudentsScreen.tsx').then((m) => ({ default: m.StudentsScreen })))
const TeachersScreen = lazy(() => import('./TeachersScreen.tsx').then((m) => ({ default: m.TeachersScreen })))
const TransportScreen = lazy(() => import('./TransportScreen.tsx').then((m) => ({ default: m.TransportScreen })))

export function HomeRedirect() {
  const { user } = useAuth()
  if (user?.role === 'parent') {
    return <Navigate to="/portal/parent" replace />
  }
  if (user?.role === 'student') {
    return <Navigate to="/portal/student" replace />
  }
  const pane = firstPane(user?.role ?? '')
  if (!pane) return <EmptyState>No workspace is available for this account.</EmptyState>
  return <Navigate to={`/${pane.id}`} replace />
}

export function WorkspaceScreen() {
  const { paneId, studentId, applicantId, teacherId, parentId } = useParams()
  const { user } = useAuth()
  const preferences = usePreferences()
  const profile = useSchoolProfile()
  if (user?.role === 'parent') {
    return <Navigate to="/portal/parent" replace />
  }
  if (user?.role === 'student') {
    return <Navigate to="/portal/student" replace />
  }
  const resolvedPaneId = studentId
    ? 'students'
    : applicantId
      ? 'admissions'
      : teacherId
        ? 'teachers'
        : parentId
          ? 'parents'
          : paneId
  const pane = resolvedPaneId ? paneById(resolvedPaneId) : null
  const allowed = panesForRole(user?.role ?? '')
  if (!pane || !allowed.some((item) => item.id === pane.id)) {
    const next = allowed[0]
    if (!next) return <EmptyState>No workspace is available for this account.</EmptyState>
    return <Navigate to={`/${next.id}`} replace />
  }

  const ownsHeader =
    pane.id === 'dashboard' ||
    pane.id === 'classes' ||
    pane.id === 'students' ||
    pane.id === 'admissions' ||
    pane.id === 'teachers' ||
    pane.id === 'parents' ||
    pane.id === 'attendance' ||
    pane.id === 'grades' ||
    pane.id === 'fees' ||
    pane.id === 'library' ||
    pane.id === 'transport' ||
    pane.id === 'announcements'

  return (
    <section className={`space-y-5 ${pane.id === 'settings' ? 'w-full max-w-5xl mx-auto' : 'w-full'}`}>
      {ownsHeader ? null : (
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-main">{pane.breadcrumb}</h1>
          <p className="mt-0.5 text-xs text-sub">{pane.subtitle}</p>
        </div>
      )}
      {pane.id !== 'dashboard' && pane.money != null ? (
        <Card className="p-4">
          <p className="num-tabular text-sm font-semibold text-main">{formatLrd(pane.money)}</p>
          {preferences.showUsd && profile.lrdPerUsd != null ? (
            <p className="num-tabular text-xs text-sub">{formatUsdEquivalent(pane.money, profile.lrdPerUsd)}</p>
          ) : null}
        </Card>
      ) : null}
      <Suspense fallback={<LoadingState variant="table" rows={6} label="Loading workspace..." />}>
        {pane.id === 'dashboard' ? (
          <DashboardScreen />
        ) : pane.id === 'settings' ? (
          <SettingsScreen />
        ) : pane.id === 'classes' ? (
          <ClassesScreen />
        ) : pane.id === 'students' ? (
          <StudentsScreen />
        ) : pane.id === 'admissions' ? (
          <AdmissionsScreen />
        ) : pane.id === 'teachers' ? (
          <TeachersScreen />
        ) : pane.id === 'parents' ? (
          <ParentsScreen />
        ) : pane.id === 'attendance' ? (
          <AttendanceScreen />
        ) : pane.id === 'grades' ? (
          <GradesScreen />
        ) : pane.id === 'fees' ? (
          <FeesScreen />
        ) : pane.id === 'library' ? (
          <LibraryScreen />
        ) : pane.id === 'transport' ? (
          <TransportScreen />
        ) : pane.id === 'announcements' ? (
          <AnnouncementsScreen />
        ) : (
          <p className="text-xs text-sub">This workspace is not available yet.</p>
        )}
      </Suspense>
      <p className="text-xs text-sub">Times use Africa/Monrovia.</p>
    </section>
  )
}
