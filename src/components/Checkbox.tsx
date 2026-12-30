import type { ReactNode } from 'react'

type CheckboxProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  label?: ReactNode
  className?: string
  ariaLabel?: string
}

export function Checkbox({
  checked,
  onChange,
  disabled = false,
  label,
  className = '',
  ariaLabel,
}: CheckboxProps) {
  return (
    <label
      className={`crm-checkbox ${disabled ? 'is-disabled' : ''} ${className}`.trim()}
    >
      <input
        type="checkbox"
        className="crm-checkbox-input"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="crm-checkbox-box" aria-hidden="true">
        <svg
          className="crm-checkbox-icon"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 6.2 5 8.7 9.6 3.5" />
        </svg>
      </span>
      {label ? <span className="crm-checkbox-label">{label}</span> : null}
    </label>
  )
}
