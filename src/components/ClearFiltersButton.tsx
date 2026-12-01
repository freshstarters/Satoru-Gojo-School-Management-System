import { Button } from './Button.tsx'

export function ClearFiltersButton({
  visible,
  onClick,
  label = 'Clear filters',
}: {
  visible: boolean
  onClick: () => void
  label?: string
}) {
  if (!visible) return null
  return (
    <Button variant="secondary" className="px-2.5 py-1.5 text-xs" onClick={onClick}>
      {label}
    </Button>
  )
}
