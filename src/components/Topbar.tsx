import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { pushToast } from '../hooks/useToasts.ts'
import { useSyncState } from '../hooks/useSyncState.ts'
import { useUnsavedGuard } from '../hooks/unsavedGuardContext.ts'
import { setAccent, setFont, setTheme, setUsdReference, usePreferences, type AccentName, type FontName } from '../hooks/usePreferences.ts'
import { canSeeAudit, dashboardTitle, roleLabel, type Pane } from '../navigation.ts'
import { formatMonroviaDateTime } from '../utils/datetime.ts'
import { fetchSessions, isApiError, refreshSession, revokeSession, type BrowserSession } from '../service/apiClient.ts'
import { fetchAuditLogs } from '../service/audit.ts'
import { fetchSearch, type SearchHit } from '../service/search.ts'
import { useSchoolProfile } from '../school/school-profile.ts'
import { Avatar } from './Avatar.tsx'
import { Button } from './Button.tsx'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { EmptyState, ErrorState } from './EmptyState.tsx'
import { ArrowRightIcon } from './Icons.tsx'
import { NetworkStatusPill } from './NetworkStatusPill.tsx'
import { Select } from './Select.tsx'
import { MenuButton } from './Sidebar.tsx'
import { AiAssistModal } from './ai/AiAssistModal.tsx'
import { GojoAiButton } from './ai/GojoAiButton.tsx'
import { subscribeAiModalOpen, type AiModalSeed } from './ai/aiModalBus.ts'
import { AuditDrawer } from './audit/AuditDrawer.tsx'
import { subscribeAuditChanged, subscribeAuditDrawerOpen, type AuditDrawerTab } from './audit/auditDrawerBus.ts'
import { SmsWalletTopUpModal } from './announcements/SmsWalletTopUpModal.tsx'

export function Topbar({
  pane,
  onMenu,
  topUpOpen,
  onTopUpClose,
}: {
  pane: Pane | null
  onMenu: () => void
  topUpOpen: boolean
  onTopUpClose: () => void
}) {
  const { user, logout } = useAuth()
  const { pendingCount, conflictCount, failedCount } = useSyncState()
  const unsyncedCount = pendingCount + conflictCount + failedCount
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const preferences = usePreferences()
  const profile = useSchoolProfile()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const currentSubtab =
    pane?.id === 'fees'
      ? searchParams.get('tab') || 'invoices'
      : pane?.id === 'students'
        ? searchParams.get('view') || 'roster'
        : pane?.id === 'admissions'
          ? searchParams.get('tab') || 'kanban'
          : undefined
  const { confirmNavigation } = useUnsavedGuard()
  const searchWrapRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const appearanceBtnRef = useRef<HTMLButtonElement>(null)
  const appearancePopoverRef = useRef<HTMLDivElement>(null)
  const accountRef = useRef<HTMLButtonElement>(null)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchHits, setSearchHits] = useState<SearchHit[]>([])
  const [searchStatus, setSearchStatus] = useState('')
  const [searchBusy, setSearchBusy] = useState(false)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [appearanceBox, setAppearanceBox] = useState<{ top: number; right: number } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuBox, setMenuBox] = useState<{ top: number; right: number } | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiSeed, setAiSeed] = useState<AiModalSeed | null>(null)
  const [auditOpen, setAuditOpen] = useState(false)
  const [auditTab, setAuditTab] = useState<AuditDrawerTab>('log')
  const [auditCount, setAuditCount] = useState<number | null>(null)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [sessions, setSessions] = useState<BrowserSession[]>([])
  const [sessionsReady, setSessionsReady] = useState(false)
  const [sessionError, setSessionError] = useState('')
  const [pending, setPending] = useState<BrowserSession | null>(null)
  const [revoking, setRevoking] = useState(false)
  const role = user?.role ?? ''

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
        setSearchOpen(true)
        return
      }
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target as HTMLElement | null
        const tag = target?.tagName?.toLowerCase()
        if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return
        event.preventDefault()
        searchRef.current?.focus()
        setSearchOpen(true)
      }
      if (event.key === 'Escape') {
        setSearchOpen(false)
        setAppearanceOpen(false)
        setMenuOpen(false)
      }
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null
      if (!target) return
      if (searchOpen && searchWrapRef.current && !searchWrapRef.current.contains(target)) {
        setSearchOpen(false)
      }
      if (
        appearanceOpen &&
        appearanceBtnRef.current &&
        !appearanceBtnRef.current.contains(target) &&
        (!appearancePopoverRef.current || !appearancePopoverRef.current.contains(target))
      ) {
        setAppearanceOpen(false)
      }
      if (
        menuOpen &&
        accountRef.current &&
        !accountRef.current.contains(target) &&
        (!accountMenuRef.current || !accountMenuRef.current.contains(target))
      ) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [searchOpen, appearanceOpen, menuOpen])

  useEffect(() => {
    const q = search.trim()
    if (!searchOpen || q.length < 2) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      setSearchBusy(true)
      void fetchSearch(q)
        .then((payload) => {
          if (cancelled) return
          setSearchHits(payload.results)
          setSearchStatus(payload.results.length ? '' : 'No matching school records.')
          setSearchBusy(false)
        })
        .catch((err) => {
          if (cancelled) return
          setSearchHits([])
          setSearchStatus(isApiError(err) ? err.detail : 'Search could not run.')
          setSearchBusy(false)
        })
    }, 220)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [search, searchOpen])

  useEffect(() => {
    if (!menuOpen) return
    let cancelled = false
    void fetchSessions()
      .then((data) => {
        if (cancelled) return
        setSessions(data.sessions)
        setSessionsReady(true)
      })
      .catch(() => {
        if (cancelled) return
        setSessionError('Sessions could not be loaded.')
        setSessionsReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [menuOpen])

  useEffect(() => {
    return subscribeAiModalOpen((seed) => {
      setAiSeed(seed)
      setAiOpen(true)
    })
  }, [])

  useEffect(() => {
    return subscribeAuditDrawerOpen((options) => {
      if (!canSeeAudit(role)) return
      setAuditTab(options.tab ?? 'log')
      setAuditOpen(true)
    })
  }, [role])

  useEffect(() => {
    if (!user || !canSeeAudit(role)) {
      return
    }
    let cancelled = false
    function refreshCount() {
      fetchAuditLogs({ page_size: 1 })
        .then((res) => {
          if (!cancelled) setAuditCount(res.count)
        })
        .catch(() => {})
    }
    refreshCount()
    const unsubscribe = subscribeAuditChanged(refreshCount)
    function onFocus() {
      refreshCount()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      unsubscribe()
      window.removeEventListener('focus', onFocus)
    }
  }, [user, role])

  async function signOut() {
    if (unsyncedCount > 0) {
      setConfirmSignOut(true)
      return
    }
    await logout()
    navigate('/login', { replace: true })
  }

  async function forceSignOut() {
    setConfirmSignOut(false)
    await logout()
    navigate('/login', { replace: true })
  }

  async function confirmRevoke() {
    if (!pending) return
    setRevoking(true)
    try {
      await revokeSession(pending.session_id)
      const session = await refreshSession()
      if (!session) {
        await logout()
        navigate('/login', { replace: true })
        return
      }
      const data = await fetchSessions()
      setSessions(data.sessions)
      setPending(null)
    } catch {
      setSessionError('That session could not be revoked.')
    } finally {
      setRevoking(false)
    }
  }

  return (
    <header className="floating-topbar sticky top-3 z-30 mx-3 flex shrink-0 items-center justify-between px-3 sm:mx-4 sm:px-5">
      <div className="flex min-w-0 items-center space-x-2 sm:space-x-3">
        <MenuButton onClick={onMenu} />
        <div className="flex min-w-0 items-center space-x-2 text-sm">
          {profile.schoolName ? <span className="hidden text-sub sm:inline">{profile.schoolName}</span> : null}
          {profile.schoolName ? <span className="hidden text-sub sm:inline">/</span> : null}
          <span className="truncate font-semibold text-main">
            {pane?.id === 'dashboard' ? dashboardTitle(role) : pane?.breadcrumb ?? 'Campus'}
          </span>
        </div>
      </div>
      <div
        ref={searchWrapRef}
        className={
          mobileSearchOpen
            ? 'fixed left-3 right-3 top-20 z-50 md:relative md:left-auto md:right-auto md:top-auto md:mx-4 md:block md:max-w-md md:flex-1'
            : 'relative mx-4 hidden max-w-md flex-1 md:block'
        }
      >
        <div className="relative flex items-center">
          <svg className="pointer-events-none absolute left-3 h-4 w-4 text-sub" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={searchRef}
            value={search}
            onChange={(event) => {
              const nextValue = event.target.value
              setSearch(nextValue)
              setSearchOpen(true)
              const trimmed = nextValue.trim()
              if (trimmed.length < 2) {
                setSearchHits([])
                setSearchStatus(trimmed ? 'Enter at least 2 characters.' : 'Type to search the campus directory.')
                setSearchBusy(false)
              }
            }}
            onFocus={() => setSearchOpen(true)}
            placeholder="Search students, guardians, LRD receipts, or classes..."
            className="crm-input w-full py-1.5 pl-9 pr-12 text-xs"
          />
          <span className="crm-subtle absolute right-2.5 hidden rounded px-1.5 py-0.5 text-[11px] text-sub sm:inline">Ctrl K</span>
          {mobileSearchOpen ? (
            <button
              type="button"
              className="absolute right-2.5 text-xs text-sub hover:text-main md:hidden"
              onClick={() => {
                setMobileSearchOpen(false)
                setSearchOpen(false)
              }}
            >
              Close
            </button>
          ) : null}
        </div>
        {searchOpen ? (
          <div className="crm-card absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto p-1.5 shadow-xl">
            {searchBusy ? <p className="p-3 text-xs text-sub">Searching…</p> : null}
            {!searchBusy && searchStatus ? <p className="p-3 text-xs text-sub">{searchStatus}</p> : null}
            {!searchBusy
              ? searchHits.map((hit) => (
                  <button
                    key={`${hit.type}-${hit.id}`}
                    type="button"
                    className="crm-hover flex w-full items-center justify-between p-3 text-left text-xs"
                      onClick={() => {
                        setSearchOpen(false)
                        setMobileSearchOpen(false)
                        setSearch('')
                        confirmNavigation(() => navigate(hit.href))
                      }}
                  >
                    <div>
                      <span className="badge badge-neutral mr-2 py-0 text-[10px]">{hit.type}</span>
                      <span className="font-semibold text-main">{hit.title}</span>
                      <div className="mt-0.5 text-sub">{hit.meta}</div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--brand-text)' }}>
                      <span>Open</span>
                      <ArrowRightIcon />
                    </span>
                  </button>
                ))
              : null}
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center space-x-1.5 sm:space-x-2">
        <NetworkStatusPill />
        <Button
          variant="plain"
          className="icon-plain md:hidden"
          aria-label="Search campus"
          data-tooltip="Search campus"
          onClick={() => {
            setMobileSearchOpen((open) => {
              const next = !open
              if (next) {
                setSearchOpen(true)
                setTimeout(() => searchRef.current?.focus(), 0)
              }
              return next
            })
          }}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </Button>
        <Button
          variant="secondary"
          className="inline-flex items-center space-x-1 px-2 py-1.5 text-xs sm:space-x-1.5 sm:px-2.5"
          aria-label="Toggle USD reference alongside LRD"
          data-tooltip="Show optional USD reference alongside LRD"
          onClick={() => {
            const next = !preferences.showUsd
            setUsdReference(next)
            pushToast(next ? 'Showing optional USD equivalent next to LRD.' : 'Showing LRD amounts only.', 'info')
          }}
        >
          <span className="font-semibold text-main">LRD</span>
          <span className="text-[10px] text-sub">{preferences.showUsd ? '+ USD' : 'Only'}</span>
        </Button>
        <Button
          variant="plain"
          className="icon-plain hidden sm:inline-flex"
          data-tooltip={preferences.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label="Switch theme"
          onClick={() => {
            const next = preferences.theme === 'dark' ? 'light' : 'dark'
            setTheme(next)
            pushToast(`Switched campus theme to ${next === 'dark' ? 'Dark' : 'Light'} mode.`, 'info')
          }}
        >
          {preferences.theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </Button>
        <div className="relative hidden sm:block">
          <Button
            ref={appearanceBtnRef}
            variant="plain"
            className="icon-plain"
            aria-label="Appearance"
            aria-expanded={appearanceOpen}
            data-tooltip="Appearance"
            onClick={() => {
              const rect = appearanceBtnRef.current?.getBoundingClientRect()
              if (rect) {
                setAppearanceBox({ top: rect.bottom + 8, right: Math.max(12, window.innerWidth - rect.right) })
              }
              setAppearanceOpen((open) => !open)
            }}
          >
            <PaletteIcon />
          </Button>
          {appearanceOpen && appearanceBox
            ? createPortal(
                <div
                  ref={appearancePopoverRef}
                  className="crm-card fixed z-50 w-72 space-y-4 p-4 shadow-xl"
                  style={{ top: appearanceBox.top, right: appearanceBox.right }}
                >
                  <div className="flex items-center justify-between border-b crm-border pb-2.5">
                    <span className="text-xs font-semibold text-main">Campus Theme Tokens</span>
                    <button type="button" className="text-xs text-sub hover:text-main" onClick={() => setAppearanceOpen(false)} aria-label="Close appearance">
                      Close
                    </button>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-sub">Surface Mode</p>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="secondary"
                        className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium ${preferences.theme === 'light' ? 'border-blue-500' : ''}`}
                        onClick={() => setTheme('light')}
                      >
                        <SunIcon className="h-3.5 w-3.5" />
                        <span>Light</span>
                      </Button>
                      <Button
                        variant="secondary"
                        className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium ${preferences.theme === 'dark' ? 'border-blue-500' : ''}`}
                        onClick={() => setTheme('dark')}
                      >
                        <MoonIcon className="h-3.5 w-3.5" />
                        <span>Dark</span>
                      </Button>
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-sub">Brand Accent</p>
                    <div className="grid grid-cols-4 gap-2">
                      {(['blue', 'slate', 'emerald', 'indigo'] as AccentName[]).map((accent) => (
                        <button
                          key={accent}
                          type="button"
                          className="flex items-center justify-center space-x-1 rounded border crm-border px-2 py-1.5 text-xs font-medium text-main"
                          onClick={() => {
                            setAccent(accent)
                            pushToast(`Updated brand accent to ${accent}.`, 'info')
                          }}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${accentDot[accent]}`} />
                          <span className="capitalize">{accent === 'emerald' ? 'Green' : accent}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <Select
                    ariaLabel="Typography"
                    value={preferences.font}
                    options={[
                      { value: 'inter', label: 'Inter (Standard Sans)' },
                      { value: 'jakarta', label: 'Plus Jakarta Sans' },
                      { value: 'system', label: 'System UI' },
                    ]}
                    onChange={(value) => {
                      setFont(value as FontName)
                      pushToast('Updated campus typography.', 'info')
                    }}
                  />
                </div>,
                document.body,
              )
            : null}
        </div>
        <GojoAiButton
          pane={pane?.id ?? 'dashboard'}
          tooltip="Ask Gojo"
          onOpen={() => {
            setAiSeed(null)
            setAiOpen(true)
          }}
        />
        {canSeeAudit(role) ? (
          <Button
            variant="secondary"
            className="inline-flex items-center space-x-1.5 px-2 py-1.5 text-xs sm:px-2.5"
            aria-label="Campus Audit Log"
            data-tooltip="Campus Audit Log"
            onClick={() => {
              setAuditTab('log')
              setAuditOpen(true)
            }}
          >
            <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
              <path d="M12 7v5l3 2" />
            </svg>
            <span className="hidden sm:inline">Campus Log</span>
            {auditCount !== null ? (
              <span className="badge badge-neutral py-0 px-1.5 text-[11px] num-tabular">
                {auditCount}
              </span>
            ) : null}
          </Button>
        ) : null}
        <div className="relative">
          <Button
            ref={accountRef}
            variant="secondary"
            className={user ? 'h-8 w-8 rounded-full p-0 overflow-hidden' : 'rounded-full px-2.5 py-1.5 text-xs'}
            aria-label="Account"
            aria-expanded={menuOpen}
            onClick={() => {
              const rect = accountRef.current?.getBoundingClientRect()
              if (!rect) return
              setMenuBox({ top: rect.bottom + 8, right: window.innerWidth - rect.right })
              setSessionError('')
              setSessionsReady(false)
              setMenuOpen((open) => !open)
            }}
          >
            {user ? (
              <Avatar src={user.avatar_url} name={user.display_name} size="sm" className="border-0" />
            ) : (
              'Account'
            )}
          </Button>
          {menuOpen && user && menuBox
            ? createPortal(
                <div
                  ref={accountMenuRef}
                  className="crm-card fixed z-50 w-72 space-y-3 p-4"
                  style={{ top: menuBox.top, right: menuBox.right }}
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar src={user.avatar_url} name={user.display_name} size="md" />
                    <div className="min-w-0 space-y-0.5">
                      <p className="block truncate text-xs font-semibold leading-snug text-main">{user.display_name}</p>
                      <p className="block truncate text-[11px] leading-snug text-sub">{user.email}</p>
                      <p className="block text-[11px] leading-snug text-sub">{user.is_dev ? 'Dev' : roleLabel(user.role)}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium uppercase text-sub">This browser</p>
                    {sessionError ? <ErrorState>{sessionError}</ErrorState> : null}
                    {!sessionError && sessionsReady && sessions.length === 0 ? (
                      <EmptyState>No sessions in this browser.</EmptyState>
                    ) : null}
                    {sessions.map((session) => (
                      <div key={session.session_id} className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-xs leading-snug text-body">{session.email}</span>
                          <span className="block text-[11px] leading-snug text-sub">
                            {formatMonroviaDateTime(session.issued_at)}
                          </span>
                        </span>
                        <Button
                          variant="secondary"
                          className="px-2 py-1 text-[11px]"
                          onClick={() => setPending(session)}
                        >
                          Revoke
                        </Button>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:hidden">
                    <span className="text-xs text-sub">Theme</span>
                    <Button
                      variant="secondary"
                      className="px-2.5 py-1 text-xs"
                      onClick={() => {
                        const next = preferences.theme === 'dark' ? 'light' : 'dark'
                        setTheme(next)
                      }}
                    >
                      {preferences.theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
                    </Button>
                  </div>
                  <Button
                    variant="secondary"
                    className="w-full px-3 py-1.5 text-xs"
                    onClick={() => void signOut()}
                  >
                    Sign out
                  </Button>
                </div>,
                document.body,
              )
            : null}
        </div>
      </div>
      <AiAssistModal
        open={aiOpen}
        currentPane={pane?.id ?? 'dashboard'}
        currentSubtab={currentSubtab}
        seed={aiSeed}
        onClose={() => {
          setAiOpen(false)
          setAiSeed(null)
        }}
      />
      <SmsWalletTopUpModal open={topUpOpen} onClose={onTopUpClose} />
      <AuditDrawer open={auditOpen} initialTab={auditTab} onClose={() => setAuditOpen(false)} />
      <ConfirmDialog
        open={pending != null}
        title="Revoke session"
        message="This signs out the session stored in this browser."
        confirmLabel={revoking ? 'Revoking' : 'Revoke'}
        busy={revoking}
        onClose={() => setPending(null)}
        onConfirm={() => void confirmRevoke()}
      />
      <ConfirmDialog
        open={confirmSignOut}
        title="Unsynced offline changes"
        message={`You have ${unsyncedCount} unsynced offline ${unsyncedCount === 1 ? 'change' : 'changes'}. Signing out now will permanently discard ${unsyncedCount === 1 ? 'it' : 'them'} and clear all cached data on this device.`}
        confirmLabel="Sign Out & Discard"
        destructive
        onClose={() => setConfirmSignOut(false)}
        onConfirm={() => void forceSignOut()}
      />
    </header>
  )
}

const accentDot: Record<AccentName, string> = {
  blue: 'bg-blue-600',
  slate: 'bg-slate-700',
  emerald: 'bg-emerald-600',
  indigo: 'bg-indigo-600',
}

function MoonIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}

function SunIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  )
}

function PaletteIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <circle cx="8" cy="10" r="1" />
      <circle cx="12" cy="8" r="1" />
      <circle cx="16" cy="11" r="1" />
    </svg>
  )
}
