import { useEffect, useMemo, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import { fetchStudents, type StudentRecord } from '../../service/students.ts'
import {
  assignStudentToBus,
  updateBusAssignment,
  type BusAssignmentRecord,
  type BusRouteRecord,
  type StudentBusSummary,
} from '../../service/transport.ts'

export function AssignStudentModal(props: {
  open: boolean
  routes: BusRouteRecord[]
  initialRoute?: BusRouteRecord | null
  preselectedStudent?: { id: string; full_name: string; student_code: string; campus_id: string } | null
  existingAssignment?: BusAssignmentRecord | StudentBusSummary | null
  academicYearId?: string
  canOverrideCapacity: boolean
  onClose: () => void
  onSaved: () => void
}) {
  if (!props.open) return null
  const key = `${props.initialRoute?.id ?? 'none'}-${props.preselectedStudent?.id ?? 'pick'}-${props.existingAssignment?.id ?? 'new'}`
  return <AssignStudentModalContent key={key} {...props} />
}

function AssignStudentModalContent({
  open,
  routes,
  initialRoute,
  preselectedStudent,
  existingAssignment,
  academicYearId,
  canOverrideCapacity,
  onClose,
  onSaved,
}: {
  open: boolean
  routes: BusRouteRecord[]
  initialRoute?: BusRouteRecord | null
  preselectedStudent?: { id: string; full_name: string; student_code: string; campus_id: string } | null
  existingAssignment?: BusAssignmentRecord | StudentBusSummary | null
  academicYearId?: string
  canOverrideCapacity: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const activeRoutes = useMemo(() => routes.filter((r) => r.is_active), [routes])
  const campusRoutes = useMemo(() => {
    if (!preselectedStudent) return activeRoutes
    return activeRoutes.filter((r) => r.campus_id === preselectedStudent.campus_id)
  }, [activeRoutes, preselectedStudent])

  const defaultRoute =
    initialRoute ??
    (existingAssignment
      ? campusRoutes.find((r) => r.id === existingAssignment.route_id)
      : null) ??
    campusRoutes[0] ??
    null

  const [routeId, setRouteId] = useState(defaultRoute?.id ?? '')
  const [stopId, setStopId] = useState(
    existingAssignment && existingAssignment.route_id === (defaultRoute?.id ?? '')
      ? existingAssignment.stop_id
      : (defaultRoute?.stops?.[0]?.id ?? ''),
  )
  const [studentId, setStudentId] = useState(preselectedStudent?.id ?? '')
  const [students, setStudents] = useState<StudentRecord[]>([])
  const [loadedCampusId, setLoadedCampusId] = useState<string | null>(null)
  const [confirmOverCapacity, setConfirmOverCapacity] = useState(false)
  const [capacityWarning, setCapacityWarning] = useState('')
  const [conflictAssignment, setConflictAssignment] = useState<BusAssignmentRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === routeId) ?? null,
    [routes, routeId],
  )
  const loadingStudents = Boolean(!preselectedStudent && selectedRoute && loadedCampusId !== selectedRoute.campus_id)

  useEffect(() => {
    if (preselectedStudent || !selectedRoute) return
    let active = true
    const targetCampus = selectedRoute.campus_id
    fetchStudents({ campus: targetCampus, page_size: 100 })
      .then((res) => {
        if (!active) return
        setStudents(res.results)
        setStudentId((prev) =>
          res.results.some((s) => s.id === prev) ? prev : (res.results[0]?.id ?? ''),
        )
        setLoadedCampusId(targetCampus)
      })
      .catch(() => {
        if (active) {
          setStudents([])
          setLoadedCampusId(targetCampus)
        }
      })
    return () => {
      active = false
    }
  }, [preselectedStudent, selectedRoute])

  const isSameRouteStopChange = Boolean(
    existingAssignment && selectedRoute && existingAssignment.route_id === selectedRoute.id,
  )
  const routeIsFull = Boolean(
    selectedRoute &&
      !isSameRouteStopChange &&
      (selectedRoute.assigned_count ?? 0) >= selectedRoute.seat_capacity,
  )

  async function submitAssignment(overrideMoveId?: string) {
    if (!selectedRoute || !stopId || (!studentId && !existingAssignment)) {
      setError('Select a route, student, and pickup stop.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const targetEditId = overrideMoveId ?? existingAssignment?.id
      if (targetEditId) {
        await updateBusAssignment(targetEditId, {
          route_id: selectedRoute.id,
          stop_id: stopId,
          confirm_over_capacity: confirmOverCapacity,
        })
        pushToast('Updated student bus assignment.', 'success')
      } else {
        await assignStudentToBus({
          student_id: studentId,
          route_id: selectedRoute.id,
          stop_id: stopId,
          academic_year_id: academicYearId,
          confirm_over_capacity: confirmOverCapacity,
        })
        pushToast('Assigned student to bus route.', 'success')
      }
      onSaved()
      onClose()
    } catch (err) {
      if (isApiError(err)) {
        if (err.code === 'route_capacity_exceeded') {
          setCapacityWarning(err.detail)
          setError('')
          return
        }
        if (err.code === 'student_already_assigned' && err.serverRecord) {
          setConflictAssignment(err.serverRecord as BusAssignmentRecord)
          setError(err.detail)
          return
        }
      }
      const fieldMsg =
        fieldText(err, 'student_id') || fieldText(err, 'route_id') || fieldText(err, 'stop_id')
      setError(fieldMsg || (isApiError(err) ? err.detail : 'Could not save bus assignment.'))
    } finally {
      setBusy(false)
    }
  }

  const stops = selectedRoute?.stops ?? []
  const displayCapacityNotice =
    capacityWarning ||
    (routeIsFull && selectedRoute
      ? `${selectedRoute.code} (${selectedRoute.name}) is at seat capacity (${selectedRoute.assigned_count ?? 0}/${selectedRoute.seat_capacity} riders).`
      : '')

  return (
    <Modal
      open={open}
      title={existingAssignment ? 'Change Route or Pickup Stop' : 'Assign Student to Bus Route'}
      subtitle={
        preselectedStudent
          ? `${preselectedStudent.full_name} (${preselectedStudent.student_code})`
          : 'Select an active campus route, student, and pickup stop.'
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          {conflictAssignment ? (
            <Button
              className="px-4 py-1.5 text-xs"
              disabled={busy || (routeIsFull && !canOverrideCapacity)}
              onClick={() => submitAssignment(conflictAssignment.id)}
            >
              {busy ? 'Moving…' : 'Move to This Route'}
            </Button>
          ) : (
            <Button
              className="px-4 py-1.5 text-xs"
              disabled={
                busy ||
                campusRoutes.length === 0 ||
                (Boolean(displayCapacityNotice) && !canOverrideCapacity)
              }
              onClick={() => submitAssignment()}
            >
              {busy ? 'Saving…' : existingAssignment ? 'Save Changes' : 'Assign Student'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3 text-xs">
        {error ? (
          <div className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-red-700 dark:text-red-300">
            {error}
          </div>
        ) : null}

        {campusRoutes.length === 0 ? (
          <div className="rounded-lg p-3 text-sub crm-subtle">
            No active bus routes are available for this campus.
          </div>
        ) : (
          <>
            <div>
              <label className="mb-1 block font-medium text-body">Bus Route</label>
              <Select
                ariaLabel="Bus Route"
                value={routeId}
                onChange={(next) => {
                  setRouteId(next)
                  const nextRoute = routes.find((r) => r.id === next)
                  const nextStops = nextRoute?.stops ?? []
                  if (!nextStops.some((s) => s.id === stopId)) {
                    setStopId(nextStops[0]?.id ?? '')
                  }
                  setCapacityWarning('')
                  setConflictAssignment(null)
                }}
                options={campusRoutes.map((r) => ({
                  value: r.id,
                  label: `${r.code} — ${r.name} (${r.assigned_count ?? 0}/${r.seat_capacity})`,
                }))}
              />
            </div>

            {selectedRoute ? (
              <div className="flex items-center justify-between rounded-lg p-2.5 crm-subtle">
                <div>
                  <div className="font-medium text-main">
                    {selectedRoute.campus_name} · {selectedRoute.vehicle_plate}
                  </div>
                  <div className="text-[11px] text-sub">Driver: {selectedRoute.driver_name}</div>
                </div>
                <Badge
                  tone={
                    (selectedRoute.assigned_count ?? 0) >= selectedRoute.seat_capacity
                      ? 'warn'
                      : 'success'
                  }
                >
                  <span className="num-tabular">
                    {selectedRoute.assigned_count ?? 0} / {selectedRoute.seat_capacity} seats
                  </span>
                </Badge>
              </div>
            ) : null}

            {!preselectedStudent && !existingAssignment ? (
              <div>
                <label className="mb-1 block font-medium text-body">Student</label>
                <Select
                  ariaLabel="Student"
                  value={studentId}
                  onChange={(next) => {
                    setStudentId(next)
                    setConflictAssignment(null)
                    setError('')
                  }}
                  disabled={loadingStudents}
                  options={students.map((s) => ({
                    value: s.id,
                    label: `${s.full_name} (${s.student_code})${s.bus_assignment ? ` — on ${s.bus_assignment.route_code}` : ''}`,
                  }))}
                />
              </div>
            ) : null}

            <div>
              <label className="mb-1 block font-medium text-body">Pickup / Drop-off Stop</label>
              <Select
                ariaLabel="Pickup or Drop-off Stop"
                value={stopId}
                onChange={setStopId}
                options={stops.map((s) => ({
                  value: s.id,
                  label: `#${s.order} ${s.stop_name}${s.pickup_time ? ` (${s.pickup_time})` : ''}`,
                }))}
              />
            </div>

            {displayCapacityNotice ? (
              <div className="space-y-2 rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200">
                <div className="font-medium">Seat Capacity Warning</div>
                <div>{displayCapacityNotice}</div>
                {canOverrideCapacity ? (
                  <label className="flex cursor-pointer items-center gap-2 pt-1 font-medium text-main">
                    <input
                      type="checkbox"
                      checked={confirmOverCapacity}
                      onChange={(e) => setConfirmOverCapacity(e.target.checked)}
                    />
                    <span>Confirm over-capacity assignment as Principal</span>
                  </label>
                ) : (
                  <div className="text-[11px]">
                    Principal confirmation is required to assign a student beyond seat capacity.
                  </div>
                )}
              </div>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  )
}
