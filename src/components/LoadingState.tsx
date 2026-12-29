import type { ReactNode } from 'react'

type SpinnerSize = 'sm' | 'md' | 'lg'

type SpinnerProps = {
  size?: SpinnerSize
  className?: string
  label?: string
}

const SPINNER_CLASS: Record<SpinnerSize, string> = {
  sm: 'crm-spinner-sm',
  md: 'crm-spinner-md',
  lg: 'crm-spinner-lg',
}

export function Spinner({ size = 'md', className = '', label = 'Loading' }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={`crm-spinner ${SPINNER_CLASS[size]} ${className}`.trim()}
    />
  )
}

type LoadingStateProps = {
  variant?: 'inline' | 'card' | 'table' | 'skeleton'
  label?: string
  rows?: number
  className?: string
  children?: ReactNode
}

export function LoadingState({
  variant = 'inline',
  label,
  rows = 4,
  className = '',
  children,
}: LoadingStateProps) {
  const accessibleLabel = label || (typeof children === 'string' ? children : 'Loading')

  if (variant === 'skeleton') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={accessibleLabel}
        className={`space-y-2.5 ${className}`.trim()}
      >
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="crm-skeleton h-4 rounded-md"
            style={{ width: index === rows - 1 ? '68%' : index % 2 === 0 ? '100%' : '88%' }}
          />
        ))}
      </div>
    )
  }

  if (variant === 'table') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={accessibleLabel}
        className={`space-y-2 py-2 ${className}`.trim()}
      >
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="grid grid-cols-12 gap-3 py-1.5">
            <div className="crm-skeleton col-span-4 h-3.5 rounded-md" />
            <div className="crm-skeleton col-span-3 h-3.5 rounded-md" />
            <div className="crm-skeleton col-span-3 h-3.5 rounded-md" />
            <div className="crm-skeleton col-span-2 h-3.5 rounded-md" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'card') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`crm-card flex min-h-28 flex-col items-center justify-center gap-2.5 p-6 text-center ${className}`.trim()}
      >
        <Spinner size="md" label={accessibleLabel} />
        {children || label ? (
          <p className="text-xs text-sub">{children ?? label}</p>
        ) : null}
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2 py-1 text-xs text-sub ${className}`.trim()}
    >
      <Spinner size="sm" label={accessibleLabel} />
      {children || label ? <span>{children ?? label}</span> : null}
    </div>
  )
}
