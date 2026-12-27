import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

export type OutboxStatus = 'pending' | 'syncing' | 'conflict' | 'failed'

export type CachedResponseEntry = {
  path: string
  resource: string
  data: unknown
  cachedAt: string
  syncTimestamp: string | null
}

export type CollectionRecordEntry = {
  key: string
  resource: string
  id: string
  record: Record<string, unknown>
  updatedAt: string | null
}

export type SyncCursorEntry = {
  resource: string
  updatedSince: string
  lastSyncedAt: string
}

export type OutboxItem = {
  id?: number
  idempotencyKey: string
  method: string
  url: string
  payload: unknown
  baseUpdatedAt: string | null
  resource: string
  resourceKey: string
  tempId?: string | null
  dependsOnTempId?: string | null
  label: string
  status: OutboxStatus
  retryCount: number
  nextRetryAt: number | null
  lastError: string | null
  conflictServerRecord: unknown
  conflictDetail: string | null
  createdAt: string
}

interface GojoOfflineDB extends DBSchema {
  responses: {
    key: string
    value: CachedResponseEntry
    indexes: { by_resource: string }
  }
  collections: {
    key: string
    value: CollectionRecordEntry
    indexes: { by_resource: string }
  }
  sync_cursors: {
    key: string
    value: SyncCursorEntry
  }
  sync_outbox: {
    key: number
    value: OutboxItem
    indexes: {
      by_status: OutboxStatus
      by_idempotencyKey: string
      by_resourceKey: string
    }
  }
}

const DB_PREFIX = 'gojo-offline-'
const DB_REGISTRY_KEY = 'gojo_offline_dbs'
const DB_VERSION = 1

let activeDbName: string | null = null
let activeDbPromise: Promise<IDBPDatabase<GojoOfflineDB>> | null = null

function readRegistry(): string[] {
  try {
    const raw = window.localStorage.getItem(DB_REGISTRY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function writeRegistry(names: string[]) {
  try {
    const unique = Array.from(new Set(names.filter((name) => name.startsWith(DB_PREFIX))))
    if (unique.length === 0) window.localStorage.removeItem(DB_REGISTRY_KEY)
    else window.localStorage.setItem(DB_REGISTRY_KEY, JSON.stringify(unique))
  } catch {
    // ignore storage errors
  }
}

function registerDbName(name: string) {
  const existing = readRegistry()
  if (!existing.includes(name)) {
    writeRegistry([...existing, name])
  }
}

export function offlineDbNameForUser(appScope: string, userId: string): string {
  const scope = (appScope || 'demo').replace(/[^a-zA-Z0-9_-]/g, '')
  const uid = (userId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '')
  return `${DB_PREFIX}${scope}-${uid}`
}

export function hasOfflineSupport(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined'
}

export async function openOfflineDb(
  appScope: string,
  userId: string,
): Promise<IDBPDatabase<GojoOfflineDB> | null> {
  if (!hasOfflineSupport()) return null
  const name = offlineDbNameForUser(appScope, userId)
  if (activeDbName === name && activeDbPromise) {
    return activeDbPromise
  }
  await closeActiveOfflineDb()
  activeDbName = name
  registerDbName(name)
  activeDbPromise = openDB<GojoOfflineDB>(name, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('responses')) {
        const responses = db.createObjectStore('responses', { keyPath: 'path' })
        responses.createIndex('by_resource', 'resource')
      }
      if (!db.objectStoreNames.contains('collections')) {
        const collections = db.createObjectStore('collections', { keyPath: 'key' })
        collections.createIndex('by_resource', 'resource')
      }
      if (!db.objectStoreNames.contains('sync_cursors')) {
        db.createObjectStore('sync_cursors', { keyPath: 'resource' })
      }
      if (!db.objectStoreNames.contains('sync_outbox')) {
        const outbox = db.createObjectStore('sync_outbox', {
          keyPath: 'id',
          autoIncrement: true,
        })
        outbox.createIndex('by_status', 'status')
        outbox.createIndex('by_idempotencyKey', 'idempotencyKey')
        outbox.createIndex('by_resourceKey', 'resourceKey')
      }
    },
    blocked() {
      // Allow deletion or upgrade once other tabs close.
    },
  })
  return activeDbPromise
}

export async function getActiveOfflineDb(): Promise<IDBPDatabase<GojoOfflineDB> | null> {
  if (!activeDbPromise) return null
  try {
    return await activeDbPromise
  } catch {
    return null
  }
}

export async function closeActiveOfflineDb(): Promise<void> {
  if (activeDbPromise) {
    try {
      const db = await activeDbPromise
      db.close()
    } catch {
      // ignore close errors
    }
  }
  activeDbPromise = null
  activeDbName = null
}

function deleteDatabaseAsync(name: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.deleteDatabase(name)
      request.onsuccess = () => resolve()
      request.onerror = () => resolve()
      request.onblocked = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function wipeAllOfflineDatabases(): Promise<void> {
  const names = new Set<string>(readRegistry())
  if (activeDbName) names.add(activeDbName)
  await closeActiveOfflineDb()

  if (!hasOfflineSupport()) {
    writeRegistry([])
    return
  }

  try {
    const anyIdb = window.indexedDB as IDBFactory & {
      databases?: () => Promise<Array<{ name?: string }>>
    }
    if (typeof anyIdb.databases === 'function') {
      const listed = await anyIdb.databases()
      for (const info of listed) {
        if (info.name && info.name.startsWith(DB_PREFIX)) {
          names.add(info.name)
        }
      }
    }
  } catch {
    // ignore browsers that do not implement indexedDB.databases()
  }

  await Promise.all(Array.from(names).map((name) => deleteDatabaseAsync(name)))
  writeRegistry([])
}

export async function readCachedResponse(path: string): Promise<CachedResponseEntry | null> {
  const db = await getActiveOfflineDb()
  if (!db) return null
  try {
    return (await db.get('responses', path)) ?? null
  } catch {
    return null
  }
}

export async function writeCachedResponse(entry: CachedResponseEntry): Promise<void> {
  const db = await getActiveOfflineDb()
  if (!db) return
  try {
    await db.put('responses', entry)
  } catch {
    // ignore quota or closed-db errors
  }
}

export async function readResponsesByResource(resource: string): Promise<CachedResponseEntry[]> {
  const db = await getActiveOfflineDb()
  if (!db) return []
  try {
    return await db.getAllFromIndex('responses', 'by_resource', resource)
  } catch {
    return []
  }
}

export async function upsertCollectionRecords(
  resource: string,
  records: Record<string, unknown>[],
): Promise<void> {
  if (!records.length) return
  const db = await getActiveOfflineDb()
  if (!db) return
  try {
    const tx = db.transaction('collections', 'readwrite')
    for (const record of records) {
      const rawId = record.id ?? record.student_id
      if (rawId === undefined || rawId === null || rawId === '') continue
      const id = String(rawId)
      const updatedAt =
        typeof record.updated_at === 'string'
          ? record.updated_at
          : typeof record.created_at === 'string'
            ? record.created_at
            : null
      await tx.store.put({
        key: `${resource}:${id}`,
        resource,
        id,
        record,
        updatedAt,
      })
    }
    await tx.done
  } catch {
    // ignore closed-db errors
  }
}

export async function readCollectionRecords(resource: string): Promise<Record<string, unknown>[]> {
  const db = await getActiveOfflineDb()
  if (!db) return []
  try {
    const rows = await db.getAllFromIndex('collections', 'by_resource', resource)
    return rows.map((row) => row.record)
  } catch {
    return []
  }
}

export async function deleteCollectionRecord(resource: string, id: string): Promise<void> {
  const db = await getActiveOfflineDb()
  if (!db) return
  try {
    await db.delete('collections', `${resource}:${id}`)
  } catch {
    // ignore
  }
}

export async function readSyncCursor(resource: string): Promise<SyncCursorEntry | null> {
  const db = await getActiveOfflineDb()
  if (!db) return null
  try {
    return (await db.get('sync_cursors', resource)) ?? null
  } catch {
    return null
  }
}

export async function writeSyncCursor(entry: SyncCursorEntry): Promise<void> {
  const db = await getActiveOfflineDb()
  if (!db) return
  try {
    await db.put('sync_cursors', entry)
  } catch {
    // ignore
  }
}

export async function readAllOutboxItems(): Promise<OutboxItem[]> {
  const db = await getActiveOfflineDb()
  if (!db) return []
  try {
    const items = await db.getAll('sync_outbox')
    return items.sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
  } catch {
    return []
  }
}

export async function addOutboxItem(item: Omit<OutboxItem, 'id'>): Promise<OutboxItem> {
  const db = await getActiveOfflineDb()
  if (!db) {
    return { ...item, id: Date.now() }
  }
  const id = await db.add('sync_outbox', item as OutboxItem)
  return { ...item, id }
}

export async function putOutboxItem(item: OutboxItem): Promise<void> {
  const db = await getActiveOfflineDb()
  if (!db) return
  try {
    await db.put('sync_outbox', item)
  } catch {
    // ignore
  }
}

export async function deleteOutboxItem(id: number): Promise<void> {
  const db = await getActiveOfflineDb()
  if (!db) return
  try {
    await db.delete('sync_outbox', id)
  } catch {
    // ignore
  }
}
