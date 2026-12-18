import { useCallback, useEffect, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  createInquiry,
  fetchInquiries,
  fetchInquiryDetail,
  type ParentInquiryCategory,
  type ParentInquiryRecord,
} from '../../service/communications.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { ParentInquiryDrawer } from './ParentInquiryDrawer.tsx'

const CATEGORY_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'All categories' },
  { value: 'billing', label: 'Billing' },
  { value: 'academics', label: 'Academics' },
  { value: 'welfare', label: 'Welfare' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'transport', label: 'Transport' },
  { value: 'general', label: 'General' },
]

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
]

function statusTone(status: string): BadgeTone {
  switch (status) {
    case 'OPEN':
      return 'warn'
    case 'IN_PROGRESS':
      return 'info'
    case 'RESOLVED':
      return 'success'
    default:
      return 'neutral'
  }
}

export function ParentInquiriesPanel({
  isParent,
  isStaff,
  onUnreadChange,
}: {
  isParent: boolean
  isStaff: boolean
  onUnreadChange: (count: number) => void
}) {
  const [items, setItems] = useState<ParentInquiryRecord[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeInquiry, setActiveInquiry] = useState<ParentInquiryRecord | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [newCategory, setNewCategory] = useState<ParentInquiryCategory>('general')
  const [newSubject, setNewSubject] = useState('')
  const [newBody, setNewBody] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  const [reloadKey, setReloadKey] = useState(0)
  const load = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchInquiries({
      search,
      status: statusFilter,
      category: categoryFilter,
    })
      .then((payload) => {
        if (cancelled) return
        setItems(payload.results)
        onUnreadChange(payload.unread_count)
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(isApiError(err) ? err.detail : 'Unable to load parent inquiries.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [search, statusFilter, categoryFilter, onUnreadChange, reloadKey])

  async function openInquiry(row: ParentInquiryRecord) {
    try {
      const detail = await fetchInquiryDetail(row.id)
      setActiveInquiry(detail)
      void load()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to open inquiry.', 'danger')
    }
  }

  async function submitInquiry() {
    if (!newSubject.trim() || !newBody.trim()) {
      setCreateError('Enter both a subject and a message.')
      return
    }
    setCreating(true)
    setCreateError('')
    try {
      const created = await createInquiry({
        category: newCategory,
        subject: newSubject.trim(),
        body: newBody.trim(),
      })
      setNewOpen(false)
      setNewSubject('')
      setNewBody('')
      setActiveInquiry(created)
      pushToast('Inquiry submitted to Gojo Institute.', 'success')
      void load()
    } catch (err) {
      setCreateError(isApiError(err) ? err.detail : 'Unable to submit inquiry.')
    } finally {
      setCreating(false)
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
              ariaLabel="Filter inquiry status"
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={setStatusFilter}
            />
          </div>
          <div className="w-40">
            <Select
              ariaLabel="Filter inquiry category"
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
        {isParent ? (
          <Button
            variant="primary"
            className="px-3 py-1.5 text-xs"
            onClick={() => setNewOpen(true)}
          >
            + New Inquiry
          </Button>
        ) : null}
      </div>

      {error ? <ErrorState>{error}</ErrorState> : null}

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Guardian</th>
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
                    <EmptyState>No parent inquiries match the current filters.</EmptyState>
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr
                    key={row.id}
                    className="crm-hover cursor-pointer"
                    onClick={() => void openInquiry(row)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {isStaff && row.is_unread_by_staff ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                        ) : null}
                        <span className="font-medium text-main">{row.subject}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-body">{row.guardian_name}</td>
                    <td className="px-4 py-3 capitalize text-sub">{row.category}</td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sub">{formatMonroviaDateTime(row.updated_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ParentInquiryDrawer
        inquiry={activeInquiry}
        isStaff={isStaff}
        onClose={() => setActiveInquiry(null)}
        onUpdated={(updated) => {
          setActiveInquiry(updated)
          void load()
        }}
      />

      <Modal
        open={newOpen}
        title="New Parent Inquiry"
        subtitle="Send a direct message to Gojo Institute administration."
        onClose={() => setNewOpen(false)}
        footer={
          <>
            <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => setNewOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              className="px-3 py-1.5 text-xs"
              disabled={creating}
              onClick={() => void submitInquiry()}
            >
              {creating ? 'Sending...' : 'Submit Inquiry'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          {createError ? <p className="text-rose-600 dark:text-rose-400">{createError}</p> : null}
          <div>
            <label className="mb-1 block font-medium text-body">Category</label>
            <Select
              ariaLabel="Inquiry category"
              value={newCategory}
              options={CATEGORY_OPTIONS.filter((o) => o.value !== '')}
              onChange={(val) => setNewCategory(val as ParentInquiryCategory)}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body" htmlFor="newInqSubject">
              Subject
            </label>
            <input
              id="newInqSubject"
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="e.g., Bus Route 3 Pickup Query or Fee Receipt Inquiry"
              className="crm-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body" htmlFor="newInqBody">
              Message
            </label>
            <textarea
              id="newInqBody"
              rows={4}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Type your inquiry message here..."
              className="crm-input w-full p-2.5"
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
