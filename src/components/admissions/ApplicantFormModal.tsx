import { useEffect, useState } from 'react'
import { Button } from '../Button.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { createApplicant, type AdmissionGender, type AdmissionStage } from '../../service/admissions.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import type { CampusRecord, GradeLevel } from '../../service/settings.ts'

const INITIAL_STAGES: { value: AdmissionStage; label: string }[] = [
  { value: 'inquiry', label: 'Inquiry' },
  { value: 'application', label: 'Application Submitted' },
  { value: 'placement_test', label: 'Placement Test' },
  { value: 'accepted', label: 'Accepted' },
]

export function ApplicantFormModal({
  open,
  campuses,
  grades,
  onClose,
  onCreated,
}: {
  open: boolean
  campuses: CampusRecord[]
  grades: GradeLevel[]
  onClose: () => void
  onCreated: () => void
}) {
  const [fullName, setFullName] = useState('')
  const [dob, setDob] = useState('2015-05-15')
  const [gender, setGender] = useState<AdmissionGender>('female')
  const [campusId, setCampusId] = useState('')
  const [gradeId, setGradeId] = useState('')
  const [stage, setStage] = useState<AdmissionStage>('inquiry')
  const [guardianName, setGuardianName] = useState('')
  const [guardianPhone, setGuardianPhone] = useState('')
  const [previousSchool, setPreviousSchool] = useState('')
  const [score, setScore] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    if (!open) return
    setFullName('')
    setDob('2015-05-15')
    setGender('female')
    const defaultCampus = campuses[0]?.id ?? ''
    setCampusId(defaultCampus)
    const served = campuses.find((c) => c.id === defaultCampus)?.grades_served
    setGradeId((served && served.length > 0 ? served[0]?.id : grades[0]?.id) ?? '')
    setStage('inquiry')
    setGuardianName('')
    setGuardianPhone('')
    setPreviousSchool('')
    setScore('')
    setNotes('')
    setError(null)
  }, [open, campuses, grades])

  const activeCampus = campuses.find((c) => c.id === campusId)
  const gradeOptions =
    activeCampus && activeCampus.grades_served.length > 0 ? activeCampus.grades_served : grades

  function handleCampusChange(nextCampusId: string) {
    setCampusId(nextCampusId)
    const nextCampus = campuses.find((c) => c.id === nextCampusId)
    const nextGrades =
      nextCampus && nextCampus.grades_served.length > 0 ? nextCampus.grades_served : grades
    if (nextGrades.length > 0 && !nextGrades.some((g) => g.id === gradeId)) {
      setGradeId(nextGrades[0].id)
    }
  }

  async function handleSubmit() {
    setSaving(true)
    setError(null)
    try {
      const created = await createApplicant({
        full_name: fullName.trim(),
        date_of_birth: dob,
        gender,
        target_campus_id: campusId,
        target_grade_id: gradeId,
        stage,
        guardian_name: guardianName.trim(),
        guardian_phone: guardianPhone.trim(),
        previous_school: previousSchool.trim(),
        placement_test_score: score.trim() === '' ? null : Number(score),
        notes: notes.trim(),
      })
      pushToast(`Added applicant ${created.full_name}.`, 'success')
      onCreated()
      onClose()
    } catch (err) {
      setError(err)
      if (isApiError(err) && err.detail && Object.keys(err.fields).length === 0) {
        pushToast(err.detail, 'danger')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title="New Admissions Applicant"
      subtitle="Capture prospective Nursery–Grade 12 student and guardian contact details."
      onClose={onClose}
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" className="px-4 py-1.5 text-xs" onClick={handleSubmit} disabled={saving}>
            {saving ? 'Adding...' : 'Add Applicant'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div>
          <label className="mb-1 block font-medium text-body">Prospective Student Name</label>
          <input
            className="crm-input w-full px-3 py-2"
            placeholder="e.g. Samuel Wreh"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          {fieldText(error, 'full_name') ? (
            <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">{fieldText(error, 'full_name')}</p>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Date of Birth</label>
            <DatePicker value={dob} onChange={setDob} ariaLabel="Date of Birth" />
            {fieldText(error, 'date_of_birth') ? (
              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                {fieldText(error, 'date_of_birth')}
              </p>
            ) : null}
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Gender</label>
            <Select
              ariaLabel="Gender"
              value={gender}
              onChange={(v) => setGender(v as AdmissionGender)}
              options={[
                { value: 'female', label: 'Female' },
                { value: 'male', label: 'Male' },
              ]}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Target Campus</label>
            <Select
              ariaLabel="Target Campus"
              value={campusId}
              onChange={handleCampusChange}
              options={campuses.map((c) => ({ value: c.id, label: c.name }))}
            />
            {fieldText(error, 'target_campus_id') ? (
              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                {fieldText(error, 'target_campus_id')}
              </p>
            ) : null}
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Applying Grade</label>
            <Select
              ariaLabel="Applying Grade"
              value={gradeId}
              onChange={setGradeId}
              options={gradeOptions.map((g) => ({ value: g.id, label: g.name }))}
            />
            {fieldText(error, 'target_grade_id') ? (
              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                {fieldText(error, 'target_grade_id')}
              </p>
            ) : null}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Guardian Name</label>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="e.g. Martha Wreh"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
            />
            {fieldText(error, 'guardian_name') ? (
              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                {fieldText(error, 'guardian_name')}
              </p>
            ) : null}
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Guardian Phone (+231)</label>
            <input
              className="crm-input w-full px-3 py-2 num-tabular"
              placeholder="+231 77 555 0144"
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
            />
            {fieldText(error, 'guardian_phone') ? (
              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                {fieldText(error, 'guardian_phone')}
              </p>
            ) : null}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Initial Stage</label>
            <Select
              ariaLabel="Initial Stage"
              value={stage}
              onChange={(v) => setStage(v as AdmissionStage)}
              options={INITIAL_STAGES}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Placement Score (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              className="crm-input w-full px-3 py-2 num-tabular"
              placeholder="Optional"
              value={score}
              onChange={(e) => setScore(e.target.value)}
            />
            {fieldText(error, 'placement_test_score') ? (
              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                {fieldText(error, 'placement_test_score')}
              </p>
            ) : null}
          </div>
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Previous School</label>
          <input
            className="crm-input w-full px-3 py-2"
            placeholder="e.g. Sinkor Community School"
            value={previousSchool}
            onChange={(e) => setPreviousSchool(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Notes</label>
          <textarea
            rows={2}
            className="crm-input w-full px-3 py-2"
            placeholder="Entrance interview or document notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  )
}
