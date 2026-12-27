import { useNetworkStatus } from '../hooks/useNetworkStatus.ts'
import { useSyncState } from '../hooks/useSyncState.ts'
import { formatMonroviaDateTime } from '../utils/datetime.ts'
import { openSyncDrawer } from './offline/syncDrawerBus.ts'

export function NetworkStatusPill({ className = '' }: { className?: string }) {
  const { status, lastSyncedAt } = useNetworkStatus()
  const { pendingCount, conflictCount, failedCount, isDraining } = useSyncState()

  const hasIssues = conflictCount > 0 || failedCount > 0
  const hasQueue = pendingCount > 0

  if (status === 'online' && !isDraining && !hasIssues && !hasQueue) {
    return null
  }

  const syncedText = lastSyncedAt
    ? `Last synced ${formatMonroviaDateTime(lastSyncedAt)}`
    : 'Not synced yet'

  if (hasIssues) {
    const label = conflictCount > 0 ? `${conflictCount} conflict${conflictCount === 1 ? '' : 's'}` : `${failedCount} failed`
    return (
      <button
        type="button"
        onClick={() => openSyncDrawer()}
        role="status"
        aria-live="polite"
        data-tooltip={`${label}. Click to review offline sync queue. ${syncedText}.`}
        className={`badge badge-warn inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium ${className}`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
        <span className="num-tabular">{label}</span>
      </button>
    )
  }

  if (status === 'offline') {
    return (
      <button
        type="button"
        onClick={() => openSyncDrawer()}
        role="status"
        aria-live="polite"
        data-tooltip={`Offline. ${hasQueue ? `${pendingCount} queued. ` : ''}${syncedText}.`}
        className={`badge badge-warn inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium ${className}`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
        <span className="num-tabular">{hasQueue ? `Offline (${pendingCount})` : 'Offline'}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={() => openSyncDrawer()}
      role="status"
      aria-live="polite"
      data-tooltip={`Syncing changes. ${hasQueue ? `${pendingCount} pending. ` : ''}${syncedText}.`}
      className={`badge badge-info inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium ${className}`}
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" aria-hidden="true" />
      <span className="num-tabular">{hasQueue ? `Syncing (${pendingCount})` : 'Syncing'}</span>
    </button>
  )
}
