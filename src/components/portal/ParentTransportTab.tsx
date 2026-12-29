import { useEffect, useState } from 'react'
import { isApiError } from '../../service/apiClient.ts'
import {
  fetchChildTransport,
  type PortalChildTransport,
} from '../../service/parentPortal.ts'
import { Badge } from '../Badge.tsx'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'

export function ParentTransportTab({ studentId }: { studentId: string }) {
  const [data, setData] = useState<PortalChildTransport | null>(null)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const loading = loadedId !== studentId

  useEffect(() => {
    let cancelled = false
    void fetchChildTransport(studentId)
      .then((res) => {
        if (!cancelled) {
          setError('')
          setData(res)
          setLoadedId(studentId)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load bus route assignment.')
          setLoadedId(studentId)
        }
      })
    return () => {
      cancelled = true
    }
  }, [studentId])

  if (loading) {
    return <LoadingState variant="card" label="Loading bus route details..." />
  }
  if (error) {
    return <ErrorState>{error}</ErrorState>
  }
  if (!data || !data.assignment) {
    return (
      <EmptyState>
        No school bus route is currently assigned to this child. Submit a Transport inquiry if you
        need route placement.
      </EmptyState>
    )
  }

  const route = data.assignment

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Assigned Route</div>
          <div className="text-base font-semibold text-main">
            {route.route_code} · {route.route_name}
          </div>
          <div className="text-[11px] text-sub">
            {route.campus_name} · Plate {route.vehicle_plate}
          </div>
        </Card>

        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Assigned Stop</div>
          <div className="text-base font-semibold text-main">
            #{route.assigned_stop.order} {route.assigned_stop.stop_name}
          </div>
          <div className="num-tabular text-[11px] text-sub">
            Pickup: {route.assigned_stop.pickup_time || '—'} · Dropoff:{' '}
            {route.assigned_stop.dropoff_time || '—'}
          </div>
        </Card>

        <Card className="space-y-1 p-4">
          <div className="text-[11px] font-semibold uppercase text-sub">Driver &amp; Conductor</div>
          <div className="text-sm font-semibold text-main">{route.driver_name}</div>
          <div className="num-tabular text-[11px] text-sub">
            Driver: {route.driver_phone}
            {route.conductor_name ? ` · Conductor: ${route.conductor_name}` : ''}
          </div>
        </Card>
      </div>

      <div className="crm-card overflow-hidden">
        <div className="border-b crm-border px-4 py-3 text-xs font-semibold text-main">
          Route Stops Schedule
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Stop Name</th>
                <th className="px-4 py-3">Morning Pickup</th>
                <th className="px-4 py-3">Afternoon Dropoff</th>
                <th className="px-4 py-3">Assignment</th>
              </tr>
            </thead>
            <tbody className="divide-y crm-border text-xs">
              {route.stops.map((stop) => (
                <tr key={stop.id} className="crm-hover">
                  <td className="num-tabular px-4 py-3 text-sub">#{stop.order}</td>
                  <td className="px-4 py-3 font-medium text-main">{stop.stop_name}</td>
                  <td className="num-tabular px-4 py-3 text-body">
                    {stop.pickup_time || '—'}
                  </td>
                  <td className="num-tabular px-4 py-3 text-body">
                    {stop.dropoff_time || '—'}
                  </td>
                  <td className="px-4 py-3">
                    {stop.is_assigned_stop ? (
                      <Badge tone="info">Child&apos;s Stop</Badge>
                    ) : (
                      <span className="text-sub">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
