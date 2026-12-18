import { useState } from 'react'
import { Button } from '../Button.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { FieldErrors } from '../EmptyState.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { generateBatchInvoices } from '../../service/finance.ts'
import type { CampusRecord } from '../../service/settings.ts'

export function BatchInvoiceModal(props: {
  open: boolean
  academicYearId: string
  academicYearLabel: string
  campuses: CampusRecord[]
  onClose: () => void
  onCompleted: () => void
}) {
  if (!props.open) return null
  return <BatchInvoiceModalContent {...props} />
}

function BatchInvoiceModalContent({
  open,
  academicYearId,
  academicYearLabel,
  campuses,
  onClose,
  onCompleted,
}: {
  open: boolean
  academicYearId: string
  academicYearLabel: string
  campuses: CampusRecord[]
  onClose: () => void
  onCompleted: () => void
}) {
  const [campusId, setCampusId] = useState('')
  const [session, setSession] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const result = await generateBatchInvoices({
        academic_year_id: academicYearId || undefined,
        campus_id: campusId || undefined,
        session: session || undefined,
        due_date: dueDate || null,
      })
      pushToast(
        `Generated ${result.created} invoices (${result.skipped_existing} already invoiced, ${result.skipped_no_schedule} missing schedule).`,
        'success',
      )
      onCompleted()
      onClose()
    } catch (caught) {
      setError(isApiError(caught) ? caught.detail : 'Could not generate batch invoices.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Generate Batch Invoices"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-4 py-1.5 text-xs" disabled={busy} onClick={() => void submit()}>
            {busy ? 'Generating...' : 'Generate Invoices'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <p className="text-sub">
          Creates itemized invoices for active and newly promoted students in{' '}
          <strong className="text-main">{academicYearLabel}</strong> using each classroom&apos;s
          active Morning or Evening Fee Schedule. Students with an existing active invoice are
          skipped.
        </p>
        <label className="block">
          <span className="mb-1 block font-medium text-body">Campus Scope</span>
          <Select
            ariaLabel="Campus scope"
            value={campusId}
            onChange={setCampusId}
            options={[
              { value: '', label: 'All Campuses' },
              ...campuses.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium text-body">Session Scope</span>
          <Select
            ariaLabel="Session scope"
            value={session}
            onChange={setSession}
            options={[
              { value: '', label: 'Morning & Evening' },
              { value: 'morning', label: 'Morning Only' },
              { value: 'evening', label: 'Evening Only' },
            ]}
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium text-body">Due Date (optional)</span>
          <DatePicker value={dueDate} onChange={setDueDate} ariaLabel="Invoice due date" />
        </label>
        {error ? <FieldErrors messages={[error]} /> : null}
      </div>
    </Modal>
  )
}
