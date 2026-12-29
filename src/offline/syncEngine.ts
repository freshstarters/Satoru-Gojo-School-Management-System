import { notifySyncState, notifySynced } from '../hooks/useNetworkStatus.ts'
import { pushToast } from '../hooks/useToasts.ts'
import {
  addOutboxItem,
  deleteOutboxItem,
  openOfflineDb,
  putOutboxItem,
  readAllOutboxItems,
  readCachedResponse,
  readSyncCursor,
  upsertCollectionRecords,
  wipeAllOfflineDatabases,
  writeCachedResponse,
  writeSyncCursor,
  type OutboxItem,
} from './db.ts'
import {
  classifyOfflineMutation,
  createTempOfflineId,
  deltaResourceForGet,
  findTempIdInValue,
  replaceTempIdInValue,
  resourceForPath,
} from './guardrails.ts'
import { applyOptimisticOfflineMutation } from './optimisticCache.ts'

export type SyncSnapshot = {
  items: OutboxItem[]
  pendingCount: number
  conflictCount: number
  failedCount: number
  isDraining: boolean
  lastSyncedAt: string | null
  activeUserId: string | null
}

type NetworkExecuteResult = {
  status: number
  data: unknown
  syncTimestamp: string | null
  code?: string
  detail?: string
  serverRecord?: unknown
}

export type NetworkTransport = (request: {
  method: string
  path: string
  body?: unknown
  idempotencyKey?: string
  ifUnmatchedSince?: string
}) => Promise<NetworkExecuteResult>

type RefreshListener = (resources: string[]) => void

const BACKOFF_MS = [2000, 4000, 8000, 16000, 30000]

let activeUser: { id: string; appScope: string; role: string } | null = null
let transport: NetworkTransport | null = null
let items: OutboxItem[] = []
let isDraining = false
let drainTimer: ReturnType<typeof setTimeout> | null = null
let lastSyncedAt: string | null = null
let windowListenersBound = false

const subscribers = new Set<() => void>()
const refreshListeners = new Set<RefreshListener>()

function buildSnapshot(): SyncSnapshot {
  let pendingCount = 0
  let conflictCount = 0
  let failedCount = 0
  for (const item of items) {
    if (item.status === 'pending' || item.status === 'syncing') pendingCount += 1
    else if (item.status === 'conflict') conflictCount += 1
    else if (item.status === 'failed') failedCount += 1
  }
  return {
    items,
    pendingCount,
    conflictCount,
    failedCount,
    isDraining,
    lastSyncedAt,
    activeUserId: activeUser?.id ?? null,
  }
}

let snapshot: SyncSnapshot = buildSnapshot()

function emit() {
  snapshot = buildSnapshot()
  for (const listener of subscribers) listener()
}

function emitRefresh(resources: string[]) {
  if (!resources.length) return
  const unique = Array.from(new Set(resources))
  for (const listener of refreshListeners) listener(unique)
}

export function subscribeSyncState(listener: () => void) {
  subscribers.add(listener)
  return () => {
    subscribers.delete(listener)
  }
}

export function getSyncSnapshot(): SyncSnapshot {
  return snapshot
}

export function subscribeOfflineRefresh(listener: RefreshListener) {
  refreshListeners.add(listener)
  return () => {
    refreshListeners.delete(listener)
  }
}

export function registerNetworkTransport(fn: NetworkTransport) {
  transport = fn
}

export function isOfflineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

function bindListeners() {
  if (windowListenersBound || typeof window === 'undefined') return
  windowListenersBound = true
  window.addEventListener('online', () => {
    void drainOutbox()
  })
}

export async function bindOfflineUser(user: { id: string; app_scope?: string; role: string }) {
  bindListeners()
  const appScope = user.app_scope || 'demo'
  activeUser = { id: user.id, appScope, role: user.role }
  await openOfflineDb(appScope, user.id)
  items = await readAllOutboxItems()
  // Reset any stale 'syncing' items from a previous interrupted tab load.
  for (const item of items) {
    if (item.status === 'syncing') {
      item.status = 'pending'
      await putOutboxItem(item)
    }
  }
  emit()
  if (!isOfflineNow() && items.some((item) => item.status === 'pending')) {
    void drainOutbox()
  }
}

export async function clearOfflineUser() {
  if (drainTimer) {
    clearTimeout(drainTimer)
    drainTimer = null
  }
  isDraining = false
  activeUser = null
  items = []
  lastSyncedAt = null
  notifySyncState(false)
  await wipeAllOfflineDatabases()
  emit()
}

function extractRecords(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) {
    return data.filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'))
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>
    if (Array.isArray(obj.results)) {
      return obj.results.filter(
        (row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'),
      )
    }
  }
  return []
}

export async function persistGetResponse(
  path: string,
  data: unknown,
  syncTimestamp: string | null,
) {
  if (!activeUser || path.startsWith('/auth/') || path.startsWith('/reports/jobs/')) return
  const resource = resourceForPath(path)
  const ts = syncTimestamp || new Date().toISOString()
  await writeCachedResponse({
    path,
    resource,
    data,
    cachedAt: new Date().toISOString(),
    syncTimestamp: ts,
  })
  const deltaResource = deltaResourceForGet(path)
  if (deltaResource) {
    const records = extractRecords(data)
    if (records.length) {
      await upsertCollectionRecords(deltaResource, records)
    }
    const existingCursor = await readSyncCursor(deltaResource)
    if (!existingCursor || ts > existingCursor.updatedSince) {
      await writeSyncCursor({
        resource: deltaResource,
        updatedSince: ts,
        lastSyncedAt: ts,
      })
    }
  }
  lastSyncedAt = ts
  notifySynced(ts)
  emit()
}

export async function readFromOfflineCache<T>(path: string): Promise<{ hit: boolean; data: T | null; syncTimestamp: string | null }> {
  if (!activeUser || path.startsWith('/auth/') || path.startsWith('/reports/jobs/')) {
    return { hit: false, data: null, syncTimestamp: null }
  }
  const entry = await readCachedResponse(path)
  if (!entry) return { hit: false, data: null, syncTimestamp: null }
  return { hit: true, data: entry.data as T, syncTimestamp: entry.syncTimestamp }
}

export function revalidateGetInBackground(
  path: string,
  previousData: unknown,
  fetcher: () => Promise<{ data: unknown; syncTimestamp: string | null }>,
  onUpdated?: (data: unknown) => void,
) {
  if (!activeUser || isOfflineNow()) return
  const resource = resourceForPath(path)
  void fetcher()
    .then(async (result) => {
      await persistGetResponse(path, result.data, result.syncTimestamp)
      onUpdated?.(result.data)
      let changed = false
      try {
        changed = JSON.stringify(previousData) !== JSON.stringify(result.data)
      } catch {
        changed = true
      }
      if (changed) {
        emitRefresh([resource])
      }
    })
    .catch(() => {
      // Background revalidation failures are silent while cached data is displayed.
    })
}

export type EnqueueResult =
  | { queued: true; data: unknown; item: OutboxItem }
  | { queued: false; reason: string }

export async function tryQueueOfflineMutation(options: {
  method: string
  path: string
  body: unknown
  idempotencyKey?: string
  ifUnmatchedSince?: string
}): Promise<EnqueueResult> {
  const policy = classifyOfflineMutation(options.method, options.path, options.body)
  if (!policy.allowed) {
    return { queued: false, reason: policy.reason }
  }

  const upper = options.method.toUpperCase()
  const isCreate = upper === 'POST' && !options.path.includes('/bulk/') && !options.path.includes('/sheet/')
  const tempId = isCreate ? createTempOfflineId() : null
  const dependsOnTempId =
    findTempIdInValue(options.path) ?? findTempIdInValue(options.body) ?? null

  const idemKey = options.idempotencyKey || crypto.randomUUID()
  const item = await addOutboxItem({
    idempotencyKey: idemKey,
    method: upper,
    url: options.path,
    payload: options.body ?? null,
    baseUpdatedAt: options.ifUnmatchedSince ?? null,
    resource: policy.resource,
    resourceKey: policy.resourceKey,
    tempId,
    dependsOnTempId,
    label: policy.label,
    status: 'pending',
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
    conflictServerRecord: null,
    conflictDetail: null,
    createdAt: new Date().toISOString(),
  })

  items = [...items, item]
  const optimisticData = await applyOptimisticOfflineMutation(
    upper,
    options.path,
    options.body,
    tempId,
  )
  emit()
  emitRefresh([policy.resource])
  pushToast(`Saved offline: ${policy.label}`, 'info')
  return { queued: true, data: optimisticData, item }
}

async function remapTempIdInOutbox(tempId: string, realId: string) {
  let changed = false
  const nextItems = [...items]
  for (let i = 0; i < nextItems.length; i += 1) {
    const item = nextItems[i]
    const urlUpdated = replaceTempIdInValue(item.url, tempId, realId)
    const payloadUpdated = replaceTempIdInValue(item.payload, tempId, realId)
    const depUpdated = item.dependsOnTempId === tempId ? null : item.dependsOnTempId
    if (urlUpdated !== item.url || payloadUpdated !== item.payload || depUpdated !== item.dependsOnTempId) {
      const updated: OutboxItem = {
        ...item,
        url: urlUpdated,
        payload: payloadUpdated,
        resourceKey: replaceTempIdInValue(item.resourceKey, tempId, realId),
        dependsOnTempId: depUpdated,
      }
      nextItems[i] = updated
      await putOutboxItem(updated)
      changed = true
    }
  }
  if (changed) items = nextItems
}

export async function drainOutbox(): Promise<void> {
  if (!activeUser || !transport || isDraining || isOfflineNow()) return
  if (drainTimer) {
    clearTimeout(drainTimer)
    drainTimer = null
  }

  isDraining = true
  notifySyncState(true)
  emit()

  const refreshedResources: string[] = []
  let earliestRetryAt: number | null = null

  try {
    items = await readAllOutboxItems()
    const blockedResourceKeys = new Set<string>()
    const blockedTempIds = new Set<string>()

    for (const item of items) {
      if (item.status === 'conflict' || item.status === 'failed') {
        blockedResourceKeys.add(item.resourceKey)
        if (item.tempId) blockedTempIds.add(item.tempId)
      }
    }

    for (const current of [...items]) {
      if (isOfflineNow()) break
      if (current.status !== 'pending') continue
      if (current.nextRetryAt && Date.now() < current.nextRetryAt) {
        earliestRetryAt =
          earliestRetryAt === null ? current.nextRetryAt : Math.min(earliestRetryAt, current.nextRetryAt)
        blockedResourceKeys.add(current.resourceKey)
        if (current.tempId) blockedTempIds.add(current.tempId)
        continue
      }
      if (
        blockedResourceKeys.has(current.resourceKey) ||
        (current.dependsOnTempId && blockedTempIds.has(current.dependsOnTempId))
      ) {
        continue
      }

      const syncingItem: OutboxItem = { ...current, status: 'syncing', lastError: null }
      await putOutboxItem(syncingItem)
      items = items.map((row) => (row.id === syncingItem.id ? syncingItem : row))
      emit()

      const res = await transport({
        method: syncingItem.method,
        path: syncingItem.url,
        body: syncingItem.payload === null ? undefined : syncingItem.payload,
        idempotencyKey: syncingItem.idempotencyKey,
        ifUnmatchedSince: syncingItem.baseUpdatedAt ?? undefined,
      })

      if (res.status >= 200 && res.status < 300) {
        if (syncingItem.tempId && res.data && typeof res.data === 'object') {
          const serverId = (res.data as Record<string, unknown>).id
          if (typeof serverId === 'string' && serverId && !serverId.startsWith('offline-')) {
            await remapTempIdInOutbox(syncingItem.tempId, serverId)
          }
        }
        if (syncingItem.id !== undefined) {
          await deleteOutboxItem(syncingItem.id)
        }
        items = items.filter((row) => row.id !== syncingItem.id)
        if (res.syncTimestamp) {
          lastSyncedAt = res.syncTimestamp
          notifySynced(res.syncTimestamp)
        }
        refreshedResources.push(syncingItem.resource)
        if (syncingItem.resource === 'payments') refreshedResources.push('invoices')
        emit()
        continue
      }

      if (res.status === 409) {
        const conflicted: OutboxItem = {
          ...syncingItem,
          status: 'conflict',
          conflictServerRecord: res.serverRecord ?? null,
          conflictDetail: res.detail || 'This record changed on the server while you were offline.',
          lastError: res.detail || 'Conflict detected.',
        }
        await putOutboxItem(conflicted)
        items = items.map((row) => (row.id === conflicted.id ? conflicted : row))
        blockedResourceKeys.add(conflicted.resourceKey)
        if (conflicted.tempId) blockedTempIds.add(conflicted.tempId)
        pushToast(`Sync conflict on "${conflicted.label}". Review to resolve.`, 'warn')
        emit()
        continue
      }

      if (res.status === 0 || res.status >= 500) {
        const retryCount = syncingItem.retryCount + 1
        const delay = BACKOFF_MS[Math.min(retryCount - 1, BACKOFF_MS.length - 1)]
        const nextRetryAt = Date.now() + delay
        const deferred: OutboxItem = {
          ...syncingItem,
          status: 'pending',
          retryCount,
          nextRetryAt,
          lastError: res.detail || 'Server temporarily unreachable. Will retry.',
        }
        await putOutboxItem(deferred)
        items = items.map((row) => (row.id === deferred.id ? deferred : row))
        blockedResourceKeys.add(deferred.resourceKey)
        if (deferred.tempId) blockedTempIds.add(deferred.tempId)
        earliestRetryAt =
          earliestRetryAt === null ? nextRetryAt : Math.min(earliestRetryAt, nextRetryAt)
        emit()
        continue
      }

      // Non-409 4xx validation/permission error: pause this resource only.
      const failed: OutboxItem = {
        ...syncingItem,
        status: 'failed',
        lastError: res.detail || `Server rejected request (${res.status}).`,
      }
      await putOutboxItem(failed)
      items = items.map((row) => (row.id === failed.id ? failed : row))
      blockedResourceKeys.add(failed.resourceKey)
      if (failed.tempId) blockedTempIds.add(failed.tempId)
      emit()
    }
  } finally {
    isDraining = false
    notifySyncState(false)
    emit()
    if (refreshedResources.length) {
      emitRefresh(refreshedResources)
    }
    if (earliestRetryAt !== null && !isOfflineNow()) {
      const waitMs = Math.max(1000, earliestRetryAt - Date.now())
      drainTimer = setTimeout(() => {
        drainTimer = null
        void drainOutbox()
      }, waitMs)
    }
  }
}

export async function resolveKeepServer(outboxId: number): Promise<void> {
  const target = items.find((row) => row.id === outboxId)
  if (!target) return
  await deleteOutboxItem(outboxId)
  items = items.filter((row) => row.id !== outboxId)
  if (target.conflictServerRecord && target.resource === 'grades') {
    const server = target.conflictServerRecord as Record<string, unknown>
    const mp = (server.marking_period ?? {}) as Record<string, unknown>
    const path = `/grades/sheet/?classroom_id=${encodeURIComponent(String(server.classroom_id ?? ''))}&subject_id=${encodeURIComponent(String(server.subject_id ?? ''))}&marking_period_id=${encodeURIComponent(String(mp.id ?? ''))}`
    await writeCachedResponse({
      path,
      resource: 'grades',
      data: server,
      cachedAt: new Date().toISOString(),
      syncTimestamp: new Date().toISOString(),
    })
  }
  emit()
  emitRefresh([target.resource])
  pushToast('Kept server version.', 'info')
  void drainOutbox()
}

export async function resolveKeepMine(outboxId: number): Promise<void> {
  const target = items.find((row) => row.id === outboxId)
  if (!target) return
  const updated: OutboxItem = {
    ...target,
    idempotencyKey: crypto.randomUUID(),
    baseUpdatedAt: null,
    status: 'pending',
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
    conflictServerRecord: null,
    conflictDetail: null,
  }
  await putOutboxItem(updated)
  items = items.map((row) => (row.id === outboxId ? updated : row))
  emit()
  await drainOutbox()
}

export async function resolveMerge(outboxId: number, mergedPayload: unknown): Promise<void> {
  const target = items.find((row) => row.id === outboxId)
  if (!target) return
  const updated: OutboxItem = {
    ...target,
    payload: mergedPayload,
    idempotencyKey: crypto.randomUUID(),
    baseUpdatedAt: null,
    status: 'pending',
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
    conflictServerRecord: null,
    conflictDetail: null,
  }
  await putOutboxItem(updated)
  items = items.map((row) => (row.id === outboxId ? updated : row))
  emit()
  await drainOutbox()
}

export async function retryOutboxItem(outboxId: number): Promise<void> {
  const target = items.find((row) => row.id === outboxId)
  if (!target) return
  const updated: OutboxItem = {
    ...target,
    status: 'pending',
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
  }
  await putOutboxItem(updated)
  items = items.map((row) => (row.id === outboxId ? updated : row))
  emit()
  await drainOutbox()
}

export async function discardOutboxItem(outboxId: number): Promise<void> {
  const target = items.find((row) => row.id === outboxId)
  if (!target) return
  await deleteOutboxItem(outboxId)
  items = items.filter((row) => row.id !== outboxId)
  emit()
  emitRefresh([target.resource])
  pushToast(`Discarded "${target.label}".`, 'info')
  void drainOutbox()
}
