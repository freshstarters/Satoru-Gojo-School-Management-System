import { createContext, useContext } from 'react'

export type UnsavedGuardContextValue = {
  isDirty: boolean
  setDirty: (dirty: boolean) => void
  confirmNavigation: (action: () => void) => boolean
}

export const UnsavedGuardContext = createContext<UnsavedGuardContextValue>({
  isDirty: false,
  setDirty: () => {},
  confirmNavigation: (action) => {
    action()
    return true
  },
})

export function useUnsavedGuard() {
  return useContext(UnsavedGuardContext)
}
