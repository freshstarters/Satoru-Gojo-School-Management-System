import { useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { useSchoolProfile } from '../../school/school-profile.ts'
import { isApiError } from '../../service/apiClient.ts'
import { topUpSmsWallet, type SmsWalletResponse } from '../../service/communications.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'

const PAYMENT_METHOD_OPTIONS = [
  { value: 'lonestar_mtn_momo', label: 'Lonestar MTN MoMo' },
  { value: 'orange_money', label: 'Orange Money Liberia' },
  { value: 'bank_deposit', label: 'Bank Deposit' },
  { value: 'cash', label: 'Cash' },
]

export function SmsWalletTopUpModal({
  open,
  currentBalanceLrd,
  senderId,
  onClose,
  onSuccess,
}: {
  open: boolean
  currentBalanceLrd?: number | null
  senderId?: string
  onClose: () => void
  onSuccess?: (wallet: SmsWalletResponse) => void
}) {
  const preferences = usePreferences()
  const profile = useSchoolProfile()
  const [amount, setAmount] = useState('5000')
  const [paymentMethod, setPaymentMethod] = useState('lonestar_mtn_momo')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const numericAmount = Number(amount) || 0

  async function submit() {
    if (numericAmount <= 0) {
      setError('Enter a top-up amount greater than zero.')
      return
    }
    if (!reference.trim()) {
      setError('Enter a payment or MoMo transaction reference.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const updated = await topUpSmsWallet({
        amount_lrd: numericAmount,
        payment_method: paymentMethod,
        reference: reference.trim(),
        note: note.trim(),
      })
      pushToast(`Added ${formatLrd(numericAmount)} to Parent SMS Wallet.`, 'success')
      setReference('')
      setNote('')
      onSuccess?.(updated)
      onClose()
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Unable to top up SMS wallet.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Top Up Parent SMS Wallet"
      subtitle={senderId ? `Approved Sender ID: ${senderId}` : 'Sender ID not configured'}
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
            onClick={() => void submit()}
          >
            {saving ? 'Recording...' : 'Add Credit'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        {currentBalanceLrd != null ? (
          <div className="crm-subtle flex items-center justify-between rounded-lg p-3">
            <span className="text-sub">Current Balance</span>
            <span className="num-tabular font-semibold text-main">{formatLrd(currentBalanceLrd)}</span>
          </div>
        ) : null}
        {error ? <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p> : null}
        <div>
          <label className="mb-1 block font-medium text-body" htmlFor="smsTopUpAmount">
            Amount (LRD)
          </label>
          <input
            id="smsTopUpAmount"
            type="number"
            min="1"
            step="100"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="crm-input num-tabular w-full px-3 py-2"
          />
          {preferences.showUsd && profile.lrdPerUsd != null && numericAmount > 0 ? (
            <p className="mt-1 num-tabular text-[11px] text-sub">
              {formatUsdEquivalent(numericAmount, profile.lrdPerUsd)}
            </p>
          ) : null}
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Payment Method</label>
          <Select
            ariaLabel="Payment method"
            value={paymentMethod}
            options={PAYMENT_METHOD_OPTIONS}
            onChange={setPaymentMethod}
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body" htmlFor="smsTopUpRef">
            Transaction Reference
          </label>
          <input
            id="smsTopUpRef"
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g., MOMO-992841 or SLIP-204"
            className="crm-input w-full px-3 py-2"
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body" htmlFor="smsTopUpNote">
            Note (Optional)
          </label>
          <input
            id="smsTopUpNote"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Monthly PTA SMS bundle"
            className="crm-input w-full px-3 py-2"
          />
        </div>
      </div>
    </Modal>
  )
}
