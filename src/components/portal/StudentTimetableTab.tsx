import { useState } from 'react'
import type { PortalChildTimetable } from '../../service/parentPortal.ts'
import { Card } from '../Card.tsx'
import { EmptyState } from '../EmptyState.tsx'

const DAYS = [
  { day: 1, label: 'Monday', short: 'Mon' },
  { day: 2, label: 'Tuesday', short: 'Tue' },
  { day: 3, label: 'Wednesday', short: 'Wed' },
  { day: 4, label: 'Thursday', short: 'Thu' },
  { day: 5, label: 'Friday', short: 'Fri' },
]

function defaultWeekday(): number {
  const jsDay = new Date().getDay()
  if (jsDay >= 1 && jsDay <= 5) return jsDay
  return 1
}

export function StudentTimetableTab({
  classroomName,
  session,
  slots,
}: {
  classroomName: string | null
  session: string | null
  slots: PortalChildTimetable['slots']
}) {
  const [selectedDay, setSelectedDay] = useState<number>(defaultWeekday)

  if (slots.length === 0) {
    return <EmptyState>No timetable slots are scheduled for your classroom yet.</EmptyState>
  }

  const activeDayMeta = DAYS.find((d) => d.day === selectedDay) ?? DAYS[0]
  const activeDaySlots = slots
    .filter((s) => s.day_of_week === activeDayMeta.day)
    .sort((a, b) => a.period_number - b.period_number)

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs">
        <div>
          <span className="font-semibold text-main">
            {classroomName || 'Classroom Timetable'}
          </span>
          {session ? (
            <span className="ml-2 capitalize text-sub">({session} session)</span>
          ) : null}
        </div>
        <span className="text-[11px] text-sub">Weekly 6-Period Schedule</span>
      </Card>

      {/* Mobile: day-selector pills showing one clean day column at a time */}
      <div className="space-y-3 md:hidden">
        <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="Weekday timetable">
          {DAYS.map(({ day, short }) => {
            const active = day === selectedDay
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDay(day)}
                className={`rounded-lg px-2 py-2 text-xs font-medium transition ${
                  active ? 'btn-primary shadow-sm' : 'btn-secondary'
                }`}
              >
                {short}
              </button>
            )
          })}
        </div>

        <Card className="space-y-2.5 p-3.5">
          <div className="border-b crm-border pb-2 text-xs font-semibold text-main">
            {activeDayMeta.label}
          </div>
          {activeDaySlots.length === 0 ? (
            <p className="text-xs text-sub">No periods scheduled for {activeDayMeta.label}.</p>
          ) : (
            <div className="space-y-2">
              {activeDaySlots.map((slot) => (
                <div key={slot.id} className="crm-subtle rounded-lg p-3 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-sub">
                    <span className="font-medium">{slot.period_label}</span>
                    <span className="num-tabular">{slot.time_range}</span>
                  </div>
                  <div className="mt-1 font-semibold text-main">{slot.subject_name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-sub">
                    <span>{slot.teacher_name}</span>
                    <span>{slot.room_label}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Desktop/Tablet: 5-column weekly grid */}
      <div className="hidden gap-3 md:grid md:grid-cols-2 lg:grid-cols-5">
        {DAYS.map(({ day, label }) => {
          const daySlots = slots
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
                      <div className="text-[10px] text-sub">{slot.room_label}</div>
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
