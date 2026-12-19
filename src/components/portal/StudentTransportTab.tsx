import type { PortalChildTransport } from '../../service/parentPortal.ts'
import { Badge } from '../Badge.tsx'
import { Card } from '../Card.tsx'
import { EmptyState } from '../EmptyState.tsx'

export function StudentTransportTab({
  assignment,
}: {
  assignment: PortalChildTransport['assignment']
}) {
  if (!assignment) {
    return (
      <EmptyState>
        You are not assigned to a school bus route for the current academic year.
      </EmptyState>
    )
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-main">
              {assignment.route_code} — {assignment.route_name}
            </h2>
            <p className="text-[11px] text-sub">
              {assignment.campus_name}
              {assignment.vehicle_plate ? ` · Plate ${assignment.vehicle_plate}` : ''}
            </p>
          </div>
          <Badge tone="info">{assignment.academic_year}</Badge>
        </div>

        <div className="grid gap-2 text-xs sm:grid-cols-3">
          <div className="crm-subtle rounded-lg p-3">
            <div className="text-[10px] uppercase text-sub">Assigned Stop</div>
            <div className="mt-0.5 font-semibold text-main">
              {assignment.assigned_stop.stop_name}
            </div>
            <div className="num-tabular text-[11px] text-sub">
              Pickup {assignment.assigned_stop.pickup_time || '—'} · Drop-off{' '}
              {assignment.assigned_stop.dropoff_time || '—'}
            </div>
          </div>
          <div className="crm-subtle rounded-lg p-3">
            <div className="text-[10px] uppercase text-sub">Driver</div>
            <div className="mt-0.5 font-medium text-main">
              {assignment.driver_name || 'Unassigned'}
            </div>
            <div className="num-tabular text-[11px] text-sub">
              {assignment.driver_phone || '—'}
            </div>
          </div>
          <div className="crm-subtle rounded-lg p-3">
            <div className="text-[10px] uppercase text-sub">Conductor</div>
            <div className="mt-0.5 font-medium text-main">
              {assignment.conductor_name || 'Unassigned'}
            </div>
            <div className="num-tabular text-[11px] text-sub">
              {assignment.conductor_phone || '—'}
            </div>
          </div>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-sub">
          Route Stops &amp; Times
        </h3>
        <div className="space-y-2">
          {assignment.stops.map((stop) => (
            <div
              key={stop.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-xs ${
                stop.is_assigned_stop
                  ? 'border border-blue-500/40 bg-blue-500/10'
                  : 'crm-subtle'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="num-tabular flex h-6 w-6 items-center justify-center rounded-full border crm-border text-[11px] font-semibold text-main">
                  {stop.order}
                </span>
                <div>
                  <div className="font-medium text-main">{stop.stop_name}</div>
                  {stop.is_assigned_stop ? (
                    <Badge tone="info">Your Stop</Badge>
                  ) : null}
                </div>
              </div>
              <div className="num-tabular text-[11px] text-sub">
                Pickup {stop.pickup_time || '—'} · Drop-off {stop.dropoff_time || '—'}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
