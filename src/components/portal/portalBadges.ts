import type { BadgeTone } from '../Badge.tsx'

export function clearanceTone(status: string | null | undefined): BadgeTone {
  switch (status) {
    case 'cleared':
      return 'success'
    case 'conditional':
      return 'warn'
    case 'hold':
      return 'danger'
    default:
      return 'neutral'
  }
}

export function clearanceLabel(status: string | null | undefined): string {
  switch (status) {
    case 'cleared':
      return 'Cleared'
    case 'conditional':
      return 'Conditional'
    case 'hold':
      return 'Hold'
    default:
      return 'Pending'
  }
}

export function standingTone(standing: string | null | undefined): BadgeTone {
  switch (standing) {
    case 'honor_roll':
      return 'success'
    case 'pass':
      return 'info'
    case 'fail':
      return 'danger'
    default:
      return 'neutral'
  }
}

export function waecTone(status: string | null | undefined): BadgeTone {
  switch (status) {
    case 'ready':
      return 'success'
    case 'fee_pending':
      return 'warn'
    case 'at_risk':
      return 'danger'
    default:
      return 'neutral'
  }
}
