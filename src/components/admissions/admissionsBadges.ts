import type { BadgeTone } from '../Badge.tsx'
import type { AdmissionStage } from '../../service/admissions.ts'

export function stageTone(stage: AdmissionStage): BadgeTone {
  switch (stage) {
    case 'inquiry':
      return 'neutral'
    case 'application':
      return 'info'
    case 'placement_test':
      return 'indigo'
    case 'accepted':
      return 'teal'
    case 'enrolled':
      return 'success'
    case 'waitlisted':
      return 'warn'
    case 'declined':
      return 'danger'
  }
}
