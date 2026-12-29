import { forwardRef, useEffect, useState, type ButtonHTMLAttributes } from 'react'
import { Spinner } from './LoadingState'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'plain' | 'danger'
  loading?: boolean
  loadingDelayMs?: number
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    loading = false,
    loadingDelayMs = 1000,
    disabled,
    className = '',
    type = 'button',
    children,
    ...props
  },
  ref,
) {
  const [showSpinner, setShowSpinner] = useState(false)

  useEffect(() => {
    if (!loading) {
      setShowSpinner(false)
      return
    }
    if (loadingDelayMs <= 0) {
      setShowSpinner(true)
      return
    }
    const timer = window.setTimeout(() => {
      setShowSpinner(true)
    }, loadingDelayMs)
    return () => window.clearTimeout(timer)
  }, [loading, loadingDelayMs])

  const variantClass =
    variant === 'primary'
      ? 'btn-primary'
      : variant === 'secondary'
        ? 'btn-secondary'
        : variant === 'danger'
          ? 'btn-danger'
          : 'icon-plain'

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${variantClass} inline-flex items-center justify-center gap-1.5 ${className}`.trim()}
      {...props}
    >
      {showSpinner ? <Spinner size="sm" label="Submitting" /> : null}
      {children}
    </button>
  )
})
