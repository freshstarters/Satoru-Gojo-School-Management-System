import { useMemo, useState } from 'react'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { useSchoolProfile } from '../../school/school-profile.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  updateWaecCandidate,
  type WaecCandidate,
  type WaecCandidateUpdatePayload,
  type WaecFeeStatus,
  type WaecPermissions,
} from '../../service/waec.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { feeBadge, readinessBadge } from './waecBadges.ts'

const FEE_OPTIONS = [
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'unpaid', label: 'Unpaid' },
]

export function WaecCandidateModal({
  candidate,
  subjects,
  permissions,
  passThreshold,
  onClose,
  onSaved,
  onOpenStudent,
}: {
  candidate: WaecCandidate | null
  subjects: string[]
  permissions: WaecPermissions
  passThreshold: number
  onClose: () => void
  onSaved: (updated: WaecCandidate) => void
  onOpenStudent: (studentId: string) => void
}) {
  if (!candidate) return null
  return (
    <WaecCandidateModalBody
      key={candidate.id}
      candidate={candidate}
      subjects={subjects}
      permissions={permissions}
      passThreshold={passThreshold}
      onClose={onClose}
      onSaved={onSaved}
      onOpenStudent={onOpenStudent}
    />
  )
}

function WaecCandidateModalBody({
  candidate,
  subjects,
  permissions,
  passThreshold,
  onClose,
  onSaved,
  onOpenStudent,
}: {
  candidate: WaecCandidate
  subjects: string[]
  permissions: WaecPermissions
  passThreshold: number
  onClose: () => void
  onSaved: (updated: WaecCandidate) => void
  onOpenStudent: (studentId: string) => void
}) {
  const preferences = usePreferences()
  const profile = useSchoolProfile()

  const [candidateNumber, setCandidateNumber] = useState(candidate.candidate_number)
  const [mockAvg, setMockAvg] = useState(candidate.mock_avg == null ? '' : String(candidate.mock_avg))
  const [labComplete, setLabComplete] = useState(candidate.lab_practical_complete)
  const [docsComplete, setDocsComplete] = useState(candidate.documents_complete)
  const [missingDocLabel, setMissingDocLabel] = useState(candidate.missing_document_label)
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(candidate.registered_subjects)
  const [feeStatus, setFeeStatus] = useState<WaecFeeStatus>(candidate.exam_fee_status)
  const [notes, setNotes] = useState(candidate.notes)
  const [busy, setBusy] = useState(false)

  const catalogSubjects = useMemo(() => {
    const merged = new Set(subjects)
    for (const name of selectedSubjects) merged.add(name)
    return Array.from(merged)
  }, [subjects, selectedSubjects])

  const badge = readinessBadge(candidate.readiness_status)
  const fee = feeBadge(candidate.exam_fee_status)
  const canSave = permissions.can_edit_academic || permissions.can_edit_fee

  function toggleSubject(name: string) {
    if (!permissions.can_edit_academic) return
    setSelectedSubjects((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    )
  }

  async function handleSave() {
    if (!candidate || !canSave) return
    const payload: WaecCandidateUpdatePayload = {}
    if (permissions.can_edit_academic) {
      payload.candidate_number = candidateNumber.trim()
      payload.mock_avg = mockAvg.trim() === '' ? null : Number(mockAvg.trim())
      payload.lab_practical_complete = labComplete
      payload.documents_complete = docsComplete
      payload.missing_document_label = docsComplete ? '' : missingDocLabel.trim()
      payload.registered_subjects = selectedSubjects
      payload.notes = notes.trim()
    }
    if (permissions.can_edit_fee) {
      payload.exam_fee_status = feeStatus
    }
    setBusy(true)
    try {
      const updated = await updateWaecCandidate(candidate.id, payload)
      pushToast('WAEC candidate updated.', 'success')
      onSaved(updated)
      onClose()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not update WAEC candidate.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={Boolean(candidate)}
      maxWidthClass="max-w-2xl"
      title={candidate.student_name}
      subtitle={`${candidate.student_code} · ${candidate.classroom_name || 'Unassigned'} · ${candidate.campus_name} · ${candidate.exam_level_label}`}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            onClick={() => {
              onClose()
              onOpenStudent(candidate.student_id)
            }}
          >
            View Student Profile
          </Button>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            {canSave ? 'Cancel' : 'Close'}
          </Button>
          {canSave ? (
            <Button
              className="px-3 py-1.5 text-xs"
              disabled={busy}
              onClick={() => void handleSave()}
            >
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="crm-subtle rounded-lg p-3">
            <div className="text-[11px] text-sub">Overall Readiness</div>
            <div className="mt-1">
              <Badge tone={badge.tone}>{badge.label}</Badge>
            </div>
          </div>
          {candidate.gradebook_yearly_avg != null ? (
            <div className="crm-subtle rounded-lg p-3">
              <div className="text-[11px] text-sub">Gradebook Yearly Avg</div>
              <div className="num-tabular mt-1 text-sm font-semibold text-main">
                {candidate.gradebook_yearly_avg.toFixed(2)}%
              </div>
            </div>
          ) : null}
          {permissions.can_see_finance && candidate.balance_lrd != null ? (
            <div className="crm-subtle rounded-lg p-3">
              <div className="text-[11px] text-sub">Current Invoice Balance</div>
              <div className="num-tabular mt-1 text-sm font-semibold text-main">
                {formatLrd(candidate.balance_lrd)}
              </div>
              {preferences.showUsd && profile.lrdPerUsd != null ? (
                <div className="num-tabular text-[11px] text-sub">
                  {formatUsdEquivalent(candidate.balance_lrd, profile.lrdPerUsd)}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium text-body">WAEC Candidate Number</label>
            {permissions.can_edit_academic ? (
              <input
                type="text"
                className="crm-input w-full px-3 py-2 text-xs num-tabular"
                placeholder="e.g. WASSCE-LR-26-0411"
                value={candidateNumber}
                onChange={(e) => setCandidateNumber(e.target.value)}
              />
            ) : (
              <p className="num-tabular text-main">{candidate.candidate_number || 'Pending'}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block font-medium text-body">
              Mock Exam Average (Pass &ge; {passThreshold}%)
            </label>
            {permissions.can_edit_academic ? (
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                className="crm-input w-full px-3 py-2 text-xs num-tabular"
                placeholder="0.0 – 100.0"
                value={mockAvg}
                onChange={(e) => setMockAvg(e.target.value)}
              />
            ) : (
              <p className="num-tabular text-main">
                {candidate.mock_avg == null ? '—' : `${candidate.mock_avg.toFixed(1)}%`}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border crm-border p-3">
            <div className="font-medium text-body">Practical Lab Completion</div>
            {!candidate.lab_required ? (
              <p className="mt-1 text-[11px] text-sub">
                N/A for Grade 9 LJHSCE (written examination track).
              </p>
            ) : permissions.can_edit_academic ? (
              <label className="crm-checkbox mt-2 text-xs text-main">
                <input
                  type="checkbox"
                  className="crm-checkbox-input"
                  checked={labComplete}
                  onChange={(e) => setLabComplete(e.target.checked)}
                />
                <span aria-hidden="true" className="crm-checkbox-box" />
                <span className="crm-checkbox-label">WASSCE practical labs verified</span>
              </label>
            ) : (
              <div className="mt-1">
                <Badge tone={candidate.lab_practical_complete ? 'success' : 'warn'}>
                  {candidate.lab_practical_complete ? 'Complete' : 'Pending'}
                </Badge>
              </div>
            )}
          </div>

          <div className="rounded-lg border crm-border p-3">
            <div className="font-medium text-body">WAEC Exam Fee Status</div>
            {permissions.can_edit_fee ? (
              <div className="mt-2">
                <Select
                  ariaLabel="WAEC Exam Fee Status"
                  value={feeStatus}
                  onChange={(value) => setFeeStatus(value as WaecFeeStatus)}
                  options={FEE_OPTIONS}
                />
              </div>
            ) : (
              <div className="mt-1">
                <Badge tone={fee.tone}>{fee.label}</Badge>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-lg border crm-border p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-body">Registration Documents</span>
            {permissions.can_edit_academic ? (
              <label className="crm-checkbox text-xs text-main">
                <input
                  type="checkbox"
                  className="crm-checkbox-input"
                  checked={docsComplete}
                  onChange={(e) => setDocsComplete(e.target.checked)}
                />
                <span aria-hidden="true" className="crm-checkbox-box" />
                <span className="crm-checkbox-label">All required documents submitted</span>
              </label>
            ) : (
              <Badge tone={candidate.documents_complete ? 'success' : 'warn'}>
                {candidate.documents_complete ? 'Complete' : 'Missing'}
              </Badge>
            )}
          </div>
          {!docsComplete ? (
            permissions.can_edit_academic ? (
              <input
                type="text"
                className="crm-input w-full px-3 py-1.5 text-xs"
                placeholder="Missing document label (e.g. Birth certificate, Passport photo)"
                value={missingDocLabel}
                onChange={(e) => setMissingDocLabel(e.target.value)}
              />
            ) : (
              <p className="text-sub">
                Missing: {candidate.missing_document_label || 'Required registration documents'}
              </p>
            )
          ) : null}
        </div>

        <div className="rounded-lg border crm-border p-3">
          <div className="mb-2 font-medium text-body">
            Registered Subjects ({selectedSubjects.length})
          </div>
          {permissions.can_edit_academic ? (
            <div className="flex flex-wrap gap-1.5">
              {catalogSubjects.map((name) => {
                const active = selectedSubjects.includes(name)
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleSubject(name)}
                    className={`rounded-md border px-2 py-1 text-[11px] transition ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] font-medium text-[var(--brand-text)]'
                        : 'crm-border text-sub hover:text-main'
                    }`}
                  >
                    {name}
                  </button>
                )
              })}
            </div>
          ) : selectedSubjects.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {selectedSubjects.map((name) => (
                <Badge key={name} tone="neutral">
                  {name}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sub">No registered subjects listed.</p>
          )}
        </div>

        <div>
          <label className="mb-1 block font-medium text-body">Notes</label>
          {permissions.can_edit_academic ? (
            <textarea
              rows={2}
              className="crm-input w-full px-3 py-2 text-xs"
              placeholder="Academic readiness or registration notes…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          ) : (
            <p className="text-sub">{candidate.notes || '—'}</p>
          )}
        </div>
      </div>
    </Modal>
  )
}
