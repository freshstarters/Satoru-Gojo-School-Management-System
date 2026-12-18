import { useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  createLibraryBook,
  updateLibraryBook,
  type LibraryBookRecord,
} from '../../service/library.ts'
import type { CampusRecord, GradeLevel } from '../../service/settings.ts'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'

export function BookModal(props: {
  open: boolean
  book: LibraryBookRecord | null
  campuses: CampusRecord[]
  gradeLevels: GradeLevel[]
  defaultCampusId?: string
  onClose: () => void
  onSaved: () => void
}) {
  if (!props.open) return null
  return <BookModalContent key={props.book?.id ?? 'new'} {...props} />
}

function BookModalContent({
  open,
  book,
  campuses,
  gradeLevels,
  defaultCampusId,
  onClose,
  onSaved,
}: {
  open: boolean
  book: LibraryBookRecord | null
  campuses: CampusRecord[]
  gradeLevels: GradeLevel[]
  defaultCampusId?: string
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = book !== null
  const [campusId, setCampusId] = useState(
    book ? book.campus_id : (defaultCampusId || campuses[0]?.id || ''),
  )
  const [code, setCode] = useState(book?.code ?? '')
  const [title, setTitle] = useState(book?.title ?? '')
  const [author, setAuthor] = useState(book?.author ?? '')
  const [subject, setSubject] = useState(book?.subject ?? '')
  const [gradeLevelId, setGradeLevelId] = useState(book?.grade_level_id ?? '')
  const [totalCopies, setTotalCopies] = useState(book ? String(book.total_copies) : '10')
  const [shelfLocation, setShelfLocation] = useState(book?.shelf_location ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const copies = Number(totalCopies)
      const payload = {
        campus_id: campusId,
        code: code.trim(),
        title: title.trim(),
        author: author.trim(),
        subject: subject.trim(),
        grade_level_id: gradeLevelId || null,
        total_copies: Number.isFinite(copies) ? copies : 0,
        shelf_location: shelfLocation.trim(),
      }
      if (book) {
        await updateLibraryBook(book.id, payload)
        pushToast(`Updated ${payload.title}.`, 'success')
      } else {
        await createLibraryBook(payload)
        pushToast(`Added ${payload.title} to catalog.`, 'success')
      }
      onSaved()
      onClose()
    } catch (caught) {
      setError(
        fieldText(caught, 'code') ||
          fieldText(caught, 'title') ||
          fieldText(caught, 'total_copies') ||
          fieldText(caught, 'campus_id') ||
          (isApiError(caught) ? caught.detail : 'Could not save library book.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={isEdit ? `Edit ${book.title}` : 'Add Library Book'}
      subtitle="Manage ISBN/code, campus inventory, grade level, and shelf location."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="px-4 py-1.5 text-xs"
            disabled={busy || !campusId || !code.trim() || !title.trim()}
            onClick={() => void submit()}
          >
            {busy ? 'Saving...' : isEdit ? 'Save changes' : 'Add book'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="font-medium text-body">Campus</span>
            <Select
              ariaLabel="Campus"
              value={campusId}
              disabled={isEdit}
              options={campuses.map((c) => ({ value: c.id, label: c.name }))}
              onChange={setCampusId}
            />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-body">ISBN / Catalog Code</span>
            <input
              type="text"
              className="crm-input w-full px-3 py-1.5 text-xs"
              placeholder="e.g. PHY-101"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="font-medium text-body">Book Title</span>
          <input
            type="text"
            className="crm-input w-full px-3 py-1.5 text-xs"
            placeholder="e.g. Senior High Physics Explorer"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="font-medium text-body">Author / Publisher</span>
            <input
              type="text"
              className="crm-input w-full px-3 py-1.5 text-xs"
              placeholder="e.g. Ministry of Education"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-body">Subject</span>
            <input
              type="text"
              className="crm-input w-full px-3 py-1.5 text-xs"
              placeholder="e.g. Physics"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block space-y-1 sm:col-span-1">
            <span className="font-medium text-body">Total Copies</span>
            <input
              type="number"
              min={1}
              className="crm-input num-tabular w-full px-3 py-1.5 text-xs"
              value={totalCopies}
              onChange={(e) => setTotalCopies(e.target.value)}
            />
          </label>
          <label className="block space-y-1 sm:col-span-1">
            <span className="font-medium text-body">Shelf</span>
            <input
              type="text"
              className="crm-input w-full px-3 py-1.5 text-xs"
              placeholder="e.g. B2"
              value={shelfLocation}
              onChange={(e) => setShelfLocation(e.target.value)}
            />
          </label>
          <label className="block space-y-1 sm:col-span-1">
            <span className="font-medium text-body">Grade Level</span>
            <Select
              ariaLabel="Grade Level"
              value={gradeLevelId}
              options={[
                { value: '', label: 'All Grades' },
                ...gradeLevels.map((g) => ({ value: g.id, label: g.name })),
              ]}
              onChange={setGradeLevelId}
            />
          </label>
        </div>

        {error ? (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
