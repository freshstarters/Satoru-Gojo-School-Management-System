import { useState } from 'react'
import { Button } from '../Button.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { FieldErrors } from '../EmptyState.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  recordPayment,
  type PaymentReceiptRecord,
  type StudentInvoiceRecord,
} from '../../service/finance.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'

const METHOD_OPTIONS = [
  { value: 'lonestar_mtn_momo', label: 'Lonestar Cell MTN MoMo' },
  { value: 'orange_money', label: 'Orange Money Liberia' },
  { value: 'bank_deposit', label: 'Bank Deposit Slip' },
  { value: 'cash', label: 'Campus Cash Desk' },
]

export function RecordPaymentModal(props: {
  open: boolean
  invoice: StudentInvoiceRecord | null
  activeFxRate: number
  onClose: () => void
  onRecorded: (receipt: PaymentReceiptRecord) => void
}) {
  if (!props.open || !props.invoice) return null
  return (
    <RecordPaymentModalContent
      key={props.invoice.id}
      open={props.open}
      invoice={props.invoice}
      activeFxRate={props.activeFxRate}
      onClose={props.onClose}
      onRecorded={props.onRecorded}
    />
  )
}

function RecordPaymentModalContent({
  open,
  invoice,
  activeFxRate,
  onClose,
  onRecorded,
}: {
  open: boolean
  invoice: StudentInvoiceRecord
  activeFxRate: number
  onClose: () => void
  onRecorded: (receipt: PaymentReceiptRecord) => void
}) {
  const [currency, setCurrency] = useState<'LRD' | 'USD'>('LRD')
  const [amount, setAmount] = useState(
    invoice.balance_lrd != null && invoice.balance_lrd > 0 ? String(invoice.balance_lrd) : '',
  )
  const [fxOverride, setFxOverride] = useState(String(activeFxRate || 192))
  const [method, setMethod] = useState<'cash' | 'bank_deposit' | 'lonestar_mtn_momo' | 'orange_money'>('lonestar_mtn_momo')
  const [bankName, setBankName] = useState('')
  const [reference, setReference] = useState('')
  const [paidDate, setPaidDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const { isOnline } = useNetworkStatus()
  const [allowOverpayment, setAllowOverpayment] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isMomoMethod = method === 'lonestar_mtn_momo' || method === 'orange_money'
  const blockedOffline = !isOnline && isMomoMethod

  const numericAmount = Number(amount)
  const effectiveFx = Number(fxOverride) > 0 ? Number(fxOverride) : activeFxRate || 192
  const settledLrd =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? currency === 'USD'
        ? Math.round(numericAmount * effectiveFx * 100) / 100
        : Math.round(numericAmount * 100) / 100
      : 0
  const remainingBalance = invoice.balance_lrd ?? 0
  const exceedsBalance = settledLrd > remainingBalance + 0.001

  async function submit() {
    if (!invoice) return
    setBusy(true)
    setError('')
    try {
      const receipt = await recordPayment({
        invoice_id: invoice.id,
        method,
        bank_name: method === 'bank_deposit' ? bankName.trim() : '',
        reference_number: method === 'cash' ? '' : reference.trim(),
        tendered_currency: currency,
        tendered_amount: amount,
        fx_rate_lrd_per_usd: currency === 'USD' ? effectiveFx : undefined,
        allow_overpayment: allowOverpayment,
        paid_at: paidDate,
        notes: notes.trim(),
      })
      pushToast(
        `Recorded ${receipt.tendered_currency} ${Number(receipt.tendered_amount).toLocaleString()} (${formatLrd(receipt.settled_amount_lrd ?? 0)}) · ${receipt.receipt_number}`,
        'success',
      )
      onRecorded(receipt)
      onClose()
    } catch (caught) {
      setError(
        fieldText(caught, 'tendered_amount') ||
          fieldText(caught, 'reference_number') ||
          fieldText(caught, 'bank_name') ||
          (isApiError(caught) ? caught.detail : 'Could not record payment.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Record Tuition Payment"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="px-4 py-1.5 text-xs"
            disabled={busy || blockedOffline || !amount || Number(amount) <= 0}
            onClick={() => void submit()}
          >
            {busy ? 'Saving...' : `Save ${currency} Receipt`}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5 text-xs">
        {blockedOffline ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-main">
            Live Mobile Money collections require an active online connection. Switch to Cash or Bank Deposit to queue offline, or reconnect.
          </div>
        ) : !isOnline ? (
          <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-main">
            Offline mode: Cash and Bank Deposit payments are queued securely with an Idempotency-Key and will receive an official receipt number when synced.
          </div>
        ) : null}
        <div className="rounded-lg p-3 crm-subtle space-y-1">
          <div className="font-semibold text-main">
            {invoice.invoice_number} — {invoice.student_name}
          </div>
          <div className="num-tabular text-sub">
            Balance Due: {formatLrd(remainingBalance)}{' '}
            <span className="text-[11px]">{formatUsdEquivalent(remainingBalance, activeFxRate)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="font-medium text-body">Tendered Currency</span>
          <div className="subtab-bar" role="tablist">
            <button
              type="button"
              className={`subtab ${currency === 'LRD' ? 'is-active' : ''}`}
              onClick={() => setCurrency('LRD')}
            >
              LRD
            </button>
            <button
              type="button"
              className={`subtab ${currency === 'USD' ? 'is-active' : ''}`}
              onClick={() => setCurrency('USD')}
            >
              USD
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block font-medium text-body">Amount ({currency})</span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              className="crm-input num-tabular w-full px-3 py-2"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          {currency === 'USD' ? (
            <label className="block">
              <span className="mb-1 block font-medium text-body">FX Rate (LRD per 1 USD)</span>
              <input
                type="number"
                min="1"
                step="0.01"
                className="crm-input num-tabular w-full px-3 py-2"
                value={fxOverride}
                onChange={(event) => setFxOverride(event.target.value)}
              />
            </label>
          ) : (
            <label className="block">
              <span className="mb-1 block font-medium text-body">Payment Date</span>
              <DatePicker value={paidDate} onChange={setPaidDate} ariaLabel="Payment date" />
            </label>
          )}
        </div>

        {currency === 'USD' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end">
            <div className="rounded-lg p-2.5 crm-subtle">
              <div className="text-[11px] text-sub">Settled LRD Ledger Snapshot</div>
              <div className="num-tabular text-sm font-bold text-main">
                {formatLrd(settledLrd)}
              </div>
              <div className="num-tabular text-[11px] text-sub">
                Locked at 1 USD = {effectiveFx.toFixed(2)} LRD
              </div>
            </div>
            <label className="block">
              <span className="mb-1 block font-medium text-body">Payment Date</span>
              <DatePicker value={paidDate} onChange={setPaidDate} ariaLabel="Payment date" />
            </label>
          </div>
        ) : null}

        <label className="block">
          <span className="mb-1 block font-medium text-body">Payment Method</span>
          <Select
            ariaLabel="Payment method"
            value={method}
            onChange={(value) =>
              setMethod(value as 'cash' | 'bank_deposit' | 'lonestar_mtn_momo' | 'orange_money')
            }
            options={METHOD_OPTIONS}
          />
        </label>

        {method === 'bank_deposit' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-medium text-body">Bank Name</span>
              <input
                className="crm-input w-full px-3 py-2"
                placeholder="e.g. LBDI, Ecobank Liberia"
                value={bankName}
                onChange={(event) => setBankName(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-medium text-body">Deposit Slip Number</span>
              <input
                className="crm-input num-tabular w-full px-3 py-2"
                placeholder="e.g. SLIP-2026-441"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </label>
          </div>
        ) : null}

        {method === 'lonestar_mtn_momo' || method === 'orange_money' ? (
          <label className="block">
            <span className="mb-1 block font-medium text-body">Mobile Money Transaction ID</span>
            <input
              className="crm-input num-tabular w-full px-3 py-2"
              placeholder="e.g. MOMO-9928371"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
        ) : null}

        <label className="block">
          <span className="mb-1 block font-medium text-body">Notes (optional)</span>
          <input
            className="crm-input w-full px-3 py-2"
            placeholder="Installment or payer note"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>

        {exceedsBalance ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-amber-900 space-y-2">
            <p className="num-tabular font-medium">
              {formatLrd(settledLrd)} exceeds remaining balance of {formatLrd(remainingBalance)}.
            </p>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowOverpayment}
                onChange={(event) => setAllowOverpayment(event.target.checked)}
              />
              <span>Record excess as student account credit</span>
            </label>
          </div>
        ) : null}

        {error ? <FieldErrors messages={[error]} /> : null}
      </div>
    </Modal>
  )
}
