import { useEffect, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  fetchAnnouncementDetail,
  fetchAnnouncements,
  type AnnouncementRecord,
} from '../../service/communications.ts'
import {
  updateParentPreferences,
  type PortalPreferences,
} from '../../service/parentPortal.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { Drawer } from '../Drawer.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'

export function ParentAnnouncementsTab({
  preferences,
  onPreferencesUpdated,
}: {
  preferences: PortalPreferences
  onPreferencesUpdated: (next: PortalPreferences) => void
}) {
  const [items, setItems] = useState<AnnouncementRecord[]>([])
  const [search, setSearch] = useState('')
  const [loadedSearch, setLoadedSearch] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [active, setActive] = useState<AnnouncementRecord | null>(null)
  const loading = loadedSearch !== search

  const [whatsappInput, setWhatsappInput] = useState(preferences.whatsapp_phone)
  const [prevWhatsapp, setPrevWhatsapp] = useState(preferences.whatsapp_phone)
  const [savingPrefs, setSavingPrefs] = useState(false)

  if (preferences.whatsapp_phone !== prevWhatsapp) {
    setPrevWhatsapp(preferences.whatsapp_phone)
    setWhatsappInput(preferences.whatsapp_phone)
  }

  useEffect(() => {
    let cancelled = false
    void fetchAnnouncements({ search })
      .then((res) => {
        if (!cancelled) {
          setError('')
          setItems(res.results)
          setLoadedSearch(search)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load announcements.')
          setLoadedSearch(search)
        }
      })
    return () => {
      cancelled = true
    }
  }, [search])

  async function togglePreference(field: 'sms_consent' | 'email_consent', nextValue: boolean) {
    setSavingPrefs(true)
    try {
      const updated = await updateParentPreferences({ [field]: nextValue })
      onPreferencesUpdated(updated)
      pushToast(
        field === 'sms_consent'
          ? `SMS alerts ${nextValue ? 'enabled' : 'disabled'}.`
          : `Email alerts ${nextValue ? 'enabled' : 'disabled'}.`,
        'success',
      )
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to update consent preferences.', 'danger')
    } finally {
      setSavingPrefs(false)
    }
  }

  async function saveWhatsappPhone() {
    setSavingPrefs(true)
    try {
      const updated = await updateParentPreferences({ whatsapp_phone: whatsappInput.trim() })
      onPreferencesUpdated(updated)
      pushToast('WhatsApp number updated.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to update WhatsApp number.', 'danger')
    } finally {
      setSavingPrefs(false)
    }
  }

  async function openNotice(row: AnnouncementRecord) {
    try {
      const detail = await fetchAnnouncementDetail(row.id)
      setActive(detail)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to open announcement.', 'danger')
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-main">School Announcements</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notices..."
            className="crm-input w-56 px-3 py-1.5 text-xs"
          />
        </div>

        {error ? <ErrorState>{error}</ErrorState> : null}

        {loading ? (
          <LoadingState variant="skeleton" rows={5} label="Loading announcements..." />
        ) : items.length === 0 ? (
          <EmptyState>No published announcements match your search.</EmptyState>
        ) : (
          <div className="space-y-2.5">
            {items.map((row) => (
              <Card
                key={row.id}
                className="crm-hover cursor-pointer space-y-1.5 p-4"
                onClick={() => void openNotice(row)}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-main">{row.title}</div>
                  <Badge tone="info">{row.audience_label}</Badge>
                </div>
                <p className="line-clamp-2 text-xs text-body">{row.body}</p>
                <div className="text-[11px] text-sub">
                  {row.published_at
                    ? `Published ${formatMonroviaDateTime(row.published_at)}`
                    : formatMonroviaDateTime(row.created_at)}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <Card className="space-y-4 p-4 text-xs">
          <div>
            <h2 className="text-sm font-semibold text-main">SMS &amp; Notification Consent</h2>
            <p className="mt-0.5 text-[11px] text-sub">
              Control how Gojo Institute delivers attendance alerts, fee notices, and campus
              updates.
            </p>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border crm-border p-3">
            <div>
              <div className="font-medium text-main">SMS &amp; WhatsApp Consent</div>
              <div className="text-[11px] text-sub">
                Receive urgent attendance and fee alerts via SMS/WhatsApp
              </div>
            </div>
            <input
              type="checkbox"
              className="h-4 w-4 accent-blue-600"
              checked={preferences.sms_consent}
              disabled={savingPrefs}
              onChange={(e) => void togglePreference('sms_consent', e.target.checked)}
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border crm-border p-3">
            <div>
              <div className="font-medium text-main">Email Consent</div>
              <div className="text-[11px] text-sub">
                Receive inquiry replies and circulars by email
              </div>
            </div>
            <input
              type="checkbox"
              className="h-4 w-4 accent-blue-600"
              checked={preferences.email_consent}
              disabled={savingPrefs}
              onChange={(e) => void togglePreference('email_consent', e.target.checked)}
            />
          </label>

          <div className="space-y-1.5">
            <label className="block font-medium text-body" htmlFor="portalWhatsapp">
              WhatsApp Number
            </label>
            <div className="flex gap-2">
              <input
                id="portalWhatsapp"
                type="tel"
                value={whatsappInput}
                onChange={(e) => setWhatsappInput(e.target.value)}
                placeholder="+231775000000"
                className="crm-input min-w-0 flex-1 px-3 py-1.5 text-xs"
              />
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                disabled={savingPrefs}
                onClick={() => void saveWhatsappPhone()}
              >
                Save
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Drawer
        open={Boolean(active)}
        title={active?.title ?? 'Announcement'}
        onClose={() => setActive(null)}
      >
        {active ? (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info">{active.audience_label}</Badge>
              <span className="text-[11px] text-sub">
                {active.published_at
                  ? formatMonroviaDateTime(active.published_at)
                  : formatMonroviaDateTime(active.created_at)}
              </span>
            </div>
            <p className="whitespace-pre-wrap leading-relaxed text-body">{active.body}</p>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
