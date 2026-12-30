import type { BadgeTone } from '../Badge.tsx'
import type { ClinicDisposition } from '../../service/clinic.ts'

export const DISPOSITION_OPTIONS: { value: ClinicDisposition; label: string }[] = [
  { value: 'RETURNED_TO_CLASS', label: 'Returned to Class' },
  { value: 'RESTED_IN_INFIRMARY', label: 'Rested in Infirmary' },
  { value: 'SENT_HOME', label: 'Sent Home' },
  { value: 'HOSPITAL_REFERRAL', label: 'Hospital Referral' },
]

export function dispositionTone(disposition: ClinicDisposition | string): BadgeTone {
  switch (disposition) {
    case 'RETURNED_TO_CLASS':
      return 'success'
    case 'RESTED_IN_INFIRMARY':
      return 'info'
    case 'SENT_HOME':
      return 'warn'
    case 'HOSPITAL_REFERRAL':
      return 'danger'
    default:
      return 'neutral'
  }
}

export function dispositionLabel(disposition: ClinicDisposition | string): string {
  const match = DISPOSITION_OPTIONS.find((opt) => opt.value === disposition)
  return match ? match.label : disposition
}
