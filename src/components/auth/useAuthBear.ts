import { createContext, useContext } from 'react'

export type BearPose =
  | 'tracking'
  | 'reading'
  | 'password-covering'
  | 'password-peeping'
  | 'password-revealed'
  | 'submitting'
  | 'error'

export interface AuthBearState {
  pose: BearPose
  readingProgress: number
  errorShakeKey: number
}

export interface AuthBearActions {
  onPasswordFocus: (fieldId: string, length: number, visible: boolean) => void
  onPasswordChange: (fieldId: string, length: number) => void
  onPasswordVisibilityChange: (fieldId: string, visible: boolean) => void
  onPasswordBlur: (fieldId: string) => void
  onIdentifierFocus: (length: number) => void
  onIdentifierChange: (length: number) => void
  onIdentifierBlur: () => void
}

export interface AuthBearContextValue {
  state: AuthBearState
  actions: AuthBearActions
}

const NOOP_ACTIONS: AuthBearActions = {
  onPasswordFocus: () => {},
  onPasswordChange: () => {},
  onPasswordVisibilityChange: () => {},
  onPasswordBlur: () => {},
  onIdentifierFocus: () => {},
  onIdentifierChange: () => {},
  onIdentifierBlur: () => {},
}

const DEFAULT_VALUE: AuthBearContextValue = {
  state: {
    pose: 'tracking',
    readingProgress: 0.5,
    errorShakeKey: 0,
  },
  actions: NOOP_ACTIONS,
}

export const AuthBearContext = createContext<AuthBearContextValue>(DEFAULT_VALUE)

export function useAuthBearState(): AuthBearState {
  return useContext(AuthBearContext).state
}

export function useAuthBearActions(): AuthBearActions {
  return useContext(AuthBearContext).actions
}
