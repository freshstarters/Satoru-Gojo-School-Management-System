import { usePreferences } from '../../hooks/usePreferences.ts'
import { useSchoolProfile } from '../../school/school-profile.ts'
import type { AnnouncementRecord, SmsWalletResponse } from '../../service/communications.ts'
import { formatLrd, formatUsdEquivalent } from '../../utils/money.ts'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'

export function PublishAnnouncementModal({
  announcement,
  wallet,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  announcement: AnnouncementRecord | null
  wallet: SmsWalletResponse | null
  busy: boolean
  error: string
  onClose: () => void
  onConfirm: () => void
}) {
  const preferences = usePreferences()
  const profile = useSchoolProfile()

  if (!announcement) return null

  const smsIncluded = announcement.channels.includes('SMS')
  const est = announcement.estimate
  const smsCost = est?.estimated_sms_cost_lrd ?? announcement.estimated_sms_cost_lrd
  const smsCount = est?.sms_recipients ?? announcement.estimated_sms_recipients
  const smsSegments = est?.sms_segments ?? announcement.estimated_sms_segments
  const insufficient =
    smsIncluded &&
    wallet != null &&
    wallet.sms_configured &&
    !wallet.allow_platform_credit_override &&
    smsCost > wallet.balance_lrd

  return (
    <Modal
      open={Boolean(announcement)}
      title="Publish & Dispatch Notice"
      subtitle={announcement.title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="px-3 py-1.5 text-xs"
            disabled={busy || insufficient}
            onClick={onConfirm}
          >
            {busy ? 'Publishing...' : 'Confirm & Publish'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="crm-subtle space-y-2 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-sub">Audience</span>
            <span className="font-medium text-main">{announcement.audience_label}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sub">Channels</span>
            <span className="font-medium text-main">{announcement.channels.join(', ')}</span>
          </div>
          {est ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sub">Email Recipients</span>
                <span className="num-tabular text-main">{est.email_recipients}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sub">SMS Recipients (Consented)</span>
                <span className="num-tabular text-main">
                  {smsCount} ({smsSegments} {smsSegments === 1 ? 'segment' : 'segments'})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sub">WhatsApp Recipients</span>
                <span className="num-tabular text-main">{est.whatsapp_recipients}</span>
              </div>
            </>
          ) : null}
        </div>

        {smsIncluded ? (
          <div className="crm-card space-y-1.5 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <span className="text-sub">Estimated SMS Cost</span>
              <span className="num-tabular font-semibold text-main">{formatLrd(smsCost)}</span>
            </div>
            {preferences.showUsd && profile.lrdPerUsd != null ? (
              <div className="flex justify-end">
                <span className="num-tabular text-[11px] text-sub">
                  {formatUsdEquivalent(smsCost, profile.lrdPerUsd)}
                </span>
              </div>
            ) : null}
            {wallet ? (
              <div className="flex items-center justify-between border-t crm-border pt-1.5">
                <span className="text-sub">Wallet Balance</span>
                <span className="num-tabular font-medium text-main">{formatLrd(wallet.balance_lrd)}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        {insufficient ? (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            Insufficient SMS Wallet balance. Top up your wallet before publishing this SMS notice.
          </p>
        ) : null}
        {error ? <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p> : null}
      </div>
    </Modal>
  )
}
