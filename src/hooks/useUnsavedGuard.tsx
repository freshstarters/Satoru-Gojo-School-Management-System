import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'

type UnsavedGuardContextValue = {
  isDirty: boolean
  setDirty: (dirty: boolean) => void
  confirmNavigation: (action: () => void) => boolean
}

const UnsavedGuardContext = createContext<UnsavedGuardContextValue>({
  isDirty: false,
  setDirty: () => {},
  confirmNavigation: (action) => {
    action()
    return true
  },
})

export function UnsavedGuardProvider({ children }: { children: ReactNode }) {
  const [isDirty, setDirty] = useState(false)
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null)

  const confirmNavigation = useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action()
        return true
      }
      setPendingAction(() => action)
      return false
    },
    [isDirty],
  )

  return (
    <UnsavedGuardContext.Provider value={{ isDirty, setDirty, confirmNavigation }}>
      {children}
      <ConfirmDialog
        open={pendingAction !== null}
        title="Unsaved gradebook edits"
        message="You have unsaved score or remark edits. Discard them and continue?"
        confirmLabel="Discard edits"
        destructive
        onClose={() => setPendingAction(null)}
        onConfirm={() => {
          const action = pendingAction
          setPendingAction(null)
          setDirty(false)
          action?.()
        }}
      />
    </UnsavedGuardContext.Provider>
  )
}

export function useUnsavedGuard() {
  return useContext(UnsavedGuardContext)
}
