import { apiRequest } from './apiClient.ts'
import type { AnnouncementRecord } from './communications.ts'
import type {
  PortalChildAttendance,
  PortalChildFees,
  PortalChildGrades,
  PortalChildLibrary,
  PortalChildOverview,
  PortalChildTimetable,
  PortalChildTransport,
  PortalReportCardGate,
  PortalWaecReadiness,
} from './parentPortal.ts'

export type StudentPortalSummary = {
  id: string
  student_code: string
  full_name: string
  status: string
  campus_id: string
  campus_name: string
  classroom_id: string | null
  classroom_name: string | null
  grade_name: string | null
  division_name: string | null
  department_name: string | null
  session: string | null
  homeroom_teacher_name: string | null
  attendance_pct: number | null
  yearly_attendance_pct: number | null
  is_waec_candidate: boolean
  balance_lrd: number
  clearance_status: 'cleared' | 'conditional' | 'hold' | null
  report_card_blocked: boolean
}

export type StudentPortalSchool = {
  school_name: string
  lrd_per_usd: number
  hold_blocks_portal_report_card: boolean
  academic_year: string | null
  active_marking_period: string | null
}

export type StudentPortalGrades = {
  academic_year: string | null
  pass_threshold: number
  honor_roll_threshold: number
  periods: PortalChildGrades['periods']
  published_period_count: number
  has_unpublished_periods: boolean
  all_periods_locked: boolean
  published_scopes: {
    annual: boolean
    semester_1: boolean
    semester_2: boolean
    period: boolean
  }
  term_summary: PortalChildOverview['term_summary']
  subjects: PortalChildGrades['subjects']
  report_card: PortalReportCardGate
}

export type StudentPortalMe = {
  school: StudentPortalSchool
  student: StudentPortalSummary
  overview: {
    term_summary: PortalChildOverview['term_summary']
    attendance: PortalChildOverview['attendance']
    report_card: PortalReportCardGate
    bus_assignment: PortalChildOverview['bus_assignment']
    library: PortalChildOverview['library']
    recent_conduct: PortalChildOverview['recent_conduct']
    announcements_count: number
    lrd_per_usd: number
  }
  timetable: {
    classroom_name: string | null
    session: string | null
    slots: PortalChildTimetable['slots']
  }
  attendance: {
    summary: PortalChildOverview['attendance']
    records: PortalChildAttendance['records']
  }
  grades: StudentPortalGrades
  waec: PortalWaecReadiness | null
  library: {
    loans: PortalChildLibrary['loans']
    materials: (PortalChildLibrary['materials'][number] & {
      file_url?: string
      download_url?: string
    })[]
  }
  fees: {
    lrd_per_usd: number
    summary: PortalChildFees['summary']
    clearance: PortalReportCardGate
    invoices: PortalChildFees['invoices']
    receipts: PortalChildFees['receipts']
  }
  transport: PortalChildTransport['assignment']
  announcements: AnnouncementRecord[]
}

export async function fetchStudentPortalMe(): Promise<StudentPortalMe> {
  return apiRequest<StudentPortalMe>('/portal/student/me/')
}
