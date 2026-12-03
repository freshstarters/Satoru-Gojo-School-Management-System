import { useEffect, useState } from 'react'
import { Button } from '../Button.tsx'
import { FieldErrors } from '../EmptyState.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  createFeeSchedule,
  updateFeeSchedule,
  type FeeScheduleRecord,
  type OtherFeeItem,
} from '../../service/finance.ts'
import type { CampusRecord } from '../../service/settings.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'

export type DivisionOption = {
  id: string
  name: string
}

export function FeeScheduleModal({
  open,
  schedule,
  academicYearId,
  campuses,
  divisions,
  activeFxRate,
  onClose,
  onSaved,
}: {
  open: boolean
  schedule: FeeScheduleRecord | null
  academicYearId: string
  campuses: CampusRecord[]
  divisions: DivisionOption[]
  activeFxRate: number
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = schedule !== null
  const [campusId, setCampusId] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [session, setSession] = useState<'morning' | 'evening'>('morning')
  const [tuition, setTuition] = useState('0')
  const [registration, setRegistration] = useState('0')
  const [uniformBooks, setUniformBooks] = useState('0')
  const [waecExam, setWaecExam] = useState('0')
  const [ptaActivity, setPtaActivity] = useState('0')
  const [labIct, setLabIct] = useState('0')
  const [medical, setMedical] = useState('0')
  const [otherFees, setOtherFees] = useState<OtherFeeItem[]>([])
  const [isActive, setIsActive] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    if (schedule) {
      setCampusId(schedule.campus_id)
      setDivisionId(schedule.division_id)
      setSession(schedule.session)
      setTuition(String(schedule.tuition_lrd))
      setRegistration(String(schedule.registration_id_lrd))
      setUniformBooks(String(schedule.uniform_books_lrd))
      setWaecExam(String(schedule.waec_exam_lrd))
      setPtaActivity(String(schedule.pta_activity_lrd))
      setLabIct(String(schedule.lab_ict_lrd))
      setMedical(String(schedule.medical_lrd))
      setOtherFees(schedule.other_fees.map((o) => ({ ...o })))
      setIsActive(schedule.is_active)
    } else {
      setCampusId(campuses[0]?.id ?? '')
      setDivisionId(divisions[0]?.id ?? '')
      setSession('morning')
      setTuition('95000')
      setRegistration('10000')
      setUniformBooks('15000')
      setWaecExam('0')
      setPtaActivity('5000')
      setLabIct('4500')
      setMedical('3000')
      setOtherFees([])
      setIsActive(true)
    }
    setError('')
  }, [open, schedule, campuses, divisions])

  const totalLrd =
    (Number(tuition) || 0) +
    (Number(registration) || 0) +
    (Number(uniformBooks) || 0) +
    (Number(waecExam) || 0) +
    (Number(ptaActivity) || 0) +
    (Number(labIct) || 0) +
    (Number(medical) || 0) +
    otherFees.reduce((sum, item) => sum + (Number(item.amount_lrd) || 0), 0)

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const cleanOther = otherFees
        .filter((o) => o.label.trim())
        .map((o) => ({ label: o.label.trim(), amount_lrd: String(Number(o.amount_lrd) || 0) }))
      if (isEdit && schedule) {
        await updateFeeSchedule(schedule.id, {
          tuition_lrd: tuition,
          registration_id_lrd: registration,
          uniform_books_lrd: uniformBooks,
          waec_exam_lrd: waecExam,
          pta_activity_lrd: ptaActivity,
          lab_ict_lrd: labIct,
          medical_lrd: medical,
          other_fees: cleanOther,
          is_active: isActive,
        })
        pushToast('Updated fee schedule.', 'success')
      } else {
        await createFeeSchedule({
          academic_year_id: academicYearId || undefined,
          campus_id: campusId,
          division_id: divisionId,
          session,
          tuition_lrd: tuition,
          registration_id_lrd: registration,
          uniform_books_lrd: uniformBooks,
          waec_exam_lrd: waecExam,
          pta_activity_lrd: ptaActivity,
          lab_ict_lrd: labIct,
          medical_lrd: medical,
          other_fees: cleanOther,
          is_active: isActive,
        })
        pushToast('Created fee schedule.', 'success')
      }
      onSaved()
      onClose()
    } catch (caught) {
      setError(
        fieldText(caught, 'session') ||
          fieldText(caught, 'other_fees') ||
          (isApiError(caught) ? caught.detail : 'Could not save fee schedule.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={isEdit ? `Edit ${schedule.division_name} (${schedule.session_label}) Schedule` : 'Add Fee Schedule'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-4 py-1.5 text-xs" disabled={busy} onClick={() => void submit()}>
            {busy ? 'Saving...' : isEdit ? 'Save Schedule' : 'Create Schedule'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block font-medium text-body">Campus</span>
            <Select
              ariaLabel="Schedule campus"
              value={campusId}
              disabled={isEdit}
              onChange={setCampusId}
              options={campuses.map((c) => ({ value: c.id, label: c.name }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium text-body">Division</span>
            <Select
              ariaLabel="Schedule division"
              value={divisionId}
              disabled={isEdit}
              onChange={setDivisionId}
              options={divisions.map((d) => ({ value: d.id, label: d.name }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium text-body">Session</span>
            <Select
              ariaLabel="Schedule session"
              value={session}
              disabled={isEdit}
              onChange={(value) => setSession(value as 'morning' | 'evening')}
              options={[
                { value: 'morning', label: 'Morning' },
                { value: 'evening', label: 'Evening' },
              ]}
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <AmountInput label="Tuition (LRD)" value={tuition} onChange={setTuition} />
          <AmountInput label="Registration & ID (LRD)" value={registration} onChange={setRegistration} />
          <AmountInput label="Uniform & Books (LRD)" value={uniformBooks} onChange={setUniformBooks} />
          <AmountInput label="WAEC / Exam Fee (LRD)" value={waecExam} onChange={setWaecExam} />
          <AmountInput label="PTA / Activity Fee (LRD)" value={ptaActivity} onChange={setPtaActivity} />
          <AmountInput label="Science Lab & ICT (LRD)" value={labIct} onChange={setLabIct} />
          <AmountInput label="Medical / First-Aid (LRD)" value={medical} onChange={setMedical} />
        </div>

        <div className="space-y-2 border-t crm-border pt-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-body">Custom Fee Lines</span>
            <Button
              variant="secondary"
              className="px-2.5 py-1 text-[11px]"
              onClick={() => setOtherFees((curr) => [...curr, { label: '', amount_lrd: '0' }])}
            >
              + Add custom line
            </Button>
          </div>
          {otherFees.map((item, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_110px_auto] gap-2 items-center">
              <input
                className="crm-input px-2.5 py-1.5"
                placeholder="Fee label (e.g. Graduation)"
                value={item.label}
                onChange={(event) =>
                  setOtherFees((curr) =>
                    curr.map((row, i) => (i === idx ? { ...row, label: event.target.value } : row)),
                  )
                }
              />
              <input
                type="number"
                min="0"
                step="0.01"
                className="crm-input num-tabular px-2.5 py-1.5"
                value={item.amount_lrd}
                onChange={(event) =>
                  setOtherFees((curr) =>
                    curr.map((row, i) =>
                      i === idx ? { ...row, amount_lrd: event.target.value } : row,
                    ),
                  )
                }
              />
              <Button
                variant="secondary"
                className="px-2 py-1 text-[11px]"
                onClick={() => setOtherFees((curr) => curr.filter((_, i) => i !== idx))}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>

        <label className="crm-switch justify-between p-2.5 text-xs">
          <span className="font-medium text-main">Active schedule for invoicing</span>
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              className="crm-switch-input"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            <span aria-hidden="true" className="crm-switch-track">
              <span className="crm-switch-thumb" />
            </span>
          </span>
        </label>

        <div className="rounded-lg p-3 crm-subtle flex items-center justify-between">
          <span className="font-medium text-body">Annual Schedule Total</span>
          <span className="num-tabular font-bold text-main">
            {formatLrd(totalLrd)} {formatUsdEquivalent(totalLrd, activeFxRate)}
          </span>
        </div>

        {error ? <FieldErrors messages={[error]} /> : null}
      </div>
    </Modal>
  )
}

function AmountInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium text-body">{label}</span>
      <input
        type="number"
        min="0"
        step="0.01"
        className="crm-input num-tabular w-full px-3 py-1.5"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}
