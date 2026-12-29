import { useEffect, useState } from 'react'
import { isApiError } from '../../service/apiClient.ts'
import {
  fetchChildTimetable,
  type PortalChildTimetable,
} from '../../service/parentPortal.ts'
import { Card } from '../Card.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'

const DAYS = [
  { day: 1, label: 'Monday' },
  { day: 2, label: 'Tuesday' },
  { day: 3, label: 'Wednesday' },
  { day: 4, label: 'Thursday' },
  { day: 5, label: 'Friday' },
]

export function ParentTimetableTab({ studentId }: { studentId: string }) {
  const [data, setData] = useState<PortalChildTimetable | null>(null)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const loading = loadedId !== studentId

  useEffect(() => {
    let cancelled = false
    void fetchChildTimetable(studentId)
      .then((res) => {
        if (!cancelled) {
          setError('')
          setData(res)
          setLoadedId(studentId)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load timetable.')
          setLoadedId(studentId)
        }
      })
    return () => {
      cancelled = true
    }
  }, [studentId])

  if (loading) {
    return <LoadingState variant="card" label="Loading weekly timetable..." />
  }
  if (error) {
    return <ErrorState>{error}</ErrorState>
  }
  if (!data || data.slots.length === 0) {
    return <EmptyState>No timetable slots are scheduled for this classroom yet.</EmptyState>
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs">
        <div>
          <span className="font-semibold text-main">
            {data.classroom_name || 'Classroom Timetable'}
          </span>
          {data.session ? (
            <span className="ml-2 capitalize text-sub">({data.session} session)</span>
          ) : null}
        </div>
        <span className="text-[11px] text-sub">6-Period Weekly Schedule</span>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        {DAYS.map(({ day, label }) => {
          const daySlots = data.slots
            .filter((s) => s.day_of_week === day)
            .sort((a, b) => a.period_number - b.period_number)
          return (
            <Card key={day} className="space-y-2.5 p-3.5">
              <div className="border-b crm-border pb-2 text-xs font-semibold text-main">
                {label}
              </div>
              {daySlots.length === 0 ? (
                <p className="text-[11px] text-sub">No periods scheduled.</p>
              ) : (
                <div className="space-y-2">
                  {daySlots.map((slot) => (
                    <div key={slot.id} className="crm-subtle rounded-lg p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-1 text-[11px] text-sub">
                        <span>{slot.period_label}</span>
                        <span className="num-tabular">{slot.time_range}</span>
                      </div>
                      <div className="mt-1 font-semibold text-main">{slot.subject_name}</div>
                      <div className="text-[11px] text-sub">{slot.teacher_name}</div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
