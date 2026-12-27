import { useEffect, useState } from 'react'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Drawer } from '../Drawer.tsx'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import { useSyncState } from '../../hooks/useSyncState.ts'
import type { OutboxItem, OutboxStatus } from '../../offline/db.ts'
import {
  discardOutboxItem,
  drainOutbox,
  retryOutboxItem,
} from '../../offline/syncEngine.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { ConflictResolutionModal } from './ConflictResolutionModal.tsx'
import { subscribeSyncDrawerOpen } from './syncDrawerBus.ts'

function statusTone(status: OutboxStatus): BadgeTone {
  if (status === 'conflict') return 'warn'
  if (status === 'failed') return 'danger'
  if (status === 'syncing') return 'info'
  return 'neutral'
}

export function SyncStatusDrawer() {
  const [open, setOpen] = useState(false)
  const [resolving, setResolving] = useState<OutboxItem | null>(null)
  const { isOnline } = useNetworkStatus()
  const { items, pendingCount, conflictCount, failedCount, isDraining, lastSyncedAt } =
    useSyncState()

  useEffect(() => {
    return subscribeSyncDrawerOpen(() => setOpen(true))
  }, [])

  const activeResolving = resolving
    ? items.find((row) => row.id === resolving.id) ?? null
    : null

  return (
    <>
      <Drawer
        open={open}
        title="Offline Sync & Outbox"
        width="min(100%, 36rem)"
        onClose={() => setOpen(false)}
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 crm-subtle">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge tone={isOnline ? (isDraining ? 'info' : 'success') : 'warn'}>
                  {isOnline ? (isDraining ? 'Syncing' : 'Online') : 'Offline'}
                </Badge>
                <span className="num-tabular text-sub">
                  {pendingCount} pending · {conflictCount} conflicts · {failedCount} failed
                </span>
              </div>
              <div className="text-[11px] text-sub">
                {lastSyncedAt
                  ? `Last synced ${formatMonroviaDateTime(lastSyncedAt)}`
                  : 'Not synced yet'}
              </div>
            </div>
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              disabled={!isOnline || isDraining || pendingCount === 0}
              onClick={() => void drainOutbox()}
            >
              {isDraining ? 'Syncing...' : 'Sync now'}
            </Button>
          </div>

          {items.length === 0 ? (
            <p className="text-xs text-sub">
              All changes are synced. Offline edits you make will appear here and replay automatically when connected.
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((item) => (
                <div
                  key={item.id ?? item.idempotencyKey}
                  className="rounded-lg border crm-border p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-main">{item.label}</div>
                      <div className="text-[11px] text-sub">
                        {item.method} {item.url} · Queued {formatMonroviaDateTime(item.createdAt)}
                      </div>
                    </div>
                    <Badge tone={statusTone(item.status)}>
                      {item.status === 'conflict'
                        ? 'Conflict'
                        : item.status === 'failed'
                          ? 'Failed'
                          : item.status === 'syncing'
                            ? 'Syncing'
                            : 'Pending'}
                    </Badge>
                  </div>

                  {item.lastError ? (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                      {item.lastError}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {item.status === 'conflict' ? (
                      <Button
                        className="px-2.5 py-1 text-[11px]"
                        onClick={() => setResolving(item)}
                      >
                        Resolve conflict
                      </Button>
                    ) : null}
                    {item.status === 'failed' ? (
                      <Button
                        variant="secondary"
                        className="px-2.5 py-1 text-[11px]"
                        disabled={!isOnline}
                        onClick={() => item.id !== undefined && void retryOutboxItem(item.id)}
                      >
                        Retry
                      </Button>
                    ) : null}
                    <Button
                      variant="secondary"
                      className="px-2.5 py-1 text-[11px]"
                      disabled={item.status === 'syncing'}
                      onClick={() => item.id !== undefined && void discardOutboxItem(item.id)}
                    >
                      Discard
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Drawer>

      <ConflictResolutionModal
        item={activeResolving}
        onClose={() => setResolving(null)}
      />
    </>
  )
}
