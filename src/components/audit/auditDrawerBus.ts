export type AuditDrawerTab = 'log' | 'promotions'

export type AuditDrawerOpenOptions = {
  tab?: AuditDrawerTab
}

type OpenListener = (options: AuditDrawerOpenOptions) => void
type ChangeListener = () => void

const openListeners = new Set<OpenListener>()
const changeListeners = new Set<ChangeListener>()

export function openAuditDrawer(options: AuditDrawerOpenOptions = {}) {
  for (const listener of openListeners) {
    listener(options)
  }
}

export function subscribeAuditDrawerOpen(listener: OpenListener) {
  openListeners.add(listener)
  return () => {
    openListeners.delete(listener)
  }
}

export function notifyAuditChanged() {
  for (const listener of changeListeners) {
    listener()
  }
}

export function subscribeAuditChanged(listener: ChangeListener) {
  changeListeners.add(listener)
  return () => {
    changeListeners.delete(listener)
  }
}
