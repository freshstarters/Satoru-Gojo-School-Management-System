import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth.ts'
import { Badge } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { ClearFiltersButton } from '../components/ClearFiltersButton.tsx'
import { EmptyState, ErrorState } from '../components/EmptyState.tsx'
import { Select } from '../components/Select.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { AssignStudentModal } from '../components/transport/AssignStudentModal.tsx'
import { RouteDetailDrawer } from '../components/transport/RouteDetailDrawer.tsx'
import { RouteModal } from '../components/transport/RouteModal.tsx'
import { isApiError } from '../service/apiClient.ts'
import {
  fetchAcademicYears,
  fetchCampuses,
  type AcademicYear,
  type CampusRecord,
} from '../service/settings.ts'
import { LoadingState } from '../components/LoadingState.tsx'
import {
  fetchBusAssignments,
  fetchBusRouteDetail,
  fetchBusRoutes,
  type BusAssignmentRecord,
  type BusRouteDetailRecord,
  type BusRouteRecord,
  type TransportAcademicYearMeta,
  type TransportSummary,
} from '../service/transport.ts'

type ViewMode = 'cards' | 'table'

function capacityBadgeTone(route: BusRouteRecord) {
  const assigned = route.assigned_count ?? 0
  if (assigned > route.seat_capacity) return 'danger'
  if (assigned === route.seat_capacity) return 'warn'
  return 'success'
}

export function TransportScreen() {
  const { user } = useAuth()
  const role = user?.role ?? ''
  const isPortalUser = role === 'parent' || role === 'student'
  const canManage = role === 'principal' || role === 'support_staff'
  const isPrincipal = role === 'principal'

  const [routes, setRoutes] = useState<BusRouteRecord[]>([])
  const [summary, setSummary] = useState<TransportSummary | null>(null)
  const [yearMeta, setYearMeta] = useState<TransportAcademicYearMeta | null>(null)
  const [portalAssignments, setPortalAssignments] = useState<BusAssignmentRecord[]>([])
  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([])

  const [academicYearId, setAcademicYearId] = useState('')
  const [campusFilter, setCampusFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('cards')

  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerLoading, setDrawerLoading] = useState(false)
  const [activeDetail, setActiveDetail] = useState<BusRouteDetailRecord | null>(null)

  const [routeModalOpen, setRouteModalOpen] = useState(false)
  const [editingRoute, setEditingRoute] = useState<BusRouteDetailRecord | BusRouteRecord | null>(
    null,
  )

  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [assignInitialRoute, setAssignInitialRoute] = useState<BusRouteRecord | null>(null)
  const [editingAssignment, setEditingAssignment] = useState<BusAssignmentRecord | null>(null)

  const loadData = useCallback(async () => {
    setError('')
    try {
      const [routesRes, assignmentsRes] = await Promise.all([
        fetchBusRoutes({
          campus: campusFilter || undefined,
          status: statusFilter || undefined,
          search: search.trim() || undefined,
          academic_year: academicYearId || undefined,
          page_size: 100,
        }),
        isPortalUser
          ? fetchBusAssignments({
              academic_year: academicYearId || undefined,
              page_size: 50,
            })
          : Promise.resolve(null),
      ])
      setRoutes(routesRes.results)
      setSummary(routesRes.summary)
      setYearMeta(routesRes.academic_year)
      if (!academicYearId && routesRes.academic_year?.id) {
        setAcademicYearId(routesRes.academic_year.id)
      }
      if (assignmentsRes) {
        setPortalAssignments(assignmentsRes.results)
      }
      setReady(true)
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not load school bus routes.')
      setReady(true)
    }
  }, [campusFilter, statusFilter, search, academicYearId, isPortalUser])

  useEffect(() => {
    if (isPortalUser) return
    Promise.all([fetchCampuses(), fetchAcademicYears()])
      .then(([campusList, yearList]) => {
        setCampuses(campusList)
        setAcademicYears(yearList)
      })
      .catch(() => {})
  }, [isPortalUser])

  useEffect(() => {
    let cancelled = false
    void Promise.all([
      fetchBusRoutes({
        campus: campusFilter || undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        academic_year: academicYearId || undefined,
        page_size: 100,
      }),
      isPortalUser
        ? fetchBusAssignments({
            academic_year: academicYearId || undefined,
            page_size: 50,
          })
        : Promise.resolve(null),
    ])
      .then(([routesRes, assignmentsRes]) => {
        if (cancelled) return
        setError('')
        setRoutes(routesRes.results)
        setSummary(routesRes.summary)
        setYearMeta(routesRes.academic_year)
        if (!academicYearId && routesRes.academic_year?.id) {
          setAcademicYearId(routesRes.academic_year.id)
        }
        if (assignmentsRes) {
          setPortalAssignments(assignmentsRes.results)
        }
        setReady(true)
      })
      .catch((err) => {
        if (cancelled) return
        setError(isApiError(err) ? err.detail : 'Could not load school bus routes.')
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [campusFilter, statusFilter, search, academicYearId, isPortalUser])

  const openRouteDrawer = useCallback(
    async (routeId: string) => {
      setDrawerOpen(true)
      setDrawerLoading(true)
      try {
        const detail = await fetchBusRouteDetail(routeId, academicYearId || undefined)
        setActiveDetail(detail)
      } catch (err) {
        setError(isApiError(err) ? err.detail : 'Could not load route details.')
      } finally {
        setDrawerLoading(false)
      }
    },
    [academicYearId],
  )

  const hasFilters = Boolean(campusFilter || statusFilter || search.trim())
  const isReadOnlyYear = Boolean(yearMeta?.is_read_only)

  const assignmentByRouteId = useMemo(() => {
    const map = new Map<string, BusAssignmentRecord[]>()
    for (const row of portalAssignments) {
      const list = map.get(row.route_id) ?? []
      list.push(row)
      map.set(row.route_id, list)
    }
    return map
  }, [portalAssignments])

  if (isPortalUser) {
    return (
      <div className="space-y-5">
        <div className="border-b crm-border pb-4">
          <h1 className="text-xl font-semibold tracking-tight text-main">School Bus Routes</h1>
          <p className="mt-0.5 text-xs text-sub">
            {role === 'parent'
              ? "Your linked children's assigned shuttle routes, pickup stops, and campus schedules."
              : 'Your assigned school bus route, pickup stop, and campus shuttle schedule.'}
          </p>
        </div>

        {error ? <ErrorState>{error}</ErrorState> : null}

        {!ready ? (
          <LoadingState variant="table" rows={5} label="Loading bus routes..." />
        ) : (
          <>
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-main">
                {role === 'parent' ? "Children's Bus Assignments" : 'My Bus Assignment'}
              </h2>
              {portalAssignments.length === 0 ? (
                <Card className="p-5">
                  <EmptyState>No school bus route assigned yet.</EmptyState>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {portalAssignments.map((item) => {
                    const matchedRoute = routes.find((r) => r.id === item.route_id)
                    return (
                      <Card key={item.id} className="space-y-3 p-5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="info">{item.route_code}</Badge>
                              <Badge tone="neutral">{item.vehicle_plate}</Badge>
                              <Badge tone={item.route_is_active ? 'success' : 'neutral'}>
                                {item.route_is_active ? 'Active' : 'Inactive'}
                              </Badge>
                            </div>
                            <h3 className="mt-1.5 text-base font-semibold text-main">
                              {item.route_name}
                            </h3>
                            <div className="text-sub">
                              {role === 'parent' ? `${item.student_name} · ` : ''}
                              {item.campus_name} ({item.academic_year_label})
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5 rounded-lg p-3 crm-subtle">
                          <div className="flex items-center justify-between">
                            <span className="text-sub">Assigned Stop</span>
                            <span className="font-semibold text-main">
                              #{item.stop_order} {item.stop_name}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-sub">Pickup / Drop-off</span>
                            <span className="num-tabular font-medium text-main">
                              {item.pickup_time ?? '—'} / {item.dropoff_time ?? '—'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-sub">Driver</span>
                            <span className="font-medium text-main">
                              {item.driver_name} · {item.driver_phone}
                            </span>
                          </div>
                          {item.conductor_name ? (
                            <div className="flex items-center justify-between">
                              <span className="text-sub">Conductor</span>
                              <span className="font-medium text-main">
                                {item.conductor_name}
                                {item.conductor_phone ? ` · ${item.conductor_phone}` : ''}
                              </span>
                            </div>
                          ) : null}
                        </div>

                        {matchedRoute?.stops && matchedRoute.stops.length > 0 ? (
                          <div className="space-y-1 border-t crm-border pt-2.5">
                            <div className="text-[11px] font-semibold uppercase text-sub">
                              Route Stops
                            </div>
                            <div className="space-y-1">
                              {matchedRoute.stops.map((stop) => {
                                const isAssignedStop = stop.id === item.stop_id
                                return (
                                  <div
                                    key={stop.id}
                                    className={`flex items-center justify-between rounded px-2 py-1 ${
                                      isAssignedStop ? 'crm-subtle font-semibold text-main' : 'text-sub'
                                    }`}
                                  >
                                    <span>
                                      #{stop.order} {stop.stop_name}
                                      {isAssignedStop ? ' (Assigned Stop)' : ''}
                                    </span>
                                    <span className="num-tabular">
                                      {stop.pickup_time ?? '—'} / {stop.dropoff_time ?? '—'}
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        ) : null}
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-main">Active Campus Bus Routes</h2>
              {routes.length === 0 ? (
                <Card className="p-5">
                  <EmptyState>No active bus routes on your campus.</EmptyState>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {routes.map((route) => {
                    const assignedHere = assignmentByRouteId.get(route.id) ?? []
                    return (
                      <Card key={route.id} className="space-y-3 p-5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="info">{route.code}</Badge>
                              <Badge tone="neutral">{route.vehicle_plate}</Badge>
                              {assignedHere.length > 0 ? (
                                <Badge tone="success">Assigned</Badge>
                              ) : null}
                            </div>
                            <h3 className="mt-1.5 text-base font-semibold text-main">
                              {route.name}
                            </h3>
                            <div className="text-sub">
                              {route.campus_name} · Driver: {route.driver_name} ({route.driver_phone})
                            </div>
                          </div>
                        </div>
                        {route.stops && route.stops.length > 0 ? (
                          <div className="divide-y crm-border rounded-lg border crm-border">
                            {route.stops.map((stop) => (
                              <div
                                key={stop.id}
                                className="flex items-center justify-between px-3 py-1.5"
                              >
                                <span className="text-body">
                                  <span className="num-tabular text-sub">#{stop.order}</span>{' '}
                                  {stop.stop_name}
                                </span>
                                <span className="num-tabular text-[11px] text-sub">
                                  {stop.pickup_time ?? '—'} / {stop.dropoff_time ?? '—'}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b crm-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-main">
            School Bus Routes &amp; Transport Roster
          </h1>
          <p className="mt-0.5 text-xs text-sub">
            Monrovia &amp; Paynesville shuttle routes, ordered stops, drivers, and student rosters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GojoAiButton pane="transport" variant="secondary" tooltip="Ask Gojo about bus routes" />
          {academicYears.length > 0 ? (
            <Select
              ariaLabel="Academic Year"
              value={academicYearId}
              onChange={setAcademicYearId}
              className="w-36"
              options={academicYears.map((y) => ({
                value: y.id,
                label: y.is_current ? `${y.label} (Current)` : y.label,
              }))}
            />
          ) : null}
          {campuses.length > 1 ? (
            <Select
              ariaLabel="Campus"
              value={campusFilter}
              onChange={setCampusFilter}
              className="w-40"
              options={[
                { value: '', label: 'All Campuses' },
                ...campuses.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          ) : null}
          <Select
            ariaLabel="Route Status"
            value={statusFilter}
            onChange={setStatusFilter}
            className="w-32"
            options={[
              { value: '', label: 'All Status' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
          />
          <input
            type="search"
            className="crm-input w-48 px-3 py-1.5 text-xs"
            placeholder="Search route, stop, driver…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <ClearFiltersButton
            visible={hasFilters}
            onClick={() => {
              setCampusFilter('')
              setStatusFilter('')
              setSearch('')
            }}
          />

          <div className="flex items-center rounded-lg border crm-border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`rounded-md px-2.5 py-1 ${
                viewMode === 'cards' ? 'crm-subtle font-semibold text-main' : 'text-sub'
              }`}
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-md px-2.5 py-1 ${
                viewMode === 'table' ? 'crm-subtle font-semibold text-main' : 'text-sub'
              }`}
            >
              Table
            </button>
          </div>

          {canManage && !isReadOnlyYear ? (
            <>
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                onClick={() => {
                  setEditingAssignment(null)
                  setAssignInitialRoute(null)
                  setAssignModalOpen(true)
                }}
              >
                Assign Student
              </Button>
              <Button
                className="px-3 py-1.5 text-xs"
                onClick={() => {
                  setEditingRoute(null)
                  setRouteModalOpen(true)
                }}
              >
                + New Route
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {isReadOnlyYear && yearMeta ? (
        <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          Viewing historical bus rosters for {yearMeta.label}. Assignments in past academic years are
          read-only.
        </div>
      ) : null}

      {summary ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4">
            <div className="text-[11px] font-medium uppercase text-sub">Active Routes</div>
            <div className="num-tabular mt-1 text-xl font-semibold text-main">
              {summary.active_routes}
            </div>
            <div className="mt-0.5 text-[11px] text-sub">
              {summary.total_routes} total routes
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] font-medium uppercase text-sub">Assigned Riders</div>
            <div className="num-tabular mt-1 text-xl font-semibold text-main">
              {summary.assigned_students}
            </div>
            <div className="mt-0.5 text-[11px] text-sub">
              {yearMeta?.label ?? 'Current year'}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] font-medium uppercase text-sub">Total Seat Capacity</div>
            <div className="num-tabular mt-1 text-xl font-semibold text-main">
              {summary.total_seats}
            </div>
            <div className="mt-0.5 text-[11px] text-sub">Across active routes</div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] font-medium uppercase text-sub">At / Over Capacity</div>
            <div className="num-tabular mt-1 text-xl font-semibold text-main">
              {summary.at_or_over_capacity_routes}
            </div>
            <div className="mt-0.5 text-[11px] text-sub">Routes needing review</div>
          </Card>
        </div>
      ) : null}

      {error ? <ErrorState>{error}</ErrorState> : null}

      {!ready ? (
        <LoadingState variant="table" rows={5} label="Loading bus routes..." />
      ) : routes.length === 0 ? (
        <Card className="p-6">
          <EmptyState>No bus routes match your filters.</EmptyState>
        </Card>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {routes.map((route) => {
            const assigned = route.assigned_count ?? 0
            const pct = Math.min(100, Math.round((assigned / Math.max(1, route.seat_capacity)) * 100))
            return (
              <Card
                key={route.id}
                className="crm-hover cursor-pointer space-y-3 p-5 text-xs"
                onClick={() => openRouteDrawer(route.id)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="info">{route.vehicle_plate}</Badge>
                      <Badge tone="neutral">{route.code}</Badge>
                      {!route.is_active ? <Badge tone="neutral">Inactive</Badge> : null}
                      {route.is_over_capacity ? (
                        <Badge tone="danger">Over Capacity</Badge>
                      ) : null}
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-main">{route.name}</h3>
                    <div className="text-sub">
                      {route.campus_name} · Driver: {route.driver_name} ({route.driver_phone})
                    </div>
                    {route.conductor_name ? (
                      <div className="text-[11px] text-sub">
                        Conductor: {route.conductor_name}
                        {route.conductor_phone ? ` (${route.conductor_phone})` : ''}
                      </div>
                    ) : null}
                  </div>
                  <Badge tone={capacityBadgeTone(route)}>
                    <span className="num-tabular">
                      {assigned} / {route.seat_capacity} seats
                    </span>
                  </Badge>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full crm-subtle">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      background:
                        assigned > route.seat_capacity
                          ? '#ef4444'
                          : assigned === route.seat_capacity
                            ? '#f59e0b'
                            : 'var(--brand-primary)',
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-sub">
                  <span>{route.stops_count} stops configured</span>
                  <span className="font-medium text-main">View stops &amp; roster</span>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Campus</th>
                  <th className="px-4 py-3">Plate</th>
                  <th className="px-4 py-3">Driver &amp; Conductor</th>
                  <th className="px-4 py-3">Stops</th>
                  <th className="px-4 py-3">Seats</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {routes.map((route) => {
                  const assigned = route.assigned_count ?? 0
                  return (
                    <tr
                      key={route.id}
                      className="crm-hover cursor-pointer"
                      onClick={() => openRouteDrawer(route.id)}
                    >
                      <td className="px-4 py-3 font-semibold text-main">
                        {route.name}
                        <div className="text-[11px] font-normal text-sub">{route.code}</div>
                      </td>
                      <td className="px-4 py-3 text-body">{route.campus_name}</td>
                      <td className="px-4 py-3">
                        <Badge tone="info">{route.vehicle_plate}</Badge>
                      </td>
                      <td className="px-4 py-3 text-body">
                        <div>{route.driver_name}</div>
                        <div className="text-[11px] text-sub">{route.driver_phone}</div>
                      </td>
                      <td className="num-tabular px-4 py-3 text-body">{route.stops_count}</td>
                      <td className="px-4 py-3">
                        <Badge tone={capacityBadgeTone(route)}>
                          <span className="num-tabular">
                            {assigned} / {route.seat_capacity}
                          </span>
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={route.is_active ? 'success' : 'neutral'}>
                          {route.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          onClick={(e) => {
                            e.stopPropagation()
                            openRouteDrawer(route.id)
                          }}
                        >
                          Open
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <RouteDetailDrawer
        open={drawerOpen}
        detail={activeDetail}
        loading={drawerLoading}
        canManage={canManage}
        isReadOnlyYear={isReadOnlyYear}
        onClose={() => {
          setDrawerOpen(false)
          setActiveDetail(null)
        }}
        onEditRoute={(route) => {
          setEditingRoute(route)
          setRouteModalOpen(true)
        }}
        onAssignStudent={(route) => {
          setEditingAssignment(null)
          setAssignInitialRoute(route)
          setAssignModalOpen(true)
        }}
        onChangeAssignment={(assignment) => {
          setEditingAssignment(assignment)
          setAssignInitialRoute(null)
          setAssignModalOpen(true)
        }}
        onRefresh={(routeId) => {
          openRouteDrawer(routeId)
          loadData()
        }}
        onDeleted={() => {
          loadData()
        }}
      />

      <RouteModal
        open={routeModalOpen}
        route={editingRoute}
        campuses={campuses}
        defaultCampusId={campusFilter || campuses[0]?.id}
        onClose={() => setRouteModalOpen(false)}
        onSaved={(saved) => {
          loadData()
          if (drawerOpen && activeDetail?.id === saved.id) {
            setActiveDetail(saved)
          }
        }}
      />

      <AssignStudentModal
        open={assignModalOpen}
        routes={routes}
        initialRoute={assignInitialRoute}
        existingAssignment={editingAssignment}
        academicYearId={academicYearId || undefined}
        canOverrideCapacity={isPrincipal}
        onClose={() => {
          setAssignModalOpen(false)
          setEditingAssignment(null)
        }}
        onSaved={() => {
          loadData()
          if (drawerOpen && activeDetail) {
            openRouteDrawer(activeDetail.id)
          }
        }}
      />
    </div>
  )
}
