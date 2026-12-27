import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react'
import { useAuthBearActions } from './useAuthBear.ts'

export function PasswordField({
  value,
  onChange,
  onFocus,
  onBlur,
  className = '',
  inputClassName = 'crm-input w-full px-3 py-2 text-xs pr-12 font-medium',
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
  inputClassName?: string
}) {
  const [visible, setVisible] = useState(false)
  const fieldId = useId()
  const focusedRef = useRef(false)
  const bear = useAuthBearActions()

  useEffect(() => {
    if (focusedRef.current) {
      bear.onPasswordChange(fieldId, value.length)
    }
  }, [bear, fieldId, value.length])

  useEffect(() => {
    return () => {
      if (focusedRef.current) {
        bear.onPasswordBlur(fieldId)
      }
    }
  }, [bear, fieldId])

  return (
    <div className={`relative flex items-center ${className}`.trim()}>
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        value={value}
        onFocus={(event) => {
          focusedRef.current = true
          bear.onPasswordFocus(fieldId, value.length, visible)
          onFocus?.(event)
        }}
        onBlur={(event) => {
          focusedRef.current = false
          bear.onPasswordBlur(fieldId)
          onBlur?.(event)
        }}
        onChange={(event) => {
          const next = event.target.value
          bear.onPasswordChange(fieldId, next.length)
          onChange(next)
        }}
        className={inputClassName}
      />
      <button
        type="button"
        className="absolute right-3 text-xs font-medium text-sub hover:text-main"
        onMouseDown={(event) => {
          // Keep password focus engaged so clicking Show/Hide transitions smoothly without paw bounce
          event.preventDefault()
        }}
        onClick={() => {
          setVisible((current) => {
            const next = !current
            bear.onPasswordVisibilityChange(fieldId, next)
            return next
          })
        }}
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}