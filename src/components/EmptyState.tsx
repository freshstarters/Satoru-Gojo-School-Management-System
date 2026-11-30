import type { ReactNode } from 'react'
import { Button } from './Button.tsx'

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="text-xs text-sub">{children}</p>
}

export function ErrorState({
  children,
  onRetry,
}: {
  children: ReactNode
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs"
    >
      <div className="flex items-center gap-2.5">
        <span className="badge badge-danger px-2 py-0.5 text-[10px] font-semibold uppercase">Error</span>
        <p className="font-medium text-rose-700 dark:text-rose-300">{children}</p>
      </div>
      {onRetry ? (
        <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}

export function FieldErrors({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null
  return <p className="text-xs text-sub">{messages.join(' ')}</p>
}
