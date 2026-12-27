type OpenListener = () => void

const openListeners = new Set<OpenListener>()

export function openSyncDrawer() {
  for (const listener of openListeners) listener()
}

export function subscribeSyncDrawerOpen(listener: OpenListener) {
  openListeners.add(listener)
  return () => {
    openListeners.delete(listener)
  }
}
