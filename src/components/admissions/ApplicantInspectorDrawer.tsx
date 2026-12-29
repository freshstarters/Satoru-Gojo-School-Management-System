import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { ConfirmDialog } from '../ConfirmDialog.tsx'
import { Drawer } from '../Drawer.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import {
  deleteApplicant,
  transitionApplicantStage,
  updateApplicant,
  type AdmissionApplicantDetail,
  type AdmissionStage,
} from '../../service/admissions.ts'
import { isApiError } from '../../service/apiClient.ts'
import { formatLrd } from '../../utils/money.ts'
import { stageTone } from './admissionsBadges.ts'
import { LoadingState } from '../LoadingState.tsx'

const STAGE_OPTIONS: { value: AdmissionStage; label: string }[] = [
  { value: 'inquiry', label: 'Inquiry' },
  { value: 'application', label: 'Application Submitted' },
  { value: 'placement_test', label: 'Placement Test' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'waitlisted', label: 'Waitlisted' },
  { value: 'declined', label: 'Declined' },
]

export function ApplicantInspectorDrawer(props: {
  open: boolean
  loading: boolean
  applicant: AdmissionApplicantDetail | null
  canWrite: boolean
  onClose: () => void
  onUpdated: (updated: AdmissionApplicantDetail) => void
  onDeleted: () => void
  onRequestEnroll: (applicant: AdmissionApplicantDetail) => void
}) {
  if (!props.open) return null
  return <ApplicantInspectorDrawerContent key={props.applicant?.id ?? 'loading'} {...props} />
}

function ApplicantInspectorDrawerContent({
  open,
  loading,
  applicant,
  canWrite,
  onClose,
  onUpdated,
  onDeleted,
  onRequestEnroll,
}: {
  open: boolean
  loading: boolean
  applicant: AdmissionApplicantDetail | null
  canWrite: boolean
  onClose: () => void
  onUpdated: (updated: AdmissionApplicantDetail) => void
  onDeleted: () => void
  onRequestEnroll: (applicant: AdmissionApplicantDetail) => void
}) {
  const navigate = useNavigate()
  const [score, setScore] = useState(
    applicant?.placement_test_score != null ? String(applicant.placement_test_score) : '',
  )
  const [notes, setNotes] = useState(applicant?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [removing, setRemoving] = useState(false)

  async function handleStageChange(nextStage: string) {
    if (!applicant || !canWrite) return
    setSaving(true)
    try {
      const updated = await transitionApplicantStage(applicant.id, {
        stage: nextStage as AdmissionStage,
      })
      pushToast(`Moved ${updated.full_name} to ${updated.stage_label}.`, 'success')
      onUpdated(updated)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not update stage.', 'danger')
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveEvaluation() {
    if (!applicant || !canWrite) return
    setSaving(true)
    try {
      const updated = await updateApplicant(applicant.id, {
        placement_test_score: score.trim() === '' ? null : Number(score),
        notes: notes.trim(),
      })
      pushToast(`Saved evaluation notes for ${updated.full_name}.`, 'success')
      onUpdated(updated)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not save evaluation.', 'danger')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!applicant || !canWrite) return
    setRemoving(true)
    try {
      await deleteApplicant(applicant.id)
      pushToast(`Removed ${applicant.full_name}.`, 'info')
      setConfirmRemove(false)
      onDeleted()
      onClose()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not remove applicant.', 'danger')
    } finally {
      setRemoving(false)
    }
  }

  const isEnrolled = applicant?.stage === 'enrolled'
  const isArchived = applicant?.stage === 'waitlisted' || applicant?.stage === 'declined'

  return (
    <>
      <Drawer open={open} title={applicant ? applicant.full_name : 'Applicant'} onClose={onClose}>
        {loading ? (
          <LoadingState variant="skeleton" rows={6} label="Loading applicant details..." />
        ) : !applicant ? (
          <p className="text-xs text-sub">Select an applicant to view details.</p>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="flex items-start justify-between border-b crm-border pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone={stageTone(applicant.stage)}>{applicant.stage_label}</Badge>
                  <span className="text-[11px] text-sub">{applicant.target_campus_name}</span>
                </div>
                <p className="mt-1.5 text-body">
                  {applicant.target_grade_name} · {applicant.gender_label} · DOB{' '}
                  <span className="num-tabular">{applicant.date_of_birth}</span>
                </p>
                {applicant.previous_school ? (
                  <p className="mt-0.5 text-[11px] text-sub">
                    Previous school: {applicant.previous_school}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="crm-subtle space-y-1 rounded-lg p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-sub">
                Guardian Contact
              </div>
              <div className="font-medium text-main">{applicant.guardian_name}</div>
              <div className="num-tabular text-body">{applicant.guardian_phone}</div>
              {applicant.matched_guardian && !isEnrolled ? (
                <div className="pt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                  Matches existing guardian: {applicant.matched_guardian.full_name}
                </div>
              ) : null}
            </div>

            {isEnrolled && applicant.enrollment_summary ? (
              <div className="crm-card space-y-2 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-main">Enrolled Student Record</span>
                  <span className="badge badge-success num-tabular">
                    {applicant.enrollment_summary.student_code}
                  </span>
                </div>
                <p className="text-body">
                  Assigned to {applicant.enrollment_summary.classroom_name ?? 'Unassigned'}
                </p>
                {applicant.enrollment_summary.invoice ? (
                  <p className="num-tabular text-[11px] text-sub">
                    Invoice {applicant.enrollment_summary.invoice.invoice_number} ·{' '}
                    {formatLrd(applicant.enrollment_summary.invoice.total_lrd)} (
                    {applicant.enrollment_summary.invoice.status})
                  </p>
                ) : null}
                <Button
                  variant="secondary"
                  className="w-full py-1.5 text-xs"
                  onClick={() => {
                    onClose()
                    navigate(`/students/${applicant.enrollment_summary?.student_id}`)
                  }}
                >
                  Open Student Profile
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block font-medium text-body">Pipeline Stage</label>
                  <Select
                    ariaLabel="Pipeline Stage"
                    value={applicant.stage}
                    onChange={handleStageChange}
                    disabled={!canWrite || saving}
                    options={STAGE_OPTIONS}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-medium text-body">
                    Placement Test Score (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    disabled={!canWrite || saving}
                    className="crm-input w-full px-3 py-2 num-tabular"
                    value={score}
                    onChange={(e) => setScore(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-medium text-body">Notes</label>
                  <textarea
                    rows={3}
                    disabled={!canWrite || saving}
                    className="crm-input w-full px-3 py-2"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                {canWrite ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      className="px-3 py-1.5 text-xs"
                      onClick={handleSaveEvaluation}
                      disabled={saving}
                    >
                      Save Score &amp; Notes
                    </Button>
                    {!isArchived ? (
                      <Button
                        variant="primary"
                        className="px-3 py-1.5 text-xs"
                        onClick={() => onRequestEnroll(applicant)}
                        disabled={saving}
                      >
                        {applicant.stage === 'accepted' ? 'Enroll Applicant' : 'Accept & Enroll'}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}

            {canWrite && !isEnrolled ? (
              <div className="flex justify-between border-t crm-border pt-3">
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400"
                  onClick={() => setConfirmRemove(true)}
                >
                  Remove Applicant
                </Button>
                <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
                  Close
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmRemove}
        title={applicant ? `Remove ${applicant.full_name}?` : 'Remove applicant?'}
        message="This will permanently delete this admissions application."
        confirmLabel="Remove"
        destructive
        busy={removing}
        onConfirm={handleDelete}
        onClose={() => setConfirmRemove(false)}
      />
    </>
  )
}
