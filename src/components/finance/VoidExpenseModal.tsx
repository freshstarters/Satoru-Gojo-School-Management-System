import { useState } from 'react'
import { Button } from '../Button.tsx'
import { FieldErrors } from '../EmptyState.tsx'
import { Modal } from '../Modal.tsx'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import { voidExpense, type ExpenseEntryRecord } from '../../service/cashbook.ts'
import { formatLrd } from '../../utils/money.ts'

export function VoidExpenseModal(props: {
  open: boolean
  expense: ExpenseEntryRecord | null
  onClose: () => void
  onVoided: (entry: ExpenseEntryRecord) => void
}) {
  if (!props.open || !props.expense) return null
  return (
    <VoidExpenseModalContent
      key={props.expense.id}
      open={props.open}
      expense={props.expense}
      onClose={props.onClose}
      onVoided={props.onVoided}
    />
  )
}

function VoidExpenseModalContent({
  open,
  expense,
  onClose,
  onVoided,
}: {
  open: boolean
  expense: ExpenseEntryRecord
  onClose: () => void
  onVoided: (entry: ExpenseEntryRecord) => void
}) {
  const { isOnline } = useNetworkStatus()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!isOnline) return
    setBusy(true)
    setError('')
    try {
      const updated = await voidExpense(expense.id, reason.trim())
      pushToast(`Voided expense to ${expense.payee}.`, 'info')
      onVoided(updated)
      onClose()
    } catch (caught) {
      setError(
        fieldText(caught, 'reason') ||
          (isApiError(caught) ? caught.detail : 'Could not void expense.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Void cashbook expense?"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="px-4 py-1.5 text-xs"
            loading={busy}
            disabled={!reason.trim() || !isOnline}
            onClick={() => void submit()}
          >
            Void expense
          </Button>
        </>
      }
    >
      {!isOnline ? (
        <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-main">
          Voiding a cashbook expense requires an active online connection. Reconnect before voiding.
        </div>
      ) : null}
      <div className="space-y-3 text-xs">
        <div className="rounded-lg p-3 crm-subtle space-y-1">
          <div className="font-semibold text-main">{expense.payee}</div>
          <div className="text-body">{expense.description}</div>
          <div className="num-tabular text-sub">
            Marks {formatLrd(expense.settled_amount_lrd)} ({expense.category_label}) as VOIDED,
            removes it from Cash-Out totals, preserves the row, and logs a high-priority Audit event.
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block font-medium text-body">Mandatory Void Reason</span>
          <textarea
            rows={3}
            className="crm-input w-full px-3 py-2"
            placeholder="e.g. Duplicate fuel voucher or cancelled supplier order"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
        {error ? <FieldErrors messages={[error]} /> : null}
      </div>
    </Modal>
  )
}
