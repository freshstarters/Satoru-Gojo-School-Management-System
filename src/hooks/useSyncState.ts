import { useSyncExternalStore } from 'react'
import { getSyncSnapshot, subscribeSyncState, type SyncSnapshot } from '../offline/syncEngine.ts'

const SERVER_SNAPSHOT: SyncSnapshot = {
  items: [],
  pendingCount: 0,
  conflictCount: 0,
  failedCount: 0,
  isDraining: false,
  lastSyncedAt: null,
  activeUserId: null,
}

export function useSyncState(): SyncSnapshot {
  return useSyncExternalStore(subscribeSyncState, getSyncSnapshot, () => SERVER_SNAPSHOT)
}
