import { lazy, Suspense, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { AuthBearProvider } from '../components/auth/AuthBearContext.tsx'
import { AuthBearMascot } from '../components/auth/AuthBearMascot.tsx'
import { ErrorState } from '../components/EmptyState.tsx'
import { NetworkStatusPill } from '../components/NetworkStatusPill.tsx'
import { SchoolLogo } from '../components/SchoolLogo.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { setTheme, usePreferences } from '../hooks/usePreferences.ts'

const AuthSchoolScene3D = lazy(() => import('../components/auth/AuthSchoolScene3D.tsx'))

export type AuthTab = 'signin' | 'forgot' | 'invite' | 'reset' | 'change-password'

const AUTH_TABS: { id: Exclude<AuthTab, 'reset' | 'change-password'>; label: string }[] = [
  { id: 'signin', label: 'Sign In' },
  { id: 'forgot', label: 'Forgot Password' },
  { id: 'invite', label: 'Accept Invite' },
]

export function AuthStageShell({
  activeTab,
  onTab,
  children,
  showTabs = true,
  bearStatus,
}: {
  activeTab: AuthTab
  onTab?: (tab: Exclude<AuthTab, 'reset' | 'change-password'>) => void
  children: ReactNode
  showTabs?: boolean
  bearStatus?: { busy?: boolean; hasError?: boolean }
}) {
  const { config, configError, reloadConfig } = useAuth()
  const { theme } = usePreferences()
  const schoolName = config?.school_name?.trim() || 'Gojo Institute'
  const isDark = theme === 'dark'

  const sectionEyebrow =
    activeTab === 'change-password' ? 'Security update' : 'Account recovery'

  return (
    <AuthBearProvider busy={bearStatus?.busy} hasError={bearStatus?.hasError}>
      <div className="crm-canvas fixed inset-0 z-[100] flex min-h-full flex-col overflow-y-auto">
        <Suspense fallback={null}>
          <AuthSchoolScene3D />
        </Suspense>

        <header className="relative z-20 flex w-full shrink-0 items-center justify-between px-4 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <SchoolLogo size="md" alt={`${schoolName} logo`} />
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-main">{schoolName}</span>
              <span className="crm-subtle hidden rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-sub sm:inline">
                Monrovia, LR
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              className="icon-plain flex h-8 w-8 items-center justify-center rounded-lg text-sub hover:text-main"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              data-tooltip={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {isDark ? <SunIcon /> : <MoonIcon />}
            </button>
            <NetworkStatusPill />
            <Link to="/privacy" className="text-xs font-medium text-sub transition-colors hover:text-main">
              Privacy notice
            </Link>
          </div>
        </header>

        <main className="relative z-10 my-auto flex flex-1 items-center justify-center px-4 pb-10 pt-2 sm:px-8 lg:justify-end lg:pr-14 xl:pr-24">
          <div className="w-full max-w-[448px]">
            <AuthBearMascot />
            <div className="auth-glass-panel relative z-10 space-y-5 p-6 sm:p-8">
              {showTabs && onTab ? (
                <div className="flex items-center justify-between border-b crm-border pb-3.5">
                  <Subtabs
                    tabs={AUTH_TABS}
                    value={activeTab}
                    onChange={(id) =>
                      onTab(id as Exclude<AuthTab, 'reset' | 'change-password'>)
                    }
                  />
                </div>
              ) : (
                <div className="border-b crm-border pb-3.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-sub">
                    {sectionEyebrow}
                  </span>
                </div>
              )}
              {configError ? (
                <ErrorState onRetry={() => void reloadConfig()}>{configError}</ErrorState>
              ) : null}
              {children}
            </div>
          </div>
        </main>
      </div>
    </AuthBearProvider>
  )
}

function SunIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  )
}
