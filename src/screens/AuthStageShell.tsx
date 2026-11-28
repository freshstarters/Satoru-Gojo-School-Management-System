import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { ErrorState } from '../components/EmptyState.tsx'

export type AuthTab = 'signin' | 'forgot' | 'invite' | 'reset'

export function AuthStageShell({
  activeTab,
  onTab,
  children,
  showTabs = true,
}: {
  activeTab: AuthTab
  onTab: (tab: Exclude<AuthTab, 'reset'>) => void
  children: ReactNode
  showTabs?: boolean
}) {
  const { status, config, configError, reloadConfig } = useAuth()
  const schoolName = config?.school_name?.trim() || 'School workspace'
  const initials = schoolName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

  return (
    <div
      className="fixed inset-0 z-[100] flex min-h-full flex-col justify-between overflow-y-auto"
      style={{ background: 'var(--bg-canvas)' }}
    >
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-30 dark:opacity-20"
        style={{
          backgroundImage: 'radial-gradient(var(--border-strong) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none fixed left-1/4 top-0 z-0 h-96 w-96 rounded-full opacity-20 blur-3xl dark:opacity-25"
        style={{ background: 'radial-gradient(circle, var(--brand-primary) 0%, transparent 70%)' }}
        aria-hidden
      />

      <header className="relative z-10 flex w-full shrink-0 items-center justify-between border-b crm-border px-4 py-3.5 backdrop-blur-md sm:px-8">
        <div className="flex items-center space-x-3">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold shadow-sm"
            style={{ background: 'var(--brand-primary)', color: 'var(--brand-text)' }}
          >
            {initials || 'GI'}
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-bold tracking-tight text-main">{schoolName}</span>
              <span className="crm-subtle hidden rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-sub sm:inline">
                Monrovia, LR
              </span>
            </div>
            <p className="hidden text-[11px] text-sub sm:block">Liberian school management workspace</p>
          </div>
        </div>
        <Link to="/privacy" className="text-xs font-medium text-sub hover:text-main">
          Privacy notice
        </Link>
      </header>

      <main className="relative z-10 my-auto flex flex-1 items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <AuthCredentialColumn schoolName={schoolName} initials={initials} loading={status === 'checking'} />
          <AuthFlowPanel activeTab={activeTab} onTab={onTab} showTabs={showTabs}>
            {configError ? (
              <ErrorState onRetry={() => void reloadConfig()}>{configError}</ErrorState>
            ) : null}
            {children}
          </AuthFlowPanel>
        </div>
      </main>

      <footer className="relative z-10 flex w-full shrink-0 flex-col items-center justify-between gap-2 border-t crm-border px-6 py-3.5 text-center text-xs text-sub sm:flex-row">
        <div className="font-mono text-[11px]">TLS 1.3 · Secure campus gateway</div>
        <div className="text-[11px] text-sub">Republic of Liberia · Ministry of Education accreditation</div>
      </footer>
    </div>
  )
}

function AuthCredentialColumn({
  schoolName,
  initials,
  loading,
}: {
  schoolName: string
  initials: string
  loading: boolean
}) {
  return (
    <div className="space-y-5 lg:col-span-5">
      <div className="space-y-2">
        <div className="inline-flex items-center space-x-2 font-mono text-[10px] uppercase tracking-widest text-sub">
          <span>Identity verification</span>
          <span>·</span>
          <span>Secure access</span>
        </div>
        <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-main sm:text-3xl">
          One secure pass for all campus operations.
        </h2>
        <p className="text-xs leading-relaxed text-sub">
          Sign in with your institutional email, Liberian mobile number, student ID, staff ID, or parent
          username.
        </p>
      </div>

      <div
        className="crm-card relative space-y-4 overflow-hidden rounded-2xl border crm-border p-6 shadow-2xl"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.15) 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full opacity-30 blur-xl"
          style={{ background: 'var(--brand-primary)' }}
          aria-hidden
        />
        <div className="relative z-10 flex items-center justify-between border-b crm-border pb-3">
          <div className="flex items-center space-x-2.5">
            <div className="flex h-7 w-9 flex-col justify-between rounded border border-amber-500/50 bg-gradient-to-br from-amber-200 to-amber-400 p-1 shadow-inner dark:from-amber-600 dark:to-amber-800">
              <div className="flex w-full justify-between">
                <span className="h-1 w-1.5 rounded-xs bg-amber-700/60" />
                <span className="h-1 w-1.5 rounded-xs bg-amber-700/60" />
              </div>
              <div className="h-0.5 w-full bg-amber-700/40" />
              <div className="flex w-full justify-between">
                <span className="h-1 w-1.5 rounded-xs bg-amber-700/60" />
                <span className="h-1 w-1.5 rounded-xs bg-amber-700/60" />
              </div>
            </div>
            <div>
              <div className="font-mono text-[9px] uppercase tracking-widest text-sub">
                Republic of Liberia
              </div>
              <div className="text-xs font-bold tracking-tight text-main">{schoolName} credential</div>
            </div>
          </div>
          <div className="rounded border border-blue-400/30 bg-blue-50/50 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
            Verified
          </div>
        </div>

        <div className="relative z-10 flex items-center space-x-4 py-1">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-extrabold shadow-md"
            style={{ background: 'var(--brand-primary)', color: 'var(--brand-text)' }}
          >
            {loading ? '·' : initials || 'GI'}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center space-x-2">
              <h3 className="truncate text-base font-bold tracking-tight text-main">{schoolName}</h3>
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            </div>
            <div className="text-xs font-semibold text-sub">Campus access credential</div>
            <div className="font-mono text-[11px] tracking-wider text-sub">ID · email · phone · alias</div>
          </div>
        </div>

        <div className="relative z-10 space-y-2 border-t crm-border pt-3">
          <div className="flex justify-between text-[11px] text-sub">
            <span>
              Campus: <strong className="text-main">All campuses</strong>
            </span>
            <span className="font-mono">Monrovia, LR</span>
          </div>
          <div className="flex items-center justify-between pt-1 opacity-60">
            <div className="flex items-center space-x-0.5">
              {[0.5, 1, 0.5, 1.5, 0.5, 2, 0.5, 1, 0.5, 1.5, 0.5, 1, 2].map((width, index) => (
                <span
                  key={index}
                  className="h-4 bg-slate-800 dark:bg-slate-200"
                  style={{ width: `${width * 4}px` }}
                />
              ))}
            </div>
            <span className="font-mono text-[10px] text-sub">LR-EDU-ENCRYPTED</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 pt-1 text-center">
        <div className="crm-subtle rounded-lg border crm-border p-2">
          <div className="font-mono text-[10px] uppercase text-sub">Sign-in</div>
          <div className="text-xs font-bold text-main">ID &amp; alias</div>
        </div>
        <div className="crm-subtle rounded-lg border crm-border p-2">
          <div className="font-mono text-[10px] uppercase text-sub">Mobile</div>
          <div className="text-xs font-bold text-main">+231</div>
        </div>
        <div className="crm-subtle rounded-lg border crm-border p-2">
          <div className="font-mono text-[10px] uppercase text-sub">Currency</div>
          <div className="text-xs font-bold text-main">LRD &amp; USD</div>
        </div>
      </div>
    </div>
  )
}

function AuthFlowPanel({
  activeTab,
  onTab,
  showTabs,
  children,
}: {
  activeTab: AuthTab
  onTab: (tab: Exclude<AuthTab, 'reset'>) => void
  showTabs: boolean
  children: ReactNode
}) {
  const tabClass = (tab: Exclude<AuthTab, 'reset'>) => {
    const active = activeTab === tab
    return `rounded-lg px-3.5 py-1.5 text-xs transition-all ${
      active ? 'bg-white font-semibold text-main shadow-sm dark:bg-zinc-700' : 'font-medium text-sub hover:text-main'
    }`
  }

  return (
    <div className="crm-card space-y-5 rounded-2xl p-6 shadow-xl sm:p-8 lg:col-span-7">
      {showTabs ? (
        <div className="flex items-center justify-between border-b crm-border pb-3.5">
          <div className="flex space-x-1 rounded-xl border crm-border p-1 crm-subtle">
            <button type="button" className={tabClass('signin')} onClick={() => onTab('signin')}>
              Sign In
            </button>
            <button type="button" className={tabClass('forgot')} onClick={() => onTab('forgot')}>
              Forgot Password
            </button>
            <button type="button" className={tabClass('invite')} onClick={() => onTab('invite')}>
              Accept Invite
            </button>
          </div>
          <span className="hidden font-mono text-[10px] uppercase tracking-wider text-sub sm:inline">
            256-Bit TLS
          </span>
        </div>
      ) : (
        <div className="border-b crm-border pb-3.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-sub">Account recovery</span>
        </div>
      )}
      {children}
    </div>
  )
}