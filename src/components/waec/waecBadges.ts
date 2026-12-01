import type { BadgeTone } from '../Badge.tsx'
import type { WaecFeeStatus, WaecReadiness } from '../../service/waec.ts'

export function readinessBadge(status: WaecReadiness): { tone: BadgeTone; label: string } {
  if (status === 'ready') return { tone: 'success', label: 'Ready' }
  if (status === 'fee_pending') return { tone: 'warn', label: 'Fee Pending' }
  return { tone: 'danger', label: 'At Risk' }
}

export function feeBadge(status: WaecFeeStatus): { tone: BadgeTone; label: string } {
  if (status === 'paid') return { tone: 'success', label: 'Paid' }
  if (status === 'partial') return { tone: 'warn', label: 'Partial' }
  return { tone: 'danger', label: 'Unpaid' }
}
