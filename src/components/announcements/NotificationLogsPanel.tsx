import { useEffect, useState } from 'react'
import { isApiError } from '../../service/apiClient.ts'
import {
  fetchNotificationLogs,
  type NotificationLogRecord,
} from '../../service/communications.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { Select } from '../Select.tsx'

const CHANNEL_OPTIONS = [
  { value: '', label: 'All channels' },
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
  { value: 'whatsapp', label: 'WhatsApp' },
]

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'QUEUED', label: 'Queued' },
  { value: 'SENT', label: 'Sent' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'UNCONFIGURED', label: 'Unconfigured' },
]

function statusTone(status: NotificationLogRecord['status']): BadgeTone {
  switch (status) {
    case 'SENT':
    case 'DELIVERED':
      return 'success'
    case 'QUEUED':
      return 'info'
    case 'UNCONFIGURED':
      return 'warn'
    case 'FAILED':
      return 'danger'
    default:
      return 'neutral'
  }
}

export function NotificationLogsPanel() {
  const [logs, setLogs] = useState<NotificationLogRecord[]>([])
  const [channel, setChannel] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void fetchNotificationLogs({ channel, status, search })
      .then((payload) => {
        if (cancelled) return
        setLogs(payload.results)
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(isApiError(err) ? err.detail : 'Unable to load notification logs.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [channel, status, search])

  const hasFilters = Boolean(channel || status || search)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search recipient or subject..."
          className="crm-input w-56 px-3 py-1.5 text-xs"
        />
        <div className="w-36">
          <Select ariaLabel="Filter channel" value={channel} options={CHANNEL_OPTIONS} onChange={setChannel} />
        </div>
        <div className="w-40">
          <Select ariaLabel="Filter status" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        </div>
        <ClearFiltersButton
          visible={hasFilters}
          onClick={() => {
            setSearch('')
            setChannel('')
            setStatus('')
          }}
        />
      </div>

      {error ? <ErrorState>{error}</ErrorState> : null}

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Logged At</th>
              </tr>
            </thead>
            <tbody className="divide-y crm-border text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sub">
                    Loading delivery logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6">
                    <EmptyState>No notification delivery logs recorded yet.</EmptyState>
                  </td>
                </tr>
              ) : (
                logs.map((row) => (
                  <tr key={row.id} className="crm-hover">
                    <td className="px-4 py-3 uppercase text-sub">{row.channel}</td>
                    <td className="px-4 py-3 font-medium text-main">{row.recipient || '—'}</td>
                    <td className="px-4 py-3 text-body">{row.subject || '—'}</td>
                    <td className="px-4 py-3 text-sub">{row.provider || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sub">{formatMonroviaDateTime(row.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
