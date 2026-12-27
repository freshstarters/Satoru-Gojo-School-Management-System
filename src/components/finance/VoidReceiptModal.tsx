import { useState } from 'react'
import { Button } from '../Button.tsx'
import { FieldErrors } from '../EmptyState.tsx'
import { Modal } from '../Modal.tsx'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import { voidPaymentReceipt, type PaymentReceiptRecord } from '../../service/finance.ts'
import { formatLrd } from '../../utils/money.ts'

export function VoidReceiptModal(props: {
  open: boolean
  receipt: PaymentReceiptRecord | null
  onClose: () => void
  onVoided: (receipt: PaymentReceiptRecord) => void
}) {
  if (!props.open || !props.receipt) return null
  return (
    <VoidReceiptModalContent
      key={props.receipt.id}
      open={props.open}
      receipt={props.receipt}
      onClose={props.onClose}
      onVoided={props.onVoided}
    />
  )
}

function VoidReceiptModalContent({
  open,
  receipt,
  onClose,
  onVoided,
}: {
  open: boolean
  receipt: PaymentReceiptRecord
  onClose: () => void
  onVoided: (receipt: PaymentReceiptRecord) => void
}) {
  const { isOnline } = useNetworkStatus()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!receipt || !isOnline) return
    setBusy(true)
    setError('')
    try {
      const updated = await voidPaymentReceipt(receipt.id, reason.trim())
      pushToast(`Voided receipt ${receipt.receipt_number}.`, 'info')
      onVoided(updated)
      onClose()
    } catch (caught) {
      setError(
        fieldText(caught, 'reason') ||
          (isApiError(caught) ? caught.detail : 'Could not void receipt.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={`Void receipt ${receipt.receipt_number}?`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="px-4 py-1.5 text-xs"
            disabled={busy || !reason.trim() || !isOnline}
            onClick={() => void submit()}
          >
            {busy ? 'Voiding...' : 'Void receipt'}
          </Button>
        </>
      }
    >
      {!isOnline ? (
        <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-main">
          Voiding a payment receipt requires an active online connection. Reconnect before voiding this receipt.
        </div>
      ) : null}
      <div className="space-y-3 text-xs">
        <div className="rounded-lg p-3 crm-subtle space-y-1">
          <div className="font-semibold text-main">{receipt.student_name}</div>
          <div className="num-tabular text-sub">
            Reverses {formatLrd(receipt.settled_amount_lrd ?? 0)} from {receipt.invoice_number},
            re-evaluates Exam Clearance, and logs a high-priority Audit event.
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block font-medium text-body">Mandatory Void Reason</span>
          <textarea
            rows={3}
            className="crm-input w-full px-3 py-2"
            placeholder="e.g. Duplicate MoMo entry or reversed bank deposit"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
        {error ? <FieldErrors messages={[error]} /> : null}
      </div>
    </Modal>
  )
}
