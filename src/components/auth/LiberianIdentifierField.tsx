import type { InputHTMLAttributes } from 'react'
import { isLiberianPhoneLike } from '../../utils/auth.ts'
import { useAuthBearActions } from './useAuthBear.ts'

export function LiberianIdentifierField({
  value,
  onChange,
  onFocus,
  onBlur,
  id,
  placeholder = '77 555 0001 or email@school.lr',
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
}) {
  const bear = useAuthBearActions()
  const showPrefix = isLiberianPhoneLike(value)
  return (
    <div className="relative flex items-center">
      {showPrefix ? (
        <div className="pointer-events-none absolute left-3 flex items-center space-x-1.5 text-sub">
          <span className="text-xs font-bold text-main">+231</span>
          <span className="font-light text-sub">|</span>
        </div>
      ) : null}
      <input
        {...props}
        id={id}
        type="text"
        autoComplete="username"
        value={value}
        placeholder={placeholder}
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
        className={`crm-input w-full py-2 text-xs font-medium ${showPrefix ? 'pl-16 pr-4' : 'px-3'}`}
      />
    </div>
  )
}