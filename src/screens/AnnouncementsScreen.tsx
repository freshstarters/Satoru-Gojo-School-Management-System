import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Badge, type BadgeTone } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { ClearFiltersButton } from '../components/ClearFiltersButton.tsx'
import { EmptyState, ErrorState } from '../components/EmptyState.tsx'
import { Select } from '../components/Select.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { AnnouncementFormModal } from '../components/announcements/AnnouncementFormModal.tsx'
import { AnnouncementInspectorDrawer } from '../components/announcements/AnnouncementInspectorDrawer.tsx'
import { NotificationLogsPanel } from '../components/announcements/NotificationLogsPanel.tsx'
import { ParentInquiriesPanel } from '../components/announcements/ParentInquiriesPanel.tsx'
import { PublishAnnouncementModal } from '../components/announcements/PublishAnnouncementModal.tsx'
import { SmsWalletTopUpModal } from '../components/announcements/SmsWalletTopUpModal.tsx'
import { usePreferences } from '../hooks/usePreferences.ts'
import { pushToast } from '../hooks/useToasts.ts'
import { canSeeSmsWallet, canTopUp } from '../navigation.ts'
import { useSchoolProfile } from '../school/school-profile.ts'
import { isApiError } from '../service/apiClient.ts'
import {
  archiveAnnouncement,
  fetchAnnouncementDetail,
  fetchAnnouncements,
  fetchInquiries,
  fetchSmsWallet,
  publishAnnouncement,
  subscribeSmsWallet,
  updateSmsWallet,
  type AnnouncementRecord,
  type SmsWalletResponse,
} from '../service/communications.ts'
import {
  fetchCampuses,
  fetchGradeLevels,
  fetchIntegrationStatus,
  type CampusRecord,
  type GradeLevel,
} from '../service/settings.ts'
import { formatMonroviaDateTime } from '../utils/datetime.ts'
import { formatLrd, formatUsdEquivalent } from '../utils/money.ts'

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'ARCHIVED', label: 'Archived' },
]

const AUDIENCE_FILTER_OPTIONS = [
  { value: '', label: 'All audiences' },
  { value: 'all_campus', label: 'All Campus' },
  { value: 'parents_only', label: 'Parents Only' },
  { value: 'teachers_only', label: 'Teachers Only' },
  { value: 'students_only', label: 'Students Only' },
  { value: 'campus', label: 'Specific Campus' },
  { value: 'division', label: 'Specific Division' },
  { value: 'grade', label: 'Specific Grade' },
  { value: 'waec_candidates', label: 'WAEC Candidates' },
]

function noticeTone(status: AnnouncementRecord['status']): BadgeTone {
  switch (status) {
    case 'PUBLISHED':
      return 'success'
    case 'SCHEDULED':
      return 'info'
    case 'DRAFT':
      return 'warn'
    default:
      return 'neutral'
  }
}

function txTone(type: string): BadgeTone {
  if (type === 'TOPUP') return 'success'
  if (type === 'REFUND') return 'info'
  return 'warn'
}

export function AnnouncementsScreen() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const preferences = usePreferences()
  const profile = useSchoolProfile()
  const role = user?.role ?? ''

  const canWriteNotice =
    role === 'principal' || role === 'registrar' || role === 'vice_principal_administration'
  const canViewWallet = canSeeSmsWallet(role)
  const canEditWallet = canTopUp(role)
  const isParent = role === 'parent'
  const isInquiryStaff =
    role === 'principal' ||
    role === 'registrar' ||
    role === 'vice_principal_instruction' ||
    role === 'vice_principal_student_affairs' ||
    role === 'vice_principal_administration' ||
    role === 'business_manager' ||
    role === 'teacher'
  const canSeeInquiries = isParent || isInquiryStaff

  const [tab, setTab] = useState('announcements')
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [audienceFilter, setAudienceFilter] = useState('')

  const [wallet, setWallet] = useState<SmsWalletResponse | null>(null)
  const [unitCostInput, setUnitCostInput] = useState('')
  const [savingUnitCost, setSavingUnitCost] = useState(false)
  const [unreadInquiries, setUnreadInquiries] = useState(0)

  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([])
  const [whatsappConfigured, setWhatsappConfigured] = useState(false)

  const initialNavState = location.state as { draftBody?: string; draftSmsMode?: boolean } | null
  const initialDraftBody = canWriteNotice && initialNavState?.draftBody ? initialNavState.draftBody : ''
  const [formOpen, setFormOpen] = useState(Boolean(initialDraftBody))
  const [editing, setEditing] = useState<AnnouncementRecord | null>(null)
  const [draftInitialBody, setDraftInitialBody] = useState(initialDraftBody)
  const [draftInitialSmsMode] = useState(initialNavState?.draftSmsMode ?? true)
  const [inspecting, setInspecting] = useState<AnnouncementRecord | null>(null)
  const [inspectingOpen, setInspectingOpen] = useState(false)
  const [inspectingLoading, setInspectingLoading] = useState(false)
  const [publishingTarget, setPublishingTarget] = useState<AnnouncementRecord | null>(null)
  const [publishingBusy, setPublishingBusy] = useState(false)
  const [publishError, setPublishError] = useState('')
  const [topUpOpen, setTopUpOpen] = useState(false)

  const [announcementsReloadKey, setAnnouncementsReloadKey] = useState(0)
  const loadAnnouncements = useCallback(() => {
    setLoading(true)
    setError('')
    setAnnouncementsReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchAnnouncements({
      search,
      status: statusFilter,
      audience_type: audienceFilter,
    })
      .then((payload) => {
        if (cancelled) return
        setAnnouncements(payload.results)
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(isApiError(err) ? err.detail : 'Unable to load announcements.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [search, statusFilter, audienceFilter, announcementsReloadKey])

  useEffect(() => {
    let cancelled = false
    const syncWallet = () => {
      if (!canViewWallet) return
      void fetchSmsWallet()
        .then((data) => {
          if (cancelled) return
          setWallet(data)
          setUnitCostInput(String(data.unit_cost_lrd))
          setWhatsappConfigured(data.whatsapp_configured)
        })
        .catch(() => undefined)
    }
    syncWallet()
    const unsubscribe = subscribeSmsWallet(syncWallet)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [canViewWallet])

  useEffect(() => {
    if (canSeeInquiries) {
      void fetchInquiries({ page: 1, page_size: 1 })
        .then((res) => setUnreadInquiries(res.unread_count))
        .catch(() => undefined)
    }
  }, [canSeeInquiries])

  useEffect(() => {
    const state = location.state as { draftBody?: string; draftSmsMode?: boolean } | null
    if (!canWriteNotice || !state?.draftBody) return
    navigate(location.pathname, { replace: true, state: null })
  }, [canWriteNotice, location.pathname, location.state, navigate])

  useEffect(() => {
    if (!canWriteNotice) return
    void Promise.all([
      fetchCampuses().catch(() => []),
      fetchGradeLevels().catch(() => []),
      fetchIntegrationStatus().catch(() => null),
    ]).then(([campusRows, gradeRows, statusPayload]) => {
      setCampuses(campusRows)
      setGradeLevels(gradeRows)
      if (statusPayload) {
        setWhatsappConfigured(statusPayload.whatsapp.status === 'configured')
      }
    })
  }, [canWriteNotice])

  async function openInspector(row: AnnouncementRecord) {
    setInspecting(row)
    setInspectingOpen(true)
    setInspectingLoading(true)
    try {
      const detail = await fetchAnnouncementDetail(row.id)
      setInspecting(detail)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to load announcement details.', 'danger')
    } finally {
      setInspectingLoading(false)
    }
  }

  async function openPublishModal(row: AnnouncementRecord) {
    setPublishError('')
    try {
      const detail = await fetchAnnouncementDetail(row.id)
      setPublishingTarget(detail)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to estimate dispatch.', 'danger')
    }
  }

  async function confirmPublish() {
    if (!publishingTarget) return
    setPublishingBusy(true)
    setPublishError('')
    try {
      const updated = await publishAnnouncement(publishingTarget.id)
      setPublishingTarget(null)
      if (inspecting?.id === updated.id) {
        const refreshed = await fetchAnnouncementDetail(updated.id)
        setInspecting(refreshed)
      }
      pushToast(`Published "${updated.title}".`, 'success')
      void loadAnnouncements()
    } catch (err) {
      setPublishError(isApiError(err) ? err.detail : 'Unable to publish announcement.')
    } finally {
      setPublishingBusy(false)
    }
  }

  async function handleArchive(row: AnnouncementRecord) {
    try {
      const updated = await archiveAnnouncement(row.id)
      pushToast('Announcement archived.', 'info')
      if (inspecting?.id === updated.id) {
        setInspecting(updated)
      }
      void loadAnnouncements()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to archive announcement.', 'danger')
    }
  }

  async function saveUnitCost() {
    const val = Number(unitCostInput)
    if (!val || val <= 0) {
      pushToast('Enter a valid unit cost greater than zero.', 'warn')
      return
    }
    setSavingUnitCost(true)
    try {
      const updated = await updateSmsWallet({ unit_cost_lrd: val })
      setWallet(updated)
      pushToast(`Updated SMS unit cost to ${formatLrd(val)}.`, 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to update SMS unit cost.', 'danger')
    } finally {
      setSavingUnitCost(false)
    }
  }

  const tabs = [
    { id: 'announcements', label: 'Announcements' },
    ...(canSeeInquiries
      ? [
          {
            id: 'inquiries',
            label: 'Parent Inquiries',
            badgeCount: isInquiryStaff ? unreadInquiries : 0,
          },
        ]
      : []),
    ...(canViewWallet ? [{ id: 'wallet', label: 'SMS Wallet' }] : []),
    ...(canViewWallet ? [{ id: 'logs', label: 'Delivery Logs' }] : []),
  ]

  const hasFilters = Boolean(search || statusFilter || audienceFilter)

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-col gap-3 border-b crm-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-main">
            Announcements &amp; Parent SMS
          </h1>
          <p className="mt-0.5 text-xs text-sub">
            Broadcast PTA notices, holiday schedules, and exam alerts across Email, SMS, and WhatsApp.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GojoAiButton pane="announcements" variant="secondary" tooltip="Ask Gojo about notices & SMS" />
          {canEditWallet && wallet ? (
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => setTopUpOpen(true)}
            >
              Wallet: {formatLrd(wallet.balance_lrd)} · + Top up
            </Button>
          ) : null}
          {canWriteNotice ? (
            <Button
              variant="primary"
              className="px-3 py-1.5 text-xs"
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              + New Notice
            </Button>
          ) : null}
        </div>
      </div>

      <Subtabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'announcements' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notices..."
              className="crm-input w-52 px-3 py-1.5 text-xs"
            />
            {canViewWallet || canWriteNotice ? (
              <div className="w-36">
                <Select
                  ariaLabel="Filter status"
                  value={statusFilter}
                  options={STATUS_FILTER_OPTIONS}
                  onChange={setStatusFilter}
                />
              </div>
            ) : null}
            <div className="w-44">
              <Select
                ariaLabel="Filter audience"
                value={audienceFilter}
                options={AUDIENCE_FILTER_OPTIONS}
                onChange={setAudienceFilter}
              />
            </div>
            <ClearFiltersButton
              visible={hasFilters}
              onClick={() => {
                setSearch('')
                setStatusFilter('')
                setAudienceFilter('')
              }}
            />
          </div>

          {error ? <ErrorState>{error}</ErrorState> : null}

          <div className="crm-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                    <th className="px-4 py-3">Notice Title</th>
                    <th className="px-4 py-3">Audience</th>
                    <th className="px-4 py-3">Channels</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Status</th>
                    {canWriteNotice ? <th className="px-4 py-3 text-right">Action</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y crm-border text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={canWriteNotice ? 6 : 5} className="px-4 py-6 text-center text-sub">
                        Loading announcements...
                      </td>
                    </tr>
                  ) : announcements.length === 0 ? (
                    <tr>
                      <td colSpan={canWriteNotice ? 6 : 5} className="px-4 py-6">
                        <EmptyState>No announcements found.</EmptyState>
                      </td>
                    </tr>
                  ) : (
                    announcements.map((row) => (
                      <tr
                        key={row.id}
                        className="crm-hover cursor-pointer"
                        onClick={() => void openInspector(row)}
                      >
                        <td className="px-4 py-3 font-medium text-main">{row.title}</td>
                        <td className="px-4 py-3 text-body">{row.audience_label}</td>
                        <td className="px-4 py-3 text-sub">{row.channels.join(' + ')}</td>
                        <td className="px-4 py-3 text-sub">
                          {formatMonroviaDateTime(
                            row.published_at ?? row.scheduled_for ?? row.created_at,
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={noticeTone(row.status)}>{row.status}</Badge>
                        </td>
                        {canWriteNotice ? (
                          <td
                            className="px-4 py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {row.status === 'DRAFT' || row.status === 'SCHEDULED' ? (
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-[11px]"
                                onClick={() => void openPublishModal(row)}
                              >
                                Publish
                              </Button>
                            ) : (
                              <button
                                type="button"
                                className="text-xs font-medium hover:underline"
                                style={{ color: 'var(--brand-text)' }}
                                onClick={() => void openInspector(row)}
                              >
                                Inspect
                              </button>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'inquiries' && canSeeInquiries ? (
        <ParentInquiriesPanel
          isParent={isParent}
          isStaff={isInquiryStaff}
          onUnreadChange={setUnreadInquiries}
        />
      ) : null}

      {tab === 'wallet' && canViewWallet ? (
        <div className="space-y-4">
          {!wallet ? (
            <EmptyState>SMS Wallet details unavailable.</EmptyState>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="crm-card space-y-1.5 rounded-lg p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-sub">Available Balance</span>
                    <Badge tone={wallet.sms_configured ? 'success' : 'warn'}>
                      {wallet.sender_id || 'No Sender ID'}
                    </Badge>
                  </div>
                  <div className="num-tabular text-xl font-semibold text-main">
                    {formatLrd(wallet.balance_lrd)}
                  </div>
                  {preferences.showUsd && profile.lrdPerUsd != null ? (
                    <div className="num-tabular text-xs text-sub">
                      {formatUsdEquivalent(wallet.balance_lrd, profile.lrdPerUsd)}
                    </div>
                  ) : null}
                </div>

                <div className="crm-card space-y-2 rounded-lg p-4">
                  <div className="text-xs text-sub">Per-Segment SMS Cost (LRD)</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      disabled={!canEditWallet || savingUnitCost}
                      value={unitCostInput}
                      onChange={(e) => setUnitCostInput(e.target.value)}
                      className="crm-input num-tabular w-28 px-2.5 py-1.5 text-xs"
                    />
                    {canEditWallet ? (
                      <Button
                        variant="secondary"
                        className="px-2.5 py-1.5 text-xs"
                        disabled={savingUnitCost}
                        onClick={() => void saveUnitCost()}
                      >
                        {savingUnitCost ? 'Saving...' : 'Save'}
                      </Button>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-sub">
                    Gateway: {wallet.sms_configured ? wallet.sms_provider : 'Unconfigured'}
                  </div>
                </div>

                <div className="crm-card flex flex-col justify-between rounded-lg p-4">
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-main">Channel Readiness</div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={wallet.email_configured ? 'success' : 'warn'}>
                        Email {wallet.email_configured ? 'Ready' : 'Off'}
                      </Badge>
                      <Badge tone={wallet.sms_configured ? 'success' : 'warn'}>
                        SMS {wallet.sms_configured ? 'Ready' : 'Off'}
                      </Badge>
                      <Badge tone={wallet.whatsapp_configured ? 'success' : 'neutral'}>
                        WhatsApp {wallet.whatsapp_configured ? 'Ready' : 'Off'}
                      </Badge>
                    </div>
                  </div>
                  {canEditWallet ? (
                    <div className="mt-3">
                      <Button
                        variant="primary"
                        className="w-full px-3 py-1.5 text-xs"
                        onClick={() => setTopUpOpen(true)}
                      >
                        + Top Up SMS Wallet
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="crm-card overflow-hidden">
                <div className="border-b crm-border px-4 py-3 text-xs font-semibold text-main">
                  SMS Wallet Ledger
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Balance After</th>
                        <th className="px-4 py-3">Reference</th>
                        <th className="px-4 py-3">Actor</th>
                        <th className="px-4 py-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y crm-border text-xs">
                      {(wallet.transactions ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6">
                            <EmptyState>No SMS wallet transactions yet.</EmptyState>
                          </td>
                        </tr>
                      ) : (
                        (wallet.transactions ?? []).map((tx) => (
                          <tr key={tx.id} className="crm-hover">
                            <td className="px-4 py-3">
                              <Badge tone={txTone(tx.transaction_type)}>{tx.transaction_type}</Badge>
                            </td>
                            <td className="num-tabular px-4 py-3 font-medium text-main">
                              {tx.transaction_type === 'DISPATCH_DEBIT' ? '-' : '+'}
                              {formatLrd(tx.amount_lrd)}
                            </td>
                            <td className="num-tabular px-4 py-3 text-body">
                              {formatLrd(tx.balance_after_lrd)}
                            </td>
                            <td className="px-4 py-3 text-sub">{tx.reference || tx.note || '—'}</td>
                            <td className="px-4 py-3 text-sub">{tx.created_by_name}</td>
                            <td className="px-4 py-3 text-sub">
                              {formatMonroviaDateTime(tx.created_at)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}

      {tab === 'logs' && canViewWallet ? <NotificationLogsPanel /> : null}

      <AnnouncementFormModal
        open={formOpen}
        editing={editing}
        initialBody={draftInitialBody}
        initialSmsMode={draftInitialSmsMode}
        campuses={campuses}
        gradeLevels={gradeLevels}
        whatsappConfigured={whatsappConfigured}
        onClose={() => {
          setFormOpen(false)
          setDraftInitialBody('')
        }}
        onSaved={() => void loadAnnouncements()}
      />

      <AnnouncementInspectorDrawer
        open={inspectingOpen}
        loading={inspectingLoading}
        announcement={inspecting}
        canWrite={canWriteNotice}
        onClose={() => {
          setInspectingOpen(false)
          setInspecting(null)
        }}
        onEdit={(record) => {
          setInspectingOpen(false)
          setInspecting(null)
          setEditing(record)
          setFormOpen(true)
        }}
        onPublish={(record) => void openPublishModal(record)}
        onArchive={(record) => void handleArchive(record)}
      />

      <PublishAnnouncementModal
        announcement={publishingTarget}
        wallet={wallet}
        busy={publishingBusy}
        error={publishError}
        onClose={() => setPublishingTarget(null)}
        onConfirm={() => void confirmPublish()}
      />

      <SmsWalletTopUpModal
        open={topUpOpen}
        currentBalanceLrd={wallet?.balance_lrd}
        senderId={wallet?.sender_id}
        onClose={() => setTopUpOpen(false)}
        onSuccess={(updated) => setWallet(updated)}
      />
    </div>
  )
}
