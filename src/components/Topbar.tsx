import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { pushToast } from '../hooks/useToasts.ts'
import { useUnsavedGuard } from '../hooks/unsavedGuardContext.ts'
import { setAccent, setFont, setTheme, setUsdReference, usePreferences, type AccentName, type FontName } from '../hooks/usePreferences.ts'
import { canSeeAi, canSeeAudit, dashboardTitle, roleLabel, type Pane } from '../navigation.ts'
import { formatMonroviaDateTime } from '../utils/datetime.ts'
import { fetchSessions, isApiError, refreshSession, revokeSession, type BrowserSession } from '../service/apiClient.ts'
import { fetchSearch, type SearchHit } from '../service/search.ts'
import { useSchoolProfile } from '../school/school-profile.ts'
import { Avatar } from './Avatar.tsx'
import { Button } from './Button.tsx'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { Drawer } from './Drawer.tsx'
import { EmptyState, ErrorState } from './EmptyState.tsx'
import { ArrowRightIcon } from './Icons.tsx'
import { Select } from './Select.tsx'
import { MenuButton } from './Sidebar.tsx'
import { AiAssistModal } from './ai/AiAssistModal.tsx'
import { subscribeAiModalOpen, type AiModalSeed } from './ai/aiModalBus.ts'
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
  const preferences = usePreferences()
  const profile = useSchoolProfile()
  const navigate = useNavigate()
  const { confirmNavigation } = useUnsavedGuard()
  const searchWrapRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const appearanceWrapRef = useRef<HTMLDivElement>(null)
  const accountRef = useRef<HTMLButtonElement>(null)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchHits, setSearchHits] = useState<SearchHit[]>([])
  const [searchStatus, setSearchStatus] = useState('')
  const [searchBusy, setSearchBusy] = useState(false)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuBox, setMenuBox] = useState<{ top: number; right: number } | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiSeed, setAiSeed] = useState<AiModalSeed | null>(null)
  const [auditOpen, setAuditOpen] = useState(false)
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
      if (appearanceOpen && appearanceWrapRef.current && !appearanceWrapRef.current.contains(target)) {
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

  async function signOut() {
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
    <header className="floating-topbar sticky top-3 z-30 mx-3 flex shrink-0 items-center justify-between px-4 sm:mx-4 sm:px-5">
      <div className="flex items-center space-x-3">
        <MenuButton onClick={onMenu} />
        <div className="flex items-center space-x-2 text-sm">
          {profile.schoolName ? <span className="hidden text-sub sm:inline">{profile.schoolName}</span> : null}
          {profile.schoolName ? <span className="hidden text-sub sm:inline">/</span> : null}
          <span className="font-semibold text-main">
            {pane?.id === 'dashboard' ? dashboardTitle(role) : pane?.breadcrumb ?? 'Campus'}
          </span>
        </div>
      </div>
      <div ref={searchWrapRef} className="relative mx-4 max-w-md flex-1">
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
      <div className="flex items-center space-x-2">
        <Button
          variant="secondary"
          className="hidden items-center space-x-1.5 px-2.5 py-1.5 text-xs md:inline-flex"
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
          className="icon-plain"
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
        <div ref={appearanceWrapRef} className="relative">
          <Button variant="plain" aria-label="Appearance" data-tooltip="Appearance" onClick={() => setAppearanceOpen((open) => !open)}>
            <PaletteIcon />
          </Button>
          {appearanceOpen ? (
            <div className="crm-card absolute right-0 z-40 mt-2 w-72 space-y-4 p-4 shadow-xl">
              <div className="flex items-center justify-between border-b crm-border pb-2.5">
                <span className="text-xs font-semibold text-main">Campus Theme Tokens</span>
                <button type="button" className="text-xs text-sub" onClick={() => setAppearanceOpen(false)} aria-label="Close appearance">
                  Close
                </button>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-sub">Surface Mode</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" className={`py-1.5 text-xs font-medium ${preferences.theme === 'light' ? 'border-blue-500' : ''}`} onClick={() => setTheme('light')}>
                    Light
                  </Button>
                  <Button variant="secondary" className={`py-1.5 text-xs font-medium ${preferences.theme === 'dark' ? 'border-blue-500' : ''}`} onClick={() => setTheme('dark')}>
                    Dark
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
            </div>
          ) : null}
        </div>
        {canSeeAi(role) ? (
          <Button
            variant="secondary"
            className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs"
            onClick={() => {
              setAiSeed(null)
              setAiOpen(true)
            }}
          >
            <span className="hidden sm:inline">School AI</span>
            <span className="sm:hidden">AI</span>
          </Button>
        ) : null}
        {canSeeAudit(role) ? (
          <Button variant="secondary" className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs" onClick={() => setAuditOpen(true)}>
            <span className="hidden sm:inline">Campus Log</span>
          </Button>
        ) : null}
        <div ref={appearanceWrapRef} className="relative">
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
                      <p className="block text-[11px] leading-snug text-sub">{roleLabel(user.role)}</p>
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
        seed={aiSeed}
        onClose={() => {
          setAiOpen(false)
          setAiSeed(null)
        }}
      />
      <SmsWalletTopUpModal open={topUpOpen} onClose={onTopUpClose} />
      <Drawer open={auditOpen} title="Campus Log" width="36rem" onClose={() => setAuditOpen(false)}>
        <EmptyState>No activities yet.</EmptyState>
      </Drawer>
      <ConfirmDialog
        open={pending != null}
        title="Revoke session"
        message="This signs out the session stored in this browser."
        confirmLabel={revoking ? 'Revoking' : 'Revoke'}
        busy={revoking}
        onClose={() => setPending(null)}
        onConfirm={() => void confirmRevoke()}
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

function MoonIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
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
