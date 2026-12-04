import { useEffect, useState } from 'react'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  createBusRoute,
  updateBusRoute,
  type BusRouteDetailRecord,
  type BusRouteRecord,
  type BusStopInput,
} from '../../service/transport.ts'
import type { CampusRecord } from '../../service/settings.ts'

type StopDraft = {
  id?: string
  stop_name: string
  pickup_time: string
  dropoff_time: string
}

function emptyStop(): StopDraft {
  return { stop_name: '', pickup_time: '', dropoff_time: '' }
}

export function RouteModal({
  open,
  route,
  campuses,
  defaultCampusId,
  onClose,
  onSaved,
}: {
  open: boolean
  route: BusRouteRecord | BusRouteDetailRecord | null
  campuses: CampusRecord[]
  defaultCampusId?: string
  onClose: () => void
  onSaved: (saved: BusRouteDetailRecord) => void
}) {
  const isEdit = Boolean(route)
  const [campusId, setCampusId] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [vehiclePlate, setVehiclePlate] = useState('')
  const [seatCapacity, setSeatCapacity] = useState('30')
  const [driverName, setDriverName] = useState('')
  const [driverPhone, setDriverPhone] = useState('')
  const [conductorName, setConductorName] = useState('')
  const [conductorPhone, setConductorPhone] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [stops, setStops] = useState<StopDraft[]>([emptyStop()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setError('')
    if (route) {
      setCampusId(route.campus_id)
      setCode(route.code)
      setName(route.name)
      setVehiclePlate(route.vehicle_plate)
      setSeatCapacity(String(route.seat_capacity))
      setDriverName(route.driver_name)
      setDriverPhone(route.driver_phone)
      setConductorName(route.conductor_name || '')
      setConductorPhone(route.conductor_phone || '')
      setIsActive(route.is_active)
      const initialStops =
        route.stops && route.stops.length > 0
          ? route.stops.map((s) => ({
              id: s.id,
              stop_name: s.stop_name,
              pickup_time: s.pickup_time ?? '',
              dropoff_time: s.dropoff_time ?? '',
            }))
          : [emptyStop()]
      setStops(initialStops)
    } else {
      setCampusId(defaultCampusId || campuses[0]?.id || '')
      setCode('')
      setName('')
      setVehiclePlate('')
      setSeatCapacity('30')
      setDriverName('')
      setDriverPhone('')
      setConductorName('')
      setConductorPhone('')
      setIsActive(true)
      setStops([emptyStop()])
    }
  }, [open, route, campuses, defaultCampusId])

  function updateStop(index: number, patch: Partial<StopDraft>) {
    setStops((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  function moveStop(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= stops.length) return
    setStops((prev) => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return next
    })
  }

  function removeStop(index: number) {
    if (stops.length <= 1) return
    setStops((prev) => prev.filter((_, i) => i !== index))
  }

  async function submit() {
    const cleanedStops: BusStopInput[] = stops
      .map((s, idx) => ({
        ...(s.id ? { id: s.id } : {}),
        order: idx + 1,
        stop_name: s.stop_name.trim(),
        pickup_time: s.pickup_time.trim() || null,
        dropoff_time: s.dropoff_time.trim() || null,
      }))
      .filter((s) => s.stop_name.length > 0)

    if (cleanedStops.length === 0) {
      setError('Add at least one bus stop with a stop name.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const payload = {
        campus_id: campusId,
        code: code.trim(),
        name: name.trim(),
        vehicle_plate: vehiclePlate.trim(),
        seat_capacity: Number(seatCapacity) || 0,
        driver_name: driverName.trim(),
        driver_phone: driverPhone.trim(),
        conductor_name: conductorName.trim(),
        conductor_phone: conductorPhone.trim(),
        is_active: isActive,
        stops: cleanedStops,
      }
      const saved = route
        ? await updateBusRoute(route.id, payload)
        : await createBusRoute(payload)
      pushToast(route ? `Updated route ${saved.code}.` : `Created route ${saved.code}.`, 'success')
      onSaved(saved)
      onClose()
    } catch (err) {
      const firstField =
        fieldText(err, 'code') ||
        fieldText(err, 'name') ||
        fieldText(err, 'vehicle_plate') ||
        fieldText(err, 'seat_capacity') ||
        fieldText(err, 'driver_name') ||
        fieldText(err, 'driver_phone') ||
        fieldText(err, 'conductor_phone') ||
        fieldText(err, 'stops') ||
        fieldText(err, 'pickup_time') ||
        fieldText(err, 'dropoff_time')
      setError(firstField || (isApiError(err) ? err.detail : 'Could not save bus route.'))
    } finally {
      setBusy(false)
    }
  }

  const assignedCount = route?.assigned_count ?? 0
  const showDeactivateWarning = Boolean(route && route.is_active && !isActive && assignedCount > 0)
  const parsedCap = Number(seatCapacity) || 0
  const showCapacityWarning = Boolean(route && parsedCap > 0 && parsedCap < assignedCount)

  return (
    <Modal
      open={open}
      title={isEdit ? `Edit Route ${route?.code}` : 'New Bus Route'}
      subtitle="Configure campus bus route, driver/conductor contacts, and ordered stops."
      maxWidthClass="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button className="px-4 py-1.5 text-xs" onClick={submit} disabled={busy}>
            {busy ? 'Saving…' : isEdit ? 'Save Route' : 'Create Route'}
          </Button>
        </>
      }
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 text-xs">
        {error ? (
          <div className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-red-700 dark:text-red-300">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium text-body">Campus</label>
            <Select
              ariaLabel="Campus"
              value={campusId}
              onChange={setCampusId}
              disabled={isEdit}
              options={campuses.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Route Code</label>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="e.g. RTE-SK-01"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-medium text-body">Route Name</label>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="e.g. Sinkor–Tubman Blvd Express"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Vehicle Plate</label>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="e.g. LBR-BUS-104"
              value={vehiclePlate}
              onChange={(e) => setVehiclePlate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Seat Capacity</label>
            <input
              type="number"
              min={1}
              className="crm-input num-tabular w-full px-3 py-2"
              value={seatCapacity}
              onChange={(e) => setSeatCapacity(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Driver Name</label>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="Driver full name"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Driver Phone (+231)</label>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="+231770..."
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Conductor Name</label>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="Optional attendant name"
              value={conductorName}
              onChange={(e) => setConductorName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Conductor Phone (+231)</label>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="Optional +231..."
              value={conductorPhone}
              onChange={(e) => setConductorPhone(e.target.value)}
            />
          </div>
        </div>

        <label className="crm-switch crm-subtle justify-between p-2.5">
          <span className="font-medium text-main">Route Active</span>
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              className="crm-switch-input"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span aria-hidden="true" className="crm-switch-track">
              <span className="crm-switch-thumb" />
            </span>
          </span>
        </label>

        {showDeactivateWarning ? (
          <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200">
            This route currently has {assignedCount} assigned rider{assignedCount === 1 ? '' : 's'}.
            Deactivating it preserves existing roster history and blocks new student assignments.
          </div>
        ) : null}

        {showCapacityWarning ? (
          <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200">
            New seat capacity ({parsedCap}) is below current riders ({assignedCount}). Saving will
            flag this route as over capacity until riders are moved or capacity increases.
          </div>
        ) : null}

        <div className="space-y-2 border-t crm-border pt-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-main">Ordered Pickup &amp; Drop-off Stops</div>
              <div className="text-[11px] text-sub">
                Stops with assigned riders cannot be removed until riders are reassigned.
              </div>
            </div>
            <Button
              variant="secondary"
              className="px-2.5 py-1 text-[11px]"
              onClick={() => setStops((prev) => [...prev, emptyStop()])}
            >
              + Add Stop
            </Button>
          </div>

          <div className="space-y-2">
            {stops.map((stop, idx) => (
              <div
                key={stop.id ?? `new-${idx}`}
                className="grid grid-cols-1 gap-2 rounded-lg p-2.5 crm-subtle sm:grid-cols-12 sm:items-center"
              >
                <div className="num-tabular font-semibold text-sub sm:col-span-1">#{idx + 1}</div>
                <div className="sm:col-span-5">
                  <input
                    className="crm-input w-full px-2.5 py-1.5 text-xs"
                    placeholder="Stop name"
                    value={stop.stop_name}
                    onChange={(e) => updateStop(idx, { stop_name: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="time"
                    aria-label={`Stop ${idx + 1} pickup time`}
                    className="crm-input w-full px-2 py-1.5 text-xs"
                    value={stop.pickup_time}
                    onChange={(e) => updateStop(idx, { pickup_time: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="time"
                    aria-label={`Stop ${idx + 1} drop-off time`}
                    className="crm-input w-full px-2 py-1.5 text-xs"
                    value={stop.dropoff_time}
                    onChange={(e) => updateStop(idx, { dropoff_time: e.target.value })}
                  />
                </div>
                <div className="flex items-center justify-end gap-1 sm:col-span-2">
                  <Button
                    variant="secondary"
                    className="px-2 py-1 text-[11px]"
                    disabled={idx === 0}
                    onClick={() => moveStop(idx, -1)}
                    aria-label="Move stop up"
                  >
                    Up
                  </Button>
                  <Button
                    variant="secondary"
                    className="px-2 py-1 text-[11px]"
                    disabled={idx === stops.length - 1}
                    onClick={() => moveStop(idx, 1)}
                    aria-label="Move stop down"
                  >
                    Down
                  </Button>
                  <Button
                    variant="secondary"
                    className="px-2 py-1 text-[11px]"
                    disabled={stops.length <= 1}
                    onClick={() => removeStop(idx)}
                    aria-label="Remove stop"
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}
