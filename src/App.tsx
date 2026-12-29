import { lazy, Suspense } from 'react'
import { LoadingState } from './components/LoadingState.tsx'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { AuthProvider } from './auth/AuthProvider.tsx'
import { useAuth } from './auth/useAuth.ts'
import { AppShell } from './components/AppShell.tsx'
import { SyncStatusDrawer } from './components/offline/SyncStatusDrawer.tsx'
import { ToastRegion } from './components/Toast.tsx'
import { TooltipLayer } from './components/Tooltip.tsx'
import { ChangePasswordScreen } from './screens/ChangePasswordScreen.tsx'
import { ForgotPasswordScreen } from './screens/ForgotPasswordScreen.tsx'
import { InviteScreen } from './screens/InviteScreen.tsx'
import { LoginScreen } from './screens/LoginScreen.tsx'
import { PrivacyScreen } from './screens/PrivacyScreen.tsx'
import { ResetPasswordScreen } from './screens/ResetPasswordScreen.tsx'
import { HomeRedirect, WorkspaceScreen } from './screens/WorkspaceScreen.tsx'

const ParentPortalLayout = lazy(() =>
  import('./components/portal/ParentPortalLayout.tsx').then((m) => ({ default: m.ParentPortalLayout })),
)
const StudentPortalLayout = lazy(() =>
  import('./components/portal/StudentPortalLayout.tsx').then((m) => ({ default: m.StudentPortalLayout })),
)

export default function App() {
  return (
    <AuthProvider>
      <div className="h-full">
        <Routes>
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/invite" element={<InviteScreen />} />
          <Route path="/forgot-password" element={<ForgotPasswordScreen />} />
          <Route path="/reset-password" element={<ResetPasswordScreen />} />
          <Route path="/privacy" element={<PrivacyScreen />} />
          <Route element={<RequireAuth />}>
            <Route path="/portal/parent" element={<RequireParentRole />}>
              <Route
                index
                element={
                  <Suspense fallback={<div className="p-6"><LoadingState variant="card" label="Loading portal..." /></div>}>
                    <ParentPortalLayout />
                  </Suspense>
                }
              />
              <Route
                path=":tab"
                element={
                  <Suspense fallback={<div className="p-6"><LoadingState variant="card" label="Loading portal..." /></div>}>
                    <ParentPortalLayout />
                  </Suspense>
                }
              />
            </Route>
            <Route path="/portal/student" element={<RequireStudentRole />}>
              <Route
                index
                element={
                  <Suspense fallback={<div className="p-6"><LoadingState variant="card" label="Loading portal..." /></div>}>
                    <StudentPortalLayout />
                  </Suspense>
                }
              />
              <Route
                path=":tab"
                element={
                  <Suspense fallback={<div className="p-6"><LoadingState variant="card" label="Loading portal..." /></div>}>
                    <StudentPortalLayout />
                  </Suspense>
                }
              />
            </Route>
            <Route element={<AppShell />}>
              <Route index element={<HomeRedirect />} />
              <Route path="students/:studentId" element={<WorkspaceScreen />} />
              <Route path="admissions/:applicantId" element={<WorkspaceScreen />} />
              <Route path="teachers/:teacherId" element={<WorkspaceScreen />} />
              <Route path="parents/:parentId" element={<WorkspaceScreen />} />
              <Route path=":paneId" element={<WorkspaceScreen />} />
            </Route>
          </Route>
        </Routes>
        <ToastRegion />
        <TooltipLayer />
      </div>
    </AuthProvider>
  )
}

function RequireParentRole() {
  const { user } = useAuth()
  if (user?.role !== 'parent') {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}

function RequireStudentRole() {
  const { user } = useAuth()
  if (user?.role !== 'student') {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}

function RequireAuth() {
  const { status, user } = useAuth()
  const location = useLocation()
  if (status === 'checking') return <p className="p-6 text-xs text-sub">Checking session.</p>
  if (status === 'anonymous') {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  if (user?.password_change_required) {
    return <ChangePasswordScreen />
  }
  return (
    <>
      <Outlet />
      <SyncStatusDrawer />
    </>
  )
}
