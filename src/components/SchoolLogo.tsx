import schoolLogo from '../assets/school-logo.svg'

export type SchoolLogoProps = {
  alt?: string
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

const SIZE_CLASSES: Record<NonNullable<SchoolLogoProps['size']>, string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-14 w-14',
}

export function SchoolLogo({
  alt = 'School logo',
  className = '',
  size = 'sm',
}: SchoolLogoProps) {
  return (
    <img
      src={schoolLogo}
      alt={alt}
      className={`${SIZE_CLASSES[size]} shrink-0 object-contain ${className}`.trim()}
    />
  )
}
