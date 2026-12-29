import { useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { ConfirmDialog } from '../ConfirmDialog.tsx'
import { Drawer } from '../Drawer.tsx'
import { EmptyState } from '../EmptyState.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { LoadingState } from '../LoadingState.tsx'
import {
  deleteBusRoute,
  removeBusAssignment,
  type BusAssignmentRecord,
  type BusRouteDetailRecord,
} from '../../service/transport.ts'

export function RouteDetailDrawer({
  open,
  detail,
  loading,
  canManage,
  isReadOnlyYear,
  onClose,
  onEditRoute,
  onAssignStudent,
  onChangeAssignment,
  onRefresh,
  onDeleted,
}: {
  open: boolean
  detail: BusRouteDetailRecord | null
  loading: boolean
  canManage: boolean
  isReadOnlyYear: boolean
  onClose: () => void
  onEditRoute: (route: BusRouteDetailRecord) => void
  onAssignStudent: (route: BusRouteDetailRecord) => void
  onChangeAssignment: (assignment: BusAssignmentRecord) => void
  onRefresh: (routeId: string) => void
  onDeleted: () => void
}) {
  const [confirmDeleteRoute, setConfirmDeleteRoute] = useState(false)
  const [confirmRemoveRider, setConfirmRemoveRider] = useState<BusAssignmentRecord | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleDeleteRoute() {
    if (!detail) return
    setBusy(true)
    try {
      await deleteBusRoute(detail.id)
      pushToast(`Deleted route ${detail.code}.`, 'success')
      setConfirmDeleteRoute(false)
      onClose()
      onDeleted()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not delete bus route.', 'danger')
      setConfirmDeleteRoute(false)
    } finally {
      setBusy(false)
    }
  }

  async function handleRemoveRider() {
    if (!confirmRemoveRider || !detail) return
    setBusy(true)
    try {
      await removeBusAssignment(confirmRemoveRider.id)
      pushToast(`Removed ${confirmRemoveRider.student_name} from ${detail.code}.`, 'success')
      setConfirmRemoveRider(null)
      onRefresh(detail.id)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not remove student.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  const assignedCount = detail?.assigned_count ?? detail?.assignments.length ?? 0
  const capacity = detail?.seat_capacity ?? 1
  const pct = Math.min(100, Math.round((assignedCount / Math.max(1, capacity)) * 100))
  const overCap = assignedCount > capacity
  const atCap = assignedCount === capacity

  return (
    <>
      <Drawer
        open={open}
        title={detail ? `${detail.code} — ${detail.name}` : 'Bus Route Details'}
        onClose={onClose}
      >
        {loading || !detail ? (
          loading ? (
            <LoadingState variant="skeleton" rows={5} label="Loading route details..." />
          ) : (
            <EmptyState>Select a bus route.</EmptyState>
          )
        ) : (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="info">{detail.vehicle_plate}</Badge>
                <Badge tone={detail.is_active ? 'success' : 'neutral'}>
                  {detail.is_active ? 'Active' : 'Inactive'}
                </Badge>
                {overCap ? (
                  <Badge tone="danger">Over Capacity</Badge>
                ) : atCap ? (
                  <Badge tone="warn">At Capacity</Badge>
                ) : null}
              </div>
              {canManage ? (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    className="px-2.5 py-1 text-[11px]"
                    onClick={() => onEditRoute(detail)}
                  >
                    Edit Route
                  </Button>
                  <Button
                    variant="secondary"
                    className="px-2.5 py-1 text-[11px]"
                    disabled={detail.assignments.length > 0}
                    onClick={() => setConfirmDeleteRoute(true)}
                  >
                    Delete
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="space-y-2 rounded-lg p-3 crm-subtle">
              <div className="flex items-center justify-between">
                <span className="text-sub">Campus</span>
                <span className="font-medium text-main">{detail.campus_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sub">Driver</span>
                <span className="font-medium text-main">
                  {detail.driver_name} · {detail.driver_phone}
                </span>
              </div>
              {detail.conductor_name ? (
                <div className="flex items-center justify-between">
                  <span className="text-sub">Conductor / Attendant</span>
                  <span className="font-medium text-main">
                    {detail.conductor_name}
                    {detail.conductor_phone ? ` · ${detail.conductor_phone}` : ''}
                  </span>
                </div>
              ) : null}
              <div className="pt-1">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-sub">
                    Seat Utilization ({detail.academic_year.label})
                  </span>
                  <span className="num-tabular font-semibold text-main">
                    {assignedCount} / {detail.seat_capacity} seats
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      background: overCap
                        ? '#ef4444'
                        : atCap
                          ? '#f59e0b'
                          : 'var(--brand-primary)',
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-main">Ordered Stops ({detail.stops.length})</div>
              {detail.stops.length === 0 ? (
                <EmptyState>No stops configured for this route.</EmptyState>
              ) : (
                <div className="divide-y crm-border rounded-lg border crm-border">
                  {detail.stops.map((stop) => (
                    <div key={stop.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div>
                        <div className="font-medium text-main">
                          <span className="num-tabular text-sub">#{stop.order}</span>{' '}
                          {stop.stop_name}
                        </div>
                        <div className="text-[11px] text-sub">
                          Pickup: {stop.pickup_time ?? '—'} · Drop-off: {stop.dropoff_time ?? '—'}
                        </div>
                      </div>
                      {typeof stop.rider_count === 'number' ? (
                        <Badge tone="neutral">
                          <span className="num-tabular">{stop.rider_count} riders</span>
                        </Badge>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t crm-border pt-3">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-main">
                  Assigned Student Roster ({detail.assignments.length})
                </div>
                {canManage && !isReadOnlyYear && detail.is_active ? (
                  <Button
                    className="px-2.5 py-1 text-[11px]"
                    onClick={() => onAssignStudent(detail)}
                  >
                    + Assign Student
                  </Button>
                ) : null}
              </div>

              {detail.assignments.length === 0 ? (
                <EmptyState>No students assigned to this route for {detail.academic_year.label}.</EmptyState>
              ) : (
                <div className="space-y-2">
                  {detail.assignments.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-start justify-between gap-2 rounded-lg p-2.5 crm-subtle"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-main">{row.student_name}</span>
                          <span className="num-tabular text-[11px] text-sub">
                            {row.student_code}
                          </span>
                          {row.over_capacity_approved ? (
                            <Badge tone="warn">Principal Override</Badge>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-sub">
                          {row.classroom_name || 'No homeroom'} · Stop #{row.stop_order}:{' '}
                          {row.stop_name}
                          {row.pickup_time ? ` (${row.pickup_time})` : ''}
                        </div>
                      </div>
                      {canManage && !isReadOnlyYear ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            variant="secondary"
                            className="px-2 py-1 text-[11px]"
                            onClick={() => onChangeAssignment(row)}
                          >
                            Move
                          </Button>
                          <Button
                            variant="secondary"
                            className="px-2 py-1 text-[11px]"
                            onClick={() => setConfirmRemoveRider(row)}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmDeleteRoute}
        title="Delete Bus Route"
        message={`Delete route ${detail?.code} (${detail?.name})? This cannot be undone.`}
        confirmLabel="Delete Route"
        destructive
        busy={busy}
        onClose={() => setConfirmDeleteRoute(false)}
        onConfirm={handleDeleteRoute}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveRider)}
        title="Remove Student from Route"
        message={`Remove ${confirmRemoveRider?.student_name} from ${detail?.code}?`}
        confirmLabel="Remove"
        destructive
        busy={busy}
        onClose={() => setConfirmRemoveRider(null)}
        onConfirm={handleRemoveRider}
      />
    </>
  )
}
