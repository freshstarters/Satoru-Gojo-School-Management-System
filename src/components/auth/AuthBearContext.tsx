import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AuthBearContext,
  type AuthBearActions,
  type AuthBearContextValue,
  type BearPose,
} from './useAuthBear.ts'

export function AuthBearProvider({
  busy = false,
  hasError = false,
  children,
}: {
  busy?: boolean
  hasError?: boolean
  children: ReactNode
}) {
  const [activePasswordId, setActivePasswordId] = useState<string | null>(null)
  const [passwordLength, setPasswordLength] = useState(0)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [identifierFocused, setIdentifierFocused] = useState(false)
  const [identifierLength, setIdentifierLength] = useState(0)
  const [errorDismissed, setErrorDismissed] = useState(false)
  const [errorShakeKey, setErrorShakeKey] = useState(0)
  const [prevHasError, setPrevHasError] = useState(false)
  const blurTimerRef = useRef<number | null>(null)

  if (hasError !== prevHasError) {
    setPrevHasError(hasError)
    setErrorDismissed(false)
    if (hasError) {
      setErrorShakeKey((n) => n + 1)
    }
  }

  const clearPendingBlur = useCallback(() => {
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current)
      blurTimerRef.current = null
    }
  }, [])

  const onPasswordFocus = useCallback(
    (fieldId: string, length: number, visible: boolean) => {
      clearPendingBlur()
      setErrorDismissed(true)
      setIdentifierFocused(false)
      setActivePasswordId(fieldId)
      setPasswordLength(length)
      setPasswordVisible(visible)
    },
    [clearPendingBlur],
  )

  const onPasswordChange = useCallback((fieldId: string, length: number) => {
    setErrorDismissed(true)
    setActivePasswordId((current) => (current === fieldId ? current : fieldId))
    setPasswordLength(length)
  }, [])

  const onPasswordVisibilityChange = useCallback((fieldId: string, visible: boolean) => {
    setActivePasswordId((current) => (current === fieldId ? current : current))
    setPasswordVisible(visible)
  }, [])

  const onPasswordBlur = useCallback(
    (fieldId: string) => {
      clearPendingBlur()
      blurTimerRef.current = window.setTimeout(() => {
        setActivePasswordId((current) => (current === fieldId ? null : current))
        blurTimerRef.current = null
      }, 40)
    },
    [clearPendingBlur],
  )

  const onIdentifierFocus = useCallback(
    (length: number) => {
      clearPendingBlur()
      setErrorDismissed(true)
      setActivePasswordId(null)
      setIdentifierFocused(true)
      setIdentifierLength(length)
    },
    [clearPendingBlur],
  )

  const onIdentifierChange = useCallback((length: number) => {
    setErrorDismissed(true)
    setIdentifierLength(length)
  }, [])

  const onIdentifierBlur = useCallback(() => {
    setIdentifierFocused(false)
  }, [])

  const pose: BearPose = useMemo(() => {
    if (activePasswordId !== null) {
      if (passwordVisible) return 'password-revealed'
      if (passwordLength > 0) return 'password-peeping'
      return 'password-covering'
    }
    if (busy) return 'submitting'
    if (hasError && !errorDismissed) return 'error'
    if (identifierFocused) return 'reading'
    return 'tracking'
  }, [activePasswordId, passwordVisible, passwordLength, busy, hasError, errorDismissed, identifierFocused])

  const readingProgress = Math.min(1, identifierLength / 26)

  const actions = useMemo<AuthBearActions>(
    () => ({
      onPasswordFocus,
      onPasswordChange,
      onPasswordVisibilityChange,
      onPasswordBlur,
      onIdentifierFocus,
      onIdentifierChange,
      onIdentifierBlur,
    }),
    [
      onPasswordFocus,
      onPasswordChange,
      onPasswordVisibilityChange,
      onPasswordBlur,
      onIdentifierFocus,
      onIdentifierChange,
      onIdentifierBlur,
    ],
  )

  const value = useMemo<AuthBearContextValue>(
    () => ({
      state: { pose, readingProgress, errorShakeKey },
      actions,
    }),
    [pose, readingProgress, errorShakeKey, actions],
  )

  return <AuthBearContext.Provider value={value}>{children}</AuthBearContext.Provider>
}
