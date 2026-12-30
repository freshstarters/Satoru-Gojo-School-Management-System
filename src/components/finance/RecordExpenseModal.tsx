import { useState } from 'react'
import { Button } from '../Button.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { FieldErrors } from '../EmptyState.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { Subtabs } from '../Subtabs.tsx'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  createExpense,
  type ExpenseCategory,
  type ExpenseEntryRecord,
  type ExpensePaymentMethod,
} from '../../service/cashbook.ts'
import type { CampusRecord } from '../../service/settings.ts'
import { todayInMonrovia } from '../../utils/datetime.ts'
import { formatLrd } from '../../utils/money.ts'

const MANUAL_CATEGORY_OPTIONS: { value: Exclude<ExpenseCategory, 'STAFF_PAYROLL'>; label: string }[] = [
  { value: 'UTILITIES_FUEL', label: 'Utilities & Generator Fuel' },
  { value: 'SUPPLIES_LAB', label: 'Supplies & Lab' },
  { value: 'MAINTENANCE', label: 'Maintenance & Repairs' },
  { value: 'TRANSPORT_FUEL', label: 'Transport & Fuel' },
  { value: 'ADMIN_MISC', label: 'Admin & Misc' },
]

const METHOD_OPTIONS: { value: Exclude<ExpensePaymentMethod, 'payroll_disbursement'>; label: string }[] = [
  { value: 'cash', label: 'Campus Cash Desk' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'lonestar_mtn_momo', label: 'Lonestar Cell MTN MoMo' },
  { value: 'orange_money', label: 'Orange Money Liberia' },
  { value: 'cheque', label: 'Cheque' },
]

export function RecordExpenseModal(props: {
  open: boolean
  academicYearId: string
  campuses: CampusRecord[]
  activeFxRate: number
  onClose: () => void
  onCreated: (entry: ExpenseEntryRecord) => void
}) {
  if (!props.open) return null
  return <RecordExpenseModalContent {...props} />
}

function RecordExpenseModalContent({
  open,
  academicYearId,
  campuses,
  activeFxRate,
  onClose,
  onCreated,
}: {
  open: boolean
  academicYearId: string
  campuses: CampusRecord[]
  activeFxRate: number
  onClose: () => void
  onCreated: (entry: ExpenseEntryRecord) => void
}) {
  const { isOnline } = useNetworkStatus()
  const [category, setCategory] = useState<Exclude<ExpenseCategory, 'STAFF_PAYROLL'>>('UTILITIES_FUEL')
  const [campusValue, setCampusValue] = useState<string>(campuses[0]?.id ?? 'schoolwide')
  const [expenseDate, setExpenseDate] = useState<string>(() => todayInMonrovia())
  const [payee, setPayee] = useState('')
  const [description, setDescription] = useState('')
  const [currency, setCurrency] = useState<'LRD' | 'USD'>('LRD')
  const [amount, setAmount] = useState('')
  const [fxOverride, setFxOverride] = useState(String(activeFxRate || 192))
  const [paymentMethod, setPaymentMethod] =
    useState<Exclude<ExpensePaymentMethod, 'payroll_disbursement'>>('cash')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const requiresRef = paymentMethod !== 'cash'
  const numericAmount = Number(amount)
  const effectiveFx = Number(fxOverride) > 0 ? Number(fxOverride) : activeFxRate || 192
  const settledLrd =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? currency === 'USD'
        ? Math.round(numericAmount * effectiveFx * 100) / 100
        : Math.round(numericAmount * 100) / 100
      : 0

  const campusOptions = [
    { value: 'schoolwide', label: 'School-wide (Central)' },
    ...campuses.map((c) => ({ value: c.id, label: c.name })),
  ]

  async function submit() {
    if (!isOnline) return
    setBusy(true)
    setError('')
    try {
      const entry = await createExpense({
        campus_id: campusValue === 'schoolwide' ? null : campusValue,
        academic_year_id: academicYearId || undefined,
        category,
        description: description.trim(),
        payee: payee.trim(),
        expense_date: expenseDate,
        tendered_currency: currency,
        tendered_amount: amount,
        fx_rate_lrd_per_usd: currency === 'USD' ? effectiveFx : undefined,
        payment_method: paymentMethod,
        reference_number: referenceNumber.trim(),
      })
      pushToast(
        `Recorded ${entry.category_label} (${formatLrd(entry.settled_amount_lrd)}) to ${entry.payee}.`,
        'success',
      )
      onCreated(entry)
      onClose()
    } catch (caught) {
      setError(
        fieldText(caught, 'fx_rate_lrd_per_usd') ||
          fieldText(caught, 'reference_number') ||
          fieldText(caught, 'tendered_amount') ||
          fieldText(caught, 'category') ||
          fieldText(caught, 'payee') ||
          fieldText(caught, 'description') ||
          fieldText(caught, 'expense_date') ||
          (isApiError(caught) ? caught.detail : 'Could not record expense.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Record Operational Expense"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="px-4 py-1.5 text-xs"
            loading={busy}
            disabled={
              !isOnline ||
              !payee.trim() ||
              !description.trim() ||
              !amount ||
              Number(amount) <= 0 ||
              (requiresRef && !referenceNumber.trim())
            }
            onClick={() => void submit()}
          >
            {`Record ${currency} Expense`}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5 text-xs">
        {!isOnline ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-main">
            Recording cashbook expenses requires an active online connection. Reconnect before saving.
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block font-medium text-body">Category</span>
            <Select
              ariaLabel="Expense category"
              value={category}
              onChange={(val) => setCategory(val as Exclude<ExpenseCategory, 'STAFF_PAYROLL'>)}
              options={MANUAL_CATEGORY_OPTIONS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium text-body">Campus</span>
            <Select
              ariaLabel="Expense campus"
              value={campusValue}
              onChange={setCampusValue}
              options={campusOptions}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block font-medium text-body">Vendor / Payee</span>
            <input
              className="crm-input w-full px-3 py-2"
              placeholder="e.g. TotalEnergies Liberia"
              value={payee}
              onChange={(event) => setPayee(event.target.value)}
              maxLength={160}
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium text-body">Expense Date</span>
            <DatePicker
              value={expenseDate}
              onChange={setExpenseDate}
              ariaLabel="Expense date"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block font-medium text-body">Description</span>
          <input
            className="crm-input w-full px-3 py-2"
            placeholder="e.g. Generator diesel fuel (100 gal) for afternoon session"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={255}
          />
        </label>

        <div className="flex items-center justify-between gap-3">
          <span className="font-medium text-body">Tendered Currency</span>
          <Subtabs
            tabs={[
              { id: 'LRD', label: 'LRD' },
              { id: 'USD', label: 'USD' },
            ]}
            value={currency}
            onChange={(val) => setCurrency(val as 'LRD' | 'USD')}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block font-medium text-body">Amount ({currency})</span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              className="crm-input num-tabular w-full px-3 py-2"
              placeholder="0.00"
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
              <span className="mb-1 block font-medium text-body">Payment Method</span>
              <Select
                ariaLabel="Expense payment method"
                value={paymentMethod}
                onChange={(val) =>
                  setPaymentMethod(val as Exclude<ExpensePaymentMethod, 'payroll_disbursement'>)
                }
                options={METHOD_OPTIONS}
              />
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
              <span className="mb-1 block font-medium text-body">Payment Method</span>
              <Select
                ariaLabel="Expense payment method"
                value={paymentMethod}
                onChange={(val) =>
                  setPaymentMethod(val as Exclude<ExpensePaymentMethod, 'payroll_disbursement'>)
                }
                options={METHOD_OPTIONS}
              />
            </label>
          </div>
        ) : null}

        <label className="block">
          <span className="mb-1 block font-medium text-body">
            Reference Number {requiresRef ? '(required)' : '(optional for cash)'}
          </span>
          <input
            className="crm-input num-tabular w-full px-3 py-2"
            placeholder={
              requiresRef ? 'Bank ref, MoMo TxID, or cheque number' : 'Petty cash voucher #'
            }
            value={referenceNumber}
            onChange={(event) => setReferenceNumber(event.target.value)}
            maxLength={80}
          />
        </label>

        <div className="text-[11px] text-sub">
          Entries are immutable once saved. Corrections require voiding with a mandatory reason and
          recording a new entry.
        </div>

        {error ? <FieldErrors messages={[error]} /> : null}
      </div>
    </Modal>
  )
}
