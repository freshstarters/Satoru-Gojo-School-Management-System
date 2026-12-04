import { apiRequest } from './apiClient.ts'

export type BusStopRecord = {
  id: string
  order: number
  stop_name: string
  pickup_time: string | null
  dropoff_time: string | null
  rider_count?: number
}

export type TransportAcademicYearMeta = {
  id: string
  label: string
  is_current: boolean
  is_read_only: boolean
}

export type BusRouteRecord = {
  id: string
  campus_id: string
  campus_name: string
  code: string
  name: string
  vehicle_plate: string
  seat_capacity: number
  driver_name: string
  driver_phone: string
  conductor_name: string
  conductor_phone: string
  is_active: boolean
  stops_count: number
  assigned_count?: number
  is_full?: boolean
  is_over_capacity?: boolean
  stops?: BusStopRecord[]
  updated_at: string
}

export type BusAssignmentRecord = {
  id: string
  student_id: string
  student_code: string
  student_name: string
  classroom_name: string | null
  campus_id: string
  campus_name: string
  route_id: string
  route_code: string
  route_name: string
  route_is_active: boolean
  vehicle_plate: string
  seat_capacity: number
  driver_name: string
  driver_phone: string
  conductor_name: string
  conductor_phone: string
  stop_id: string
  stop_order: number
  stop_name: string
  pickup_time: string | null
  dropoff_time: string | null
  academic_year_id: string
  academic_year_label: string
  over_capacity_approved: boolean
  over_capacity_approved_by_name: string | null
  updated_at: string
}

export type StudentBusSummary = {
  id: string
  route_id: string
  route_code: string
  route_name: string
  route_is_active: boolean
  vehicle_plate: string
  campus_id: string
  campus_name: string
  driver_name: string
  driver_phone: string
  conductor_name: string
  conductor_phone: string
  stop_id: string
  stop_order: number
  stop_name: string
  pickup_time: string | null
  dropoff_time: string | null
  academic_year_id: string
  academic_year_label: string
  over_capacity_approved: boolean
  over_capacity_approved_by_name: string | null
}

export type BusRouteDetailRecord = BusRouteRecord & {
  stops: BusStopRecord[]
  assignments: BusAssignmentRecord[]
  academic_year: TransportAcademicYearMeta
}

export type TransportSummary = {
  total_routes: number
  active_routes: number
  total_seats: number
  assigned_students: number
  at_or_over_capacity_routes: number
}

export type BusRoutesResponse = {
  count: number
  next: string | null
  previous: string | null
  results: BusRouteRecord[]
  summary: TransportSummary | null
  academic_year: TransportAcademicYearMeta
}

export type BusAssignmentsResponse = {
  count: number
  next: string | null
  previous: string | null
  results: BusAssignmentRecord[]
  academic_year: TransportAcademicYearMeta
}

export type BusStopInput = {
  id?: string
  order: number
  stop_name: string
  pickup_time?: string | null
  dropoff_time?: string | null
}

export type BusRoutePayload = {
  campus_id?: string
  code: string
  name: string
  vehicle_plate: string
  seat_capacity: number
  driver_name: string
  driver_phone: string
  conductor_name?: string
  conductor_phone?: string
  is_active?: boolean
  stops: BusStopInput[]
}

export type AssignStudentBusPayload = {
  student_id: string
  route_id: string
  stop_id: string
  academic_year_id?: string
  confirm_over_capacity?: boolean
}

export type UpdateStudentBusPayload = {
  route_id?: string
  stop_id?: string
  confirm_over_capacity?: boolean
}

function buildQuery(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const str = query.toString()
  return str ? `?${str}` : ''
}

export function fetchBusRoutes(
  params: {
    campus?: string
    status?: string
    search?: string
    academic_year?: string
    page?: number
    page_size?: number
  } = {},
) {
  return apiRequest<BusRoutesResponse>(`/transport/routes/${buildQuery(params)}`)
}

export function fetchBusRouteDetail(routeId: string, academicYear?: string) {
  return apiRequest<BusRouteDetailRecord>(
    `/transport/routes/${routeId}/${buildQuery({ academic_year: academicYear })}`,
  )
}

export function createBusRoute(payload: BusRoutePayload) {
  return apiRequest<BusRouteDetailRecord>('/transport/routes/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateBusRoute(routeId: string, payload: Partial<BusRoutePayload>) {
  return apiRequest<BusRouteDetailRecord>(`/transport/routes/${routeId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteBusRoute(routeId: string) {
  return apiRequest<void>(`/transport/routes/${routeId}/`, {
    method: 'DELETE',
  })
}

export function fetchBusAssignments(
  params: {
    route?: string
    student?: string
    campus?: string
    academic_year?: string
    search?: string
    page?: number
    page_size?: number
  } = {},
) {
  return apiRequest<BusAssignmentsResponse>(`/transport/assignments/${buildQuery(params)}`)
}

export function assignStudentToBus(payload: AssignStudentBusPayload) {
  return apiRequest<BusAssignmentRecord>('/transport/assignments/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateBusAssignment(assignmentId: string, payload: UpdateStudentBusPayload) {
  return apiRequest<BusAssignmentRecord>(`/transport/assignments/${assignmentId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function removeBusAssignment(assignmentId: string) {
  return apiRequest<void>(`/transport/assignments/${assignmentId}/`, {
    method: 'DELETE',
  })
}
