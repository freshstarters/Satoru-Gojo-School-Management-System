import { useAuth } from '../../auth/useAuth.ts'
import { canSeeAi } from '../../navigation.ts'
import type { AiActionType } from '../../service/ai.ts'
import { Button } from '../Button.tsx'
import { openAiModalForPane } from './aiModalBus.ts'

export function GojoAiIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      style={{ color: 'var(--brand-text)' }}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12 3l1.912 5.813a2 2 0 0 0 1.275 1.275L21 12l-5.813 1.912a2 2 0 0 0-1.275 1.275L12 21l-1.912-5.813a2 2 0 0 0-1.275-1.275L3 12l5.813-1.912a2 2 0 0 0 1.275-1.275L12 3z" />
    </svg>
  )
}

export function GojoAiButton({
  pane,
  subtab,
  prompt = '',
  actionType = 'custom_query',
  tooltip = 'Ask Gojo',
  variant = 'plain',
  className,
  onOpen,
}: {
  pane?: string
  subtab?: string
  prompt?: string
  actionType?: AiActionType
  tooltip?: string
  variant?: 'plain' | 'secondary'
  className?: string
  onOpen?: () => void
}) {
  const { user } = useAuth()
  if (!canSeeAi(user?.role ?? '')) return null

  const resolvedClass =
    className ??
    (variant === 'plain'
      ? 'icon-plain'
      : 'inline-flex h-8 w-8 items-center justify-center p-0')

  return (
    <Button
      variant={variant}
      className={resolvedClass}
      data-tooltip={tooltip}
      aria-label={tooltip}
      onClick={() => {
        if (onOpen) {
          onOpen()
          return
        }
        openAiModalForPane(pane ?? 'dashboard', prompt, actionType, subtab)
      }}
    >
      <GojoAiIcon />
    </Button>
  )
}
