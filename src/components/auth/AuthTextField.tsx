import type { InputHTMLAttributes } from 'react'
import { useAuthBearActions } from './useAuthBear.ts'

export function AuthTextField({
  value,
  onChange,
  onFocus,
  onBlur,
  className = 'crm-input w-full px-3 py-2 text-xs font-medium',
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
}) {
  const bear = useAuthBearActions()

  return (
    <input
      {...props}
      value={value}
      onFocus={(event) => {
        bear.onIdentifierFocus(value.length)
        onFocus?.(event)
      }}
      onBlur={(event) => {
        bear.onIdentifierBlur()
        onBlur?.(event)
      }}
      onChange={(event) => {
        const next = event.target.value
        bear.onIdentifierChange(next.length)
        onChange(next)
      }}
      className={className}
    />
  )
}
