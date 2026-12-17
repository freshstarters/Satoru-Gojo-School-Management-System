import { useState } from 'react'
import { initials } from '../navigation.ts'

type AvatarSize = 'sm' | 'md' | 'lg'

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-14 w-14 text-sm',
}

export function Avatar({
  src,
  name,
  size = 'sm',
  tooltip,
  className = '',
}: {
  src?: string | null
  name: string
  size?: AvatarSize
  tooltip?: string
  className?: string
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = Boolean(src && src !== failedSrc)
  const sizeClass = SIZE_CLASSES[size]

  if (showImage) {
    return (
      <img
        src={src ?? ''}
        alt={name}
        data-tooltip={tooltip}
        onError={() => setFailedSrc(src ?? null)}
        className={`${sizeClass} shrink-0 rounded-full border crm-border object-cover ${className}`}
      />
    )
  }

  return (
    <div
      data-tooltip={tooltip}
      aria-label={name}
      className={`${sizeClass} crm-subtle flex shrink-0 items-center justify-center rounded-full border crm-border font-bold text-main ${className}`}
    >
      {initials(name) || '—'}
    </div>
  )
}
