import { useNetworkStatus } from '../hooks/useNetworkStatus.ts'
import { formatMonroviaDateTime } from '../utils/datetime.ts'

export function NetworkStatusPill({ className = '' }: { className?: string }) {
  const { status, lastSyncedAt } = useNetworkStatus()

  if (status === 'online') {
    return null
  }

  const syncedText = lastSyncedAt
    ? `Last synced ${formatMonroviaDateTime(lastSyncedAt)}`
    : 'Not synced yet'

  if (status === 'offline') {
    return (
      <span
        role="status"
        aria-live="polite"
        data-tooltip={`Offline. ${syncedText}.`}
        className={`badge badge-warn inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium ${className}`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
        <span>Offline</span>
      </span>
    )
  }

  return (
    <span
      role="status"
      aria-live="polite"
      data-tooltip={`Syncing changes. ${syncedText}.`}
      className={`badge badge-info inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium ${className}`}
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" aria-hidden="true" />
      <span>Syncing</span>
    </span>
  )
}
