import { useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  replyToInquiry,
  updateInquiry,
  type ParentInquiryRecord,
  type ParentInquiryStatus,
} from '../../service/communications.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Drawer } from '../Drawer.tsx'
import { Select } from '../Select.tsx'

const STATUS_OPTIONS: { value: ParentInquiryStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_review', label: 'In Review' },
  { value: 'resolved', label: 'Resolved' },
]

function statusTone(status: ParentInquiryStatus): BadgeTone {
  switch (status) {
    case 'open':
      return 'warn'
    case 'in_review':
      return 'info'
    case 'resolved':
      return 'success'
    default:
      return 'neutral'
  }
}

export function ParentInquiryDrawer({
  inquiry,
  isStaff,
  onClose,
  onUpdated,
}: {
  inquiry: ParentInquiryRecord | null
  isStaff: boolean
  onClose: () => void
  onUpdated: (record: ParentInquiryRecord) => void
}) {
  const [replyBody, setReplyBody] = useState('')
  const [sending, setSending] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [error, setError] = useState('')

  async function changeStatus(nextStatus: string) {
    if (!inquiry) return
    setUpdatingStatus(true)
    setError('')
    try {
      const updated = await updateInquiry(inquiry.id, {
        status: nextStatus as ParentInquiryStatus,
      })
      onUpdated(updated)
      pushToast('Inquiry status updated.', 'success')
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Unable to update inquiry status.')
    } finally {
      setUpdatingStatus(false)
    }
  }

  async function sendReply() {
    if (!inquiry) return
    if (!replyBody.trim()) {
      setError('Enter a reply message.')
      return
    }
    setSending(true)
    setError('')
    try {
      const updated = await replyToInquiry(inquiry.id, replyBody.trim())
      setReplyBody('')
      onUpdated(updated)
      pushToast('Reply sent.', 'success')
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Unable to send reply.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Drawer
      open={Boolean(inquiry)}
      title={inquiry?.subject ?? 'Parent Inquiry'}
      onClose={onClose}
    >
      {inquiry ? (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone(inquiry.status)}>
              {inquiry.status_label || inquiry.status}
            </Badge>
            <Badge tone="neutral">{inquiry.category_label || inquiry.category}</Badge>
            {inquiry.student_name ? <Badge tone="indigo">{inquiry.student_name}</Badge> : null}
          </div>

          <div className="crm-card space-y-1.5 rounded-lg p-3">
            <div className="font-semibold text-main">{inquiry.guardian_name}</div>
            <div className="text-[11px] text-sub">
              {[inquiry.guardian_phone, inquiry.guardian_email].filter(Boolean).join(' · ')}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-body">{inquiry.body}</p>
            <div className="pt-1 text-[11px] text-sub">
              {formatMonroviaDateTime(inquiry.created_at)}
            </div>
          </div>

          {isStaff ? (
            <div>
              <label className="mb-1 block font-medium text-body">Triage Status</label>
              <Select
                ariaLabel="Inquiry triage status"
                value={inquiry.status}
                options={STATUS_OPTIONS}
                disabled={updatingStatus}
                onChange={(val) => void changeStatus(val)}
              />
            </div>
          ) : null}

          <div className="space-y-2 border-t crm-border pt-3">
            <h3 className="font-semibold text-main">Replies</h3>
            {(inquiry.replies ?? []).length === 0 ? (
              <p className="text-sub">No replies yet.</p>
            ) : (
              <div className="space-y-2">
                {(inquiry.replies ?? []).map((reply) => (
                  <div key={reply.id} className="crm-subtle rounded-lg p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-main">{reply.author_name}</span>
                      <span className="text-[11px] text-sub">
                        {formatMonroviaDateTime(reply.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-body">{reply.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t crm-border pt-3">
            {error ? <p className="text-rose-600 dark:text-rose-400">{error}</p> : null}
            <textarea
              rows={3}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder="Write a reply..."
              className="crm-input w-full p-2.5"
            />
            <div className="flex justify-end">
              <Button
                variant="primary"
                className="px-3 py-1.5 text-xs"
                disabled={sending}
                onClick={() => void sendReply()}
              >
                {sending ? 'Sending...' : 'Send Reply'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Drawer>
  )
}
