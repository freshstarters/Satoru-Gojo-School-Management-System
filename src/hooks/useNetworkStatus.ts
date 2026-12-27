import { useSyncExternalStore } from 'react'

export type NetworkStatus = 'online' | 'syncing' | 'offline'

type NetworkSnapshot = {
  isOnline: boolean
  status: NetworkStatus
  lastSyncedAt: string | null
}

const SYNC_DEBOUNCE_MS = 200

let isOnline = typeof navigator === 'undefined' ? true : navigator.onLine
let lastSyncedAt: string | null = null
let explicitSyncing = false
let activeWrites = 0
let debouncedWriteSyncing = false
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let listenersBound = false

const subscribers = new Set<() => void>()

function computeStatus(): NetworkStatus {
  if (!isOnline) return 'offline'
  if (explicitSyncing || debouncedWriteSyncing) return 'syncing'
  return 'online'
}

let snapshot: NetworkSnapshot = {
  isOnline,
  status: computeStatus(),
  lastSyncedAt,
}

function emit() {
  snapshot = {
    isOnline,
    status: computeStatus(),
    lastSyncedAt,
  }
  for (const listener of subscribers) {
    listener()
  }
}

function onOnline() {
  isOnline = true
  emit()
}

function onOffline() {
  isOnline = false
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  debouncedWriteSyncing = false
  emit()
}

function bindWindowListeners() {
  if (listenersBound || typeof window === 'undefined') return
  listenersBound = true
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
}

function subscribe(listener: () => void) {
  bindWindowListeners()
  subscribers.add(listener)
  return () => {
    subscribers.delete(listener)
  }
}

function getSnapshot(): NetworkSnapshot {
  return snapshot
}

const serverSnapshot: NetworkSnapshot = {
  isOnline: true,
  status: 'online',
  lastSyncedAt: null,
}

export function beginSyncActivity() {
  activeWrites += 1
  if (activeWrites === 1 && !debounceTimer && isOnline) {
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      if (activeWrites > 0 && isOnline) {
        debouncedWriteSyncing = true
        emit()
      }
    }, SYNC_DEBOUNCE_MS)
  }
}

export function endSyncActivity() {
  activeWrites = Math.max(0, activeWrites - 1)
  if (activeWrites === 0) {
    if (debounceTimer) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
    if (debouncedWriteSyncing) {
      debouncedWriteSyncing = false
      emit()
    }
  }
}

export function notifySyncState(syncing: boolean) {
  if (explicitSyncing === syncing) return
  explicitSyncing = syncing
  emit()
}

export function notifySynced(timestamp?: string | null) {
  const next = timestamp && timestamp.trim() ? timestamp.trim() : new Date().toISOString()
  if (lastSyncedAt === next) return
  lastSyncedAt = next
  emit()
}

export function resetNetworkSyncState() {
  activeWrites = 0
  explicitSyncing = false
  debouncedWriteSyncing = false
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  lastSyncedAt = null
  emit()
}

export function useNetworkStatus(): NetworkSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot)
}
