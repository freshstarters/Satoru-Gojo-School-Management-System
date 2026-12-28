import { useCallback, useEffect, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import type {
  ParentInquiryCategory,
  ParentInquiryRecord,
} from '../../service/communications.ts'
import {
  createPortalInquiry,
  fetchPortalInquiries,
  fetchPortalInquiryDetail,
  replyToPortalInquiry,
  type PortalChildSummary,
} from '../../service/parentPortal.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { Drawer } from '../Drawer.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'

const CATEGORY_OPTIONS = [
  { value: '', label: 'All categories' },
  { value: 'academic', label: 'Academic' },
  { value: 'fees_clearance', label: 'Fees & Clearance' },
  { value: 'welfare', label: 'Welfare' },
  { value: 'transport', label: 'Transport' },
  { value: 'general', label: 'General' },
]

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'in_review', label: 'In Review' },
  { value: 'resolved', label: 'Resolved' },
]

function statusTone(status: string): BadgeTone {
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

export function ParentInquiriesTab({
  childrenList,
  activeStudentId,
  onUnreadChange,
}: {
  childrenList: PortalChildSummary[]
  activeStudentId: string
  onUnreadChange?: (count: number) => void
}) {
  const [items, setItems] = useState<ParentInquiryRecord[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [activeInquiry, setActiveInquiry] = useState<ParentInquiryRecord | null>(null)
  const [replyBody, setReplyBody] = useState('')
  const [sendingReply, setSendingReply] = useState(false)

  const [newOpen, setNewOpen] = useState(false)
  const [newStudentId, setNewStudentId] = useState(activeStudentId)
  const [prevActiveStudentId, setPrevActiveStudentId] = useState(activeStudentId)
  const [newCategory, setNewCategory] = useState<ParentInquiryCategory>('general')
  const [newSubject, setNewSubject] = useState('')
  const [newMessage, setNewMessage] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  if (activeStudentId !== prevActiveStudentId) {
    setPrevActiveStudentId(activeStudentId)
    setNewStudentId(activeStudentId)
  }

  const reqKey = `${search}:${statusFilter}:${categoryFilter}:${reloadKey}`
  const loading = loadedKey !== reqKey

  const reload = useCallback(() => {
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchPortalInquiries({
      search,
      status: statusFilter,
      category: categoryFilter,
    })
      .then((res) => {
        if (!cancelled) {
          setError('')
          setItems(res.results)
          onUnreadChange?.(res.unread_count)
          setLoadedKey(reqKey)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(isApiError(err) ? err.detail : 'Unable to load inquiries.')
          setLoadedKey(reqKey)
        }
      })
    return () => {
      cancelled = true
    }
  }, [search, statusFilter, categoryFilter, reloadKey, reqKey, onUnreadChange])

  async function openThread(row: ParentInquiryRecord) {
    try {
      const detail = await fetchPortalInquiryDetail(row.id)
      setActiveInquiry(detail)
      if (row.is_unread_by_parent) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === row.id ? { ...item, is_unread_by_parent: false } : item,
          ),
        )
        void fetchPortalInquiries({ page: 1, page_size: 1 })
          .then((res) => onUnreadChange?.(res.unread_count))
          .catch(() => undefined)
      }
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to open inquiry.', 'danger')
    }
  }

  async function submitNewInquiry() {
    if (!newSubject.trim() || !newMessage.trim()) {
      setCreateError('Enter both a subject and a message.')
      return
    }
    setCreating(true)
    setCreateError('')
    try {
      const created = await createPortalInquiry({
        student_id: newStudentId || null,
        category: newCategory,
        subject: newSubject.trim(),
        message: newMessage.trim(),
      })
      setNewOpen(false)
      setNewSubject('')
      setNewMessage('')
      setActiveInquiry(created)
      pushToast('Inquiry sent to Gojo Institute.', 'success')
      reload()
    } catch (err) {
      setCreateError(isApiError(err) ? err.detail : 'Unable to submit inquiry.')
    } finally {
      setCreating(false)
    }
  }

  async function sendFollowUp() {
    if (!activeInquiry || !replyBody.trim()) return
    setSendingReply(true)
    try {
      const updated = await replyToPortalInquiry(activeInquiry.id, replyBody.trim())
      setReplyBody('')
      setActiveInquiry(updated)
      pushToast('Reply sent.', 'success')
      reload()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to send reply.', 'danger')
    } finally {
      setSendingReply(false)
    }
  }

  const hasFilters = Boolean(search || statusFilter || categoryFilter)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search inquiries..."
            className="crm-input w-48 px-3 py-1.5 text-xs"
          />
          <div className="w-40">
            <Select
              ariaLabel="Filter status"
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={setStatusFilter}
            />
          </div>
          <div className="w-44">
            <Select
              ariaLabel="Filter category"
              value={categoryFilter}
              options={CATEGORY_OPTIONS}
              onChange={setCategoryFilter}
            />
          </div>
          <ClearFiltersButton
            visible={hasFilters}
            onClick={() => {
              setSearch('')
              setStatusFilter('')
              setCategoryFilter('')
            }}
          />
        </div>
        <Button
          variant="primary"
          className="px-3 py-1.5 text-xs"
          onClick={() => setNewOpen(true)}
        >
          + New Inquiry
        </Button>
      </div>

      {error ? <ErrorState>{error}</ErrorState> : null}

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Child</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y crm-border text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-sub">
                    Loading inquiries...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6">
                    <EmptyState>No inquiries submitted yet.</EmptyState>
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr
                    key={row.id}
                    className="crm-hover cursor-pointer"
                    onClick={() => void openThread(row)}
                  >
                    <td className="px-4 py-3 font-medium text-main">
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>{row.subject}</span>
                        {row.is_unread_by_parent ? <Badge tone="info">New update</Badge> : null}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-body">{row.student_name || 'General'}</td>
                    <td className="px-4 py-3 text-sub">
                      {row.category_label || row.category}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(row.status)}>
                        {row.status_label || row.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-sub">
                      {formatMonroviaDateTime(row.updated_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer
        open={Boolean(activeInquiry)}
        title={activeInquiry?.subject ?? 'Inquiry Thread'}
        onClose={() => setActiveInquiry(null)}
      >
        {activeInquiry ? (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(activeInquiry.status)}>
                {activeInquiry.status_label || activeInquiry.status}
              </Badge>
              <Badge tone="neutral">
                {activeInquiry.category_label || activeInquiry.category}
              </Badge>
              {activeInquiry.student_name ? (
                <Badge tone="indigo">{activeInquiry.student_name}</Badge>
              ) : null}
            </div>

            <div className="crm-card space-y-1.5 rounded-lg p-3">
              <div className="font-semibold text-main">{activeInquiry.guardian_name}</div>
              <p className="whitespace-pre-wrap text-body">{activeInquiry.body}</p>
              <div className="text-[11px] text-sub">
                {formatMonroviaDateTime(activeInquiry.created_at)}
              </div>
            </div>

            <div className="space-y-2 border-t crm-border pt-3">
              <h3 className="font-semibold text-main">Replies</h3>
              {(activeInquiry.replies ?? []).length === 0 ? (
                <p className="text-sub">No staff reply yet.</p>
              ) : (
                <div className="space-y-2">
                  {(activeInquiry.replies ?? []).map((rep) => (
                    <div key={rep.id} className="crm-subtle rounded-lg p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-main">{rep.author_name}</span>
                        <span className="text-[11px] text-sub">
                          {formatMonroviaDateTime(rep.created_at)}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-body">{rep.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t crm-border pt-3">
              <textarea
                rows={3}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Write a follow-up reply..."
                className="crm-input w-full p-2.5"
              />
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  className="px-3 py-1.5 text-xs"
                  disabled={sendingReply || !replyBody.trim()}
                  onClick={() => void sendFollowUp()}
                >
                  {sendingReply ? 'Sending...' : 'Send Reply'}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={newOpen}
        title="New Parent Inquiry"
        subtitle="Send a message to Principal, Registrar, VP Student Affairs, or Business Manager."
        onClose={() => setNewOpen(false)}
        footer={
          <>
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => setNewOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              className="px-3 py-1.5 text-xs"
              disabled={creating}
              onClick={() => void submitNewInquiry()}
            >
              {creating ? 'Sending...' : 'Submit Inquiry'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          {createError ? <p className="text-rose-600 dark:text-rose-400">{createError}</p> : null}
          <div>
            <label className="mb-1 block font-medium text-body">Child</label>
            <Select
              ariaLabel="Select child"
              value={newStudentId}
              options={[
                { value: '', label: 'General / All children' },
                ...childrenList.map((c) => ({
                  value: c.id,
                  label: `${c.full_name} (${c.student_code})`,
                })),
              ]}
              onChange={setNewStudentId}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Category</label>
            <Select
              ariaLabel="Select category"
              value={newCategory}
              options={CATEGORY_OPTIONS.filter((o) => o.value !== '')}
              onChange={(val) => setNewCategory(val as ParentInquiryCategory)}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body" htmlFor="portalInqSubject">
              Subject
            </label>
            <input
              id="portalInqSubject"
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="e.g., Exam clearance or report card question"
              className="crm-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body" htmlFor="portalInqMsg">
              Message
            </label>
            <textarea
              id="portalInqMsg"
              rows={4}
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Write your question or concern..."
              className="crm-input w-full p-2.5"
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
