import { useEffect, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Checkbox } from '../Checkbox.tsx'
import { DateTimePicker } from '../DateTimePicker.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  createClinicVisit,
  updateClinicVisit,
  type ClinicDisposition,
  type ClinicNotificationSummary,
  type ClinicVisitRecord,
} from '../../service/clinic.ts'
import { fetchStudents, fetchWelfare, type StudentRecord, type WelfareRecord } from '../../service/students.ts'
import { monroviaDateParts, todayInMonrovia } from '../../utils/datetime.ts'
import { DISPOSITION_OPTIONS } from './clinicBadges.ts'

function currentMonroviaWallTime(): string {
  const parts = monroviaDateParts()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${todayInMonrovia()}T${pad(parts.hour)}:${pad(parts.minute)}`
}

function isoToWallTime(iso: string): string {
  if (!iso) return currentMonroviaWallTime()
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return currentMonroviaWallTime()
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Monrovia',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const map = new Map<string, string>()
  for (const part of formatter.formatToParts(dt)) {
    map.set(part.type, part.value)
  }
  const hour = map.get('hour') === '24' ? '00' : map.get('hour') ?? '09'
  return `${map.get('year')}-${map.get('month')}-${map.get('day')}T${hour}:${map.get('minute') ?? '00'}`
}

function notificationToastText(summary: ClinicNotificationSummary): {
  text: string
  tone: 'success' | 'warn' | 'info'
} {
  if (summary.guardians_count === 0) {
    return {
      text: 'Visit saved. No active guardians linked for alert dispatch.',
      tone: 'warn',
    }
  }
  if (summary.sent > 0 && summary.failed === 0 && summary.unconfigured === 0) {
    return {
      text: `Visit saved and guardian alert sent (${summary.sent} delivered).`,
      tone: 'success',
    }
  }
  if (summary.sent > 0) {
    return {
      text: `Visit saved. ${summary.sent} alert(s) sent; ${summary.failed + summary.unconfigured} failed/unconfigured.`,
      tone: 'warn',
    }
  }
  if (summary.unconfigured > 0 && summary.failed === 0) {
    return {
      text: 'Visit saved. Guardian alert provider is not configured (no message sent).',
      tone: 'warn',
    }
  }
  if (summary.attempted === 0 && summary.skipped_no_consent > 0) {
    return {
      text: 'Visit saved. Guardian has not opted in to SMS/email alerts.',
      tone: 'info',
    }
  }
  return {
    text: 'Visit saved, but guardian alert could not be delivered.',
    tone: 'warn',
  }
}

export function LogClinicVisitModal({
  open,
  preselectedStudent,
  editingVisit,
  onClose,
  onSaved,
}: {
  open: boolean
  preselectedStudent?: {
    id: string
    full_name: string
    student_code: string
    campus_name?: string
    classroom_name?: string | null
  } | null
  editingVisit?: ClinicVisitRecord | null
  onClose: () => void
  onSaved: (visit: ClinicVisitRecord) => void
}) {
  const isEditing = Boolean(editingVisit)
  const isLocked = Boolean(editingVisit || preselectedStudent)
  const lockedStudent = editingVisit
    ? {
        id: editingVisit.student_id,
        full_name: editingVisit.student_name,
        student_code: editingVisit.student_code,
        campus_name: editingVisit.campus_name,
        classroom_name: editingVisit.classroom_name,
      }
    : preselectedStudent ?? null

  const [studentQuery, setStudentQuery] = useState('')
  const [studentOptions, setStudentOptions] = useState<StudentRecord[]>([])
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [selectedStudentId, setSelectedStudentId] = useState(lockedStudent?.id ?? '')
  const [selectedStudentLabel, setSelectedStudentLabel] = useState(
    lockedStudent
      ? `${lockedStudent.full_name} (${lockedStudent.student_code})`
      : '',
  )

  const [welfareState, setWelfareState] = useState<{
    studentId: string
    record: WelfareRecord | null
    error: string
  } | null>(null)
  const welfareLoading =
    open && Boolean(selectedStudentId) && welfareState?.studentId !== selectedStudentId
  const welfare =
    selectedStudentId && welfareState?.studentId === selectedStudentId
      ? welfareState.record
      : null
  const welfareError =
    selectedStudentId && welfareState?.studentId === selectedStudentId
      ? welfareState.error
      : ''

  const [visitedAt, setVisitedAt] = useState(
    editingVisit ? isoToWallTime(editingVisit.visited_at) : currentMonroviaWallTime(),
  )
  const [complaint, setComplaint] = useState(editingVisit?.complaint ?? '')
  const [vitalNotes, setVitalNotes] = useState(editingVisit?.vital_notes ?? '')
  const [treatment, setTreatment] = useState(editingVisit?.treatment ?? '')
  const [disposition, setDisposition] = useState<ClinicDisposition>(
    editingVisit?.disposition ?? 'RETURNED_TO_CLASS',
  )
  const [guardianNotified, setGuardianNotified] = useState(
    editingVisit?.guardian_notified ?? false,
  )
  const [sendGuardianAlert, setSendGuardianAlert] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || isLocked) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      setStudentsLoading(true)
      void fetchStudents({
        q: studentQuery.trim() || undefined,
        page: 1,
        page_size: 20,
      })
        .then((res) => {
          if (!cancelled) setStudentOptions(res.results)
        })
        .catch(() => {
          if (!cancelled) setStudentOptions([])
        })
        .finally(() => {
          if (!cancelled) setStudentsLoading(false)
        })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, isLocked, studentQuery])

  useEffect(() => {
    if (!open || !selectedStudentId) return
    let cancelled = false
    void fetchWelfare(selectedStudentId)
      .then((res) => {
        if (!cancelled) setWelfareState({ studentId: selectedStudentId, record: res, error: '' })
      })
      .catch((err) => {
        if (!cancelled) {
          setWelfareState({
            studentId: selectedStudentId,
            record: null,
            error: isApiError(err) ? err.detail : 'Unable to load student welfare alerts.',
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [open, selectedStudentId])

  const hasAllergy = Boolean(welfare?.allergies?.trim())
  const hasBloodGroup = Boolean(welfare?.blood_group?.trim())
  const hasMedicalNotes = Boolean(welfare?.medical_notes?.trim())

  async function handleSubmit() {
    setError('')
    if (!selectedStudentId) {
      setError('Select a student before saving.')
      return
    }
    if (!complaint.trim()) {
      setError('Enter the chief complaint.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        student_id: selectedStudentId,
        visited_at: visitedAt ? `${visitedAt}:00+00:00` : undefined,
        complaint: complaint.trim(),
        vital_notes: vitalNotes.trim(),
        treatment: treatment.trim(),
        disposition,
        guardian_notified: guardianNotified,
        send_guardian_alert: sendGuardianAlert,
      }
      const saved = isEditing && editingVisit
        ? await updateClinicVisit(editingVisit.id, payload)
        : await createClinicVisit(payload)

      if (saved.notification) {
        const notice = notificationToastText(saved.notification)
        pushToast(notice.text, notice.tone)
      } else {
        pushToast(isEditing ? 'Clinic visit updated.' : 'Clinic visit logged.', 'success')
      }
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(
        fieldText(err, 'complaint') ||
          fieldText(err, 'disposition') ||
          fieldText(err, 'student_id') ||
          (isApiError(err) ? err.detail : 'Could not save clinic visit.'),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={isEditing ? 'Edit Clinic Visit' : 'Log Clinic Visit'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="px-3 py-1.5 text-xs"
            disabled={saving}
            onClick={() => void handleSubmit()}
          >
            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Visit'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        {lockedStudent ? (
          <div className="crm-subtle rounded-lg p-2.5">
            <div className="text-[11px] uppercase text-sub">Student</div>
            <div className="mt-0.5 font-semibold text-main">
              {lockedStudent.full_name}{' '}
              <span className="num-tabular font-normal text-sub">
                ({lockedStudent.student_code})
              </span>
            </div>
            {(lockedStudent.classroom_name || lockedStudent.campus_name) ? (
              <div className="text-[11px] text-sub">
                {[lockedStudent.classroom_name, lockedStudent.campus_name]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2">
            <div>
              <label className="mb-1 block font-medium text-body">Search Student</label>
              <input
                type="search"
                className="crm-input w-full px-3 py-2 text-xs"
                value={studentQuery}
                onChange={(event) => setStudentQuery(event.target.value)}
                placeholder="Type student name or ID..."
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-body">Select Student</label>
              <Select
                ariaLabel="Select student for clinic visit"
                value={selectedStudentId}
                onChange={(value) => {
                  setSelectedStudentId(value)
                  const match = studentOptions.find((row) => row.id === value)
                  setSelectedStudentLabel(
                    match ? `${match.full_name} (${match.student_code})` : '',
                  )
                }}
                options={[
                  {
                    value: '',
                    label: studentsLoading ? 'Searching students...' : 'Choose a student',
                  },
                  ...(selectedStudentId &&
                  !studentOptions.some((row) => row.id === selectedStudentId)
                    ? [{ value: selectedStudentId, label: selectedStudentLabel || 'Selected student' }]
                    : []),
                  ...studentOptions.map((row) => ({
                    value: row.id,
                    label: `${row.full_name} (${row.student_code}) · ${row.classroom_name || row.campus_name}`,
                  })),
                ]}
              />
            </div>
          </div>
        )}

        {selectedStudentId ? (
          welfareLoading ? (
            <div className="crm-subtle rounded-lg p-2.5 text-[11px] text-sub">
              Checking student welfare alerts...
            </div>
          ) : welfareError ? (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-main">
              {welfareError}
            </div>
          ) : hasAllergy ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/50 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                  Medical Safety Alert
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="danger">
                    Blood Group: {hasBloodGroup ? welfare?.blood_group : 'Not recorded'}
                  </Badge>
                  {welfare?.emergency_contact ? (
                    <Badge tone="neutral">Emergency: {welfare.emergency_contact}</Badge>
                  ) : null}
                </div>
              </div>
              <div className="mt-1.5 font-medium">
                Allergies: {welfare?.allergies}
              </div>
              {hasMedicalNotes ? (
                <div className="mt-1 text-[11px] opacity-90">
                  Medical Notes: {welfare?.medical_notes}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="crm-subtle rounded-lg p-2.5 text-[11px] text-body">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-main">Welfare Summary:</span>
                <Badge tone="info">
                  Blood Group: {hasBloodGroup ? welfare?.blood_group : 'Not recorded'}
                </Badge>
                <span className="text-sub">No allergies recorded</span>
              </div>
              {hasMedicalNotes ? (
                <div className="mt-1 text-sub">Medical Notes: {welfare?.medical_notes}</div>
              ) : null}
            </div>
          )
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium text-body">Disposition</label>
            <Select
              ariaLabel="Clinic visit disposition"
              value={disposition}
              onChange={(value) => setDisposition(value as ClinicDisposition)}
              options={DISPOSITION_OPTIONS}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Visit Date &amp; Time</label>
            <DateTimePicker
              ariaLabel="Clinic visit date and time"
              value={visitedAt}
              onChange={setVisitedAt}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block font-medium text-body">Chief Complaint</label>
          <textarea
            className="crm-input w-full p-2.5 text-xs"
            rows={2}
            value={complaint}
            onChange={(event) => setComplaint(event.target.value)}
            placeholder="e.g. Fever, headache, scraped knee, dizziness..."
          />
        </div>

        <div>
          <label className="mb-1 block font-medium text-body">Vital Notes (optional)</label>
          <input
            className="crm-input w-full px-3 py-2 text-xs"
            value={vitalNotes}
            onChange={(event) => setVitalNotes(event.target.value)}
            placeholder="e.g. Temp 38.2C, Pulse 88 bpm, BP 110/70"
          />
        </div>

        <div>
          <label className="mb-1 block font-medium text-body">Treatment / Care Provided</label>
          <textarea
            className="crm-input w-full p-2.5 text-xs"
            rows={2}
            value={treatment}
            onChange={(event) => setTreatment(event.target.value)}
            placeholder="First aid, rest observation, medication, referral details..."
          />
        </div>

        <div className="space-y-2 rounded-lg border crm-border p-3">
          <Checkbox
            checked={guardianNotified}
            onChange={setGuardianNotified}
            label="Guardian notified (phone call or in-person confirmation)"
          />
          <Checkbox
            checked={sendGuardianAlert}
            onChange={setSendGuardianAlert}
            label="Send SMS & Email alert to linked active guardians (respects consent settings)"
          />
          <p className="text-[11px] text-sub">
            Alerts only dispatch through configured SMS/email providers to guardians who have opted
            in. Guardian notified is set automatically only when delivery succeeds or is checked
            above.
          </p>
        </div>

        {error ? <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p> : null}
      </div>
    </Modal>
  )
}
