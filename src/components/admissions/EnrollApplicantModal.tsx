import { useState } from 'react'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { useSchoolProfile } from '../../school/school-profile.ts'
import { enrollApplicant, type AdmissionApplicantDetail } from '../../service/admissions.ts'
import { isApiError } from '../../service/apiClient.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'

const RELATIONSHIPS = [
  { value: 'guardian', label: 'Guardian' },
  { value: 'mother', label: 'Mother' },
  { value: 'father', label: 'Father' },
  { value: 'uncle', label: 'Uncle' },
  { value: 'aunt', label: 'Aunt' },
  { value: 'other', label: 'Other' },
]

export function EnrollApplicantModal(props: {
  open: boolean
  applicant: AdmissionApplicantDetail | null
  onClose: () => void
  onEnrolled: (updated: AdmissionApplicantDetail) => void
}) {
  if (!props.open || !props.applicant) return null
  return (
    <EnrollApplicantModalContent
      key={props.applicant.id}
      open={props.open}
      applicant={props.applicant}
      onClose={props.onClose}
      onEnrolled={props.onEnrolled}
    />
  )
}

function EnrollApplicantModalContent({
  open,
  applicant,
  onClose,
  onEnrolled,
}: {
  open: boolean
  applicant: AdmissionApplicantDetail
  onClose: () => void
  onEnrolled: (updated: AdmissionApplicantDetail) => void
}) {
  const preferences = usePreferences()
  const profile = useSchoolProfile()
  const firstAvailable =
    applicant.classrooms.find((c) => !c.is_full) ?? applicant.classrooms[0]
  const [classroomId, setClassroomId] = useState(firstAvailable?.id ?? '')
  const [relationship, setRelationship] = useState('guardian')
  const [guardianMode, setGuardianMode] = useState<'link' | 'create'>(
    applicant.matched_guardian ? 'link' : 'create',
  )
  const [tuitionLrd, setTuitionLrd] = useState(String(applicant.default_fees.tuition_lrd))
  const [registrationLrd, setRegistrationLrd] = useState(
    String(applicant.default_fees.registration_id_lrd),
  )
  const [submitting, setSubmitting] = useState(false)
  const [errorText, setErrorText] = useState('')

  const needsAcceptShortcut = applicant.stage !== 'accepted'
  const selectedClassroom = applicant.classrooms.find((c) => c.id === classroomId)
  const noClassrooms = applicant.classrooms.length === 0
  const tuitionNum = Number(tuitionLrd) || 0
  const regNum = Number(registrationLrd) || 0
  const totalLrd = Math.max(0, tuitionNum + regNum)

  async function handleConfirm() {
    if (!applicant) return
    setSubmitting(true)
    setErrorText('')
    try {
      const updated = await enrollApplicant(applicant.id, {
        classroom_id: classroomId || undefined,
        guardian_id:
          guardianMode === 'link' && applicant.matched_guardian
            ? applicant.matched_guardian.id
            : undefined,
        create_new_guardian: guardianMode === 'create',
        relationship,
        tuition_lrd: tuitionNum,
        registration_id_lrd: regNum,
        accept_and_enroll: needsAcceptShortcut,
      })
      const code = updated.enrollment_summary?.student_code ?? 'new student'
      pushToast(`Enrolled ${updated.full_name} as ${code} and generated LRD invoice.`, 'success')
      onEnrolled(updated)
      onClose()
    } catch (err) {
      const message = isApiError(err) ? err.detail : 'Could not enroll applicant.'
      setErrorText(message)
      pushToast(message, 'danger')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={needsAcceptShortcut ? 'Accept & Enroll Applicant' : 'Enroll Applicant'}
      subtitle={`${applicant.full_name} · ${applicant.target_campus_name} · ${applicant.target_grade_name}`}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="px-4 py-1.5 text-xs"
            onClick={handleConfirm}
            disabled={submitting || noClassrooms}
          >
            {submitting
              ? 'Enrolling...'
              : needsAcceptShortcut
                ? 'Accept & Enroll'
                : 'Confirm Enrollment'}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5 text-xs">
        {needsAcceptShortcut ? (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200">
            This applicant is currently in <strong>{applicant.stage_label}</strong>. Confirming will
            mark them <strong>Accepted</strong> and immediately complete enrollment.
          </div>
        ) : null}

        {noClassrooms ? (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">
            No classroom exists for {applicant.target_grade_name} at {applicant.target_campus_name} in
            the active academic year. Create a classroom section first before enrolling.
          </div>
        ) : (
          <div>
            <label className="mb-1 block font-medium text-body">Target Classroom</label>
            <Select
              ariaLabel="Target Classroom"
              value={classroomId}
              onChange={setClassroomId}
              options={applicant.classrooms.map((c) => ({
                value: c.id,
                label: `${c.display_name} · ${c.session_label} (${c.enrolled_count}/${c.capacity})`,
              }))}
            />
            {selectedClassroom?.is_full ? (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                This classroom is at capacity ({selectedClassroom.enrolled_count}/
                {selectedClassroom.capacity}). You can still proceed as Principal/Registrar.
              </p>
            ) : null}
          </div>
        )}

        <div className="crm-subtle space-y-2 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="font-medium text-main">Guardian Record</span>
            <span className="num-tabular text-[11px] text-sub">{applicant.guardian_phone}</span>
          </div>
          {applicant.matched_guardian ? (
            <div className="space-y-2">
              <p className="text-[11px] text-body">
                Existing family found: <strong>{applicant.matched_guardian.full_name}</strong> (
                {applicant.matched_guardian.children_count} linked student
                {applicant.matched_guardian.children_count === 1 ? '' : 's'}).
              </p>
              <div className="flex gap-2">
                <Button
                  variant={guardianMode === 'link' ? 'primary' : 'secondary'}
                  className="px-2.5 py-1 text-[11px]"
                  onClick={() => setGuardianMode('link')}
                >
                  Link Existing Guardian
                </Button>
                <Button
                  variant={guardianMode === 'create' ? 'primary' : 'secondary'}
                  className="px-2.5 py-1 text-[11px]"
                  onClick={() => setGuardianMode('create')}
                >
                  Create New Record
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-sub">
              A new guardian profile will be created for <strong>{applicant.guardian_name}</strong>.
            </p>
          )}
          <div>
            <label className="mb-1 block font-medium text-body">Relationship to Student</label>
            <Select
              ariaLabel="Guardian Relationship"
              value={relationship}
              onChange={setRelationship}
              options={RELATIONSHIPS}
            />
          </div>
        </div>

        <div className="crm-subtle space-y-2 rounded-lg p-3">
          <div className="font-medium text-main">Initial Annual Fee Invoice (LRD)</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] text-sub">
                {applicant.target_division_name || 'Division'} Tuition
              </label>
              <input
                type="number"
                min="0"
                step="500"
                className="crm-input w-full px-2.5 py-1.5 num-tabular"
                value={tuitionLrd}
                onChange={(e) => setTuitionLrd(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-sub">Registration &amp; ID</label>
              <input
                type="number"
                min="0"
                step="500"
                className="crm-input w-full px-2.5 py-1.5 num-tabular"
                value={registrationLrd}
                onChange={(e) => setRegistrationLrd(e.target.value)}
              />
            </div>
          </div>
          <div className="flex items-center justify-between border-t crm-border pt-2">
            <span className="font-medium text-body">Total Initial Invoice</span>
            <div className="text-right">
              <div className="num-tabular font-semibold text-main">{formatLrd(totalLrd)}</div>
              {preferences.showUsd && profile.lrdPerUsd ? (
                <div className="num-tabular text-[11px] text-sub">
                  {formatUsdEquivalent(totalLrd, profile.lrdPerUsd)}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {errorText ? <p className="text-[11px] text-rose-600 dark:text-rose-400">{errorText}</p> : null}
      </div>
    </Modal>
  )
}
