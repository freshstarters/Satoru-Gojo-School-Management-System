import { apiRequest } from './apiClient.ts'

export type DashboardComboPoint = {
  label: string
  attendance_pct: number
  collection_pct: number
}

export type DashboardCashflow = {
  total_lrd: number
  methods: { method: string; label: string; amount_lrd: number; pct: number }[]
  start_date: string
  end_date: string
}

export type DashboardPayload = {
  meta: {
    school_name: string | null
    academic_year: string | null
    greeting_name: string
    lrd_per_usd: number | null
    can_see_finance: boolean
  }
  kpis: {
    enrollment: {
      total: number
      campuses: { campus_id: string; name: string; count: number }[]
      divisions: { name: string; count: number }[]
    }
    attendance_today: {
      rate_pct: number
      present: number
      total: number
      date: string
    }
    tuition: {
      collected_lrd: number
      outstanding_lrd: number
      exam_hold_count: number
    } | null
    open_admissions: number
    waec_ready: number
  }
  combo: {
    sem1: DashboardComboPoint[]
    all: DashboardComboPoint[]
    waec: DashboardComboPoint[]
  }
  cashflow: {
    week: DashboardCashflow
    month: DashboardCashflow
    term: DashboardCashflow
    lrd_per_usd: number | null
  } | null
  alerts: {
    uncovered_slots: { id: string; when?: string; classroom_name?: string; subject_name?: string }[]
    uncovered_count: number
    waec_unpaid: { student_id: string; student_name: string; exam_level: string; fee_status: string }[]
    waec_missing_docs: { student_id: string; student_name: string; label: string }[]
    clearance_holds: { student_id: string; student_name: string; status: string }[]
  }
  catchment: { name: string; count: number; pct: number }[]
  watchlist: {
    id: string
    full_name: string
    student_code: string
    grade: string | null
    homeroom: string | null
    yearly_avg_pct: number | null
    lrd_balance_lrd: number | null
    exam_clearance: string | null
  }[]
  audit_headline: {
    id: string
    headline: string
    actor_name: string
    role: string
    module: string
    created_at: string
  } | null
}

export function fetchDashboard() {
  return apiRequest<DashboardPayload>('/dashboard/')
}
