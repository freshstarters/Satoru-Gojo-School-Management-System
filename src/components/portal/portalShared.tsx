import { Badge } from '../Badge.tsx'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'
import { clearanceLabel, clearanceTone } from './portalBadges.ts'

export function DualMoney({
  lrd,
  lrdPerUsd,
  showUsd,
  className = 'text-lg font-semibold text-main',
}: {
  lrd: number
  lrdPerUsd: number
  showUsd: boolean
  className?: string
}) {
  return (
    <div>
      <div className={`num-tabular ${className}`}>{formatLrd(lrd)}</div>
      {showUsd && lrdPerUsd > 0 ? (
        <div className="num-tabular text-[11px] text-sub">
          {formatUsdEquivalent(lrd, lrdPerUsd)}
        </div>
      ) : null}
    </div>
  )
}

export function ClearanceBadge({ status }: { status: string | null | undefined }) {
  return <Badge tone={clearanceTone(status)}>{clearanceLabel(status)}</Badge>
}
