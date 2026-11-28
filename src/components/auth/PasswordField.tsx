import { useState, type InputHTMLAttributes } from 'react'

export function PasswordField({
  value,
  onChange,
  className = '',
  inputClassName = 'crm-input w-full px-3 py-2 text-xs pr-12 font-medium',
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
  inputClassName?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className={`relative flex items-center ${className}`.trim()}>
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClassName}
      />
      <button
        type="button"
        className="absolute right-3 text-xs font-medium text-sub hover:text-main"
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}