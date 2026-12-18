import { useEffect, useMemo, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { fieldText, isApiError } from '../../service/apiClient.ts'
import {
  fetchLibraryLoans,
  issueLibraryLoan,
  type LibraryBookRecord,
} from '../../service/library.ts'
import { fetchStudents, type StudentRecord } from '../../service/students.ts'
import { fetchTeachers, type StaffRecord } from '../../service/teachers.ts'
import { isoDate, parseIsoDate, todayInMonrovia } from '../../utils/datetime.ts'
import { Button } from '../Button.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'

function defaultDueDate() {
  const parts = parseIsoDate(todayInMonrovia())
  if (!parts) return ''
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 14))
  return isoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

export function IssueLoanModal(props: {
  open: boolean
  books: LibraryBookRecord[]
  initialBook: LibraryBookRecord | null
  onClose: () => void
  onIssued: () => void
}) {
  if (!props.open) return null
  return <IssueLoanModalContent key={props.initialBook?.id ?? 'default'} {...props} />
}

function IssueLoanModalContent({
  open,
  books,
  initialBook,
  onClose,
  onIssued,
}: {
  open: boolean
  books: LibraryBookRecord[]
  initialBook: LibraryBookRecord | null
  onClose: () => void
  onIssued: () => void
}) {
  const availableBooks = useMemo(
    () => books.filter((b) => b.available_copies > 0),
    [books],
  )

  const [bookId, setBookId] = useState(initialBook?.id ?? availableBooks[0]?.id ?? '')
  const [borrowerType, setBorrowerType] = useState<'student' | 'staff'>('student')
  const [borrowerId, setBorrowerId] = useState('')
  const [dueDate, setDueDate] = useState(defaultDueDate)
  const [notes, setNotes] = useState('')
  const [students, setStudents] = useState<StudentRecord[]>([])
  const [staff, setStaff] = useState<StaffRecord[]>([])
  const [overdueBorrowerIds, setOverdueBorrowerIds] = useState<Map<string, number>>(new Map())
  const [loadingBorrowers, setLoadingBorrowers] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const selectedBook = useMemo(
    () => books.find((b) => b.id === bookId) ?? initialBook ?? null,
    [books, bookId, initialBook],
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetchStudents({ page: 1, page_size: 100 }),
      fetchTeachers({ page: 1, page_size: 100 }),
      fetchLibraryLoans({ overdue: true, page: 1, page_size: 100 }),
    ])
      .then(([studentRes, staffRes, overdueRes]) => {
        if (cancelled) return
        setStudents(studentRes.results)
        setStaff(staffRes.results.filter((s) => s.employment_status === 'active'))
        const counts = new Map<string, number>()
        for (const loan of overdueRes.results) {
          counts.set(loan.borrower_id, (counts.get(loan.borrower_id) ?? 0) + 1)
        }
        setOverdueBorrowerIds(counts)
      })
      .catch(() => {
        if (!cancelled) setError('Could not load borrower list.')
      })
      .finally(() => {
        if (!cancelled) setLoadingBorrowers(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, initialBook, availableBooks])

  const borrowerOptions = useMemo(() => {
    const campusId = selectedBook?.campus_id
    if (borrowerType === 'student') {
      return students
        .filter((s) => !campusId || s.campus_id === campusId)
        .map((s) => ({
          value: s.id,
          label: `${s.full_name} (${s.student_code})${s.classroom_name ? ` · ${s.classroom_name}` : ''}`,
        }))
    }
    return staff
      .filter((s) => !campusId || !s.campus_id || s.campus_id === campusId)
      .map((s) => ({
        value: s.id,
        label: `${s.full_name} (${s.staff_code}) · ${s.job_title || s.role_label}`,
      }))
  }, [borrowerType, selectedBook?.campus_id, students, staff])

  const selectedStudent = useMemo(
    () => (borrowerType === 'student' ? students.find((s) => s.id === borrowerId) ?? null : null),
    [borrowerType, borrowerId, students],
  )

  const selectedOverdueCount = useMemo(() => {
    if (!borrowerId) return 0
    if (selectedStudent && selectedStudent.overdue_loans_count != null) {
      return selectedStudent.overdue_loans_count
    }
    return overdueBorrowerIds.get(borrowerId) ?? 0
  }, [borrowerId, selectedStudent, overdueBorrowerIds])

  async function submit() {
    if (!bookId || !borrowerId || !dueDate) return
    setBusy(true)
    setError('')
    try {
      const created = await issueLibraryLoan({
        book_id: bookId,
        borrower_type: borrowerType,
        borrower_id: borrowerId,
        due_date: dueDate,
        notes: notes.trim(),
      })
      const warn = created.borrower_other_overdue_count ?? 0
      if (warn > 0) {
        pushToast(
          `Issued ${created.book_title} to ${created.borrower_name} (borrower has ${warn} overdue loan${warn > 1 ? 's' : ''}).`,
          'info',
        )
      } else {
        pushToast(`Issued ${created.book_title} to ${created.borrower_name}.`, 'success')
      }
      onIssued()
      onClose()
    } catch (caught) {
      setError(
        fieldText(caught, 'borrower_id') ||
          fieldText(caught, 'due_date') ||
          fieldText(caught, 'book_id') ||
          (isApiError(caught) ? caught.detail : 'Could not issue library copy.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Issue Book Copy"
      subtitle="Checkout decrements available copies atomically and tracks due dates."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="px-4 py-1.5 text-xs"
            disabled={busy || !bookId || !borrowerId || !dueDate || (selectedBook?.available_copies ?? 0) <= 0}
            onClick={() => void submit()}
          >
            {busy ? 'Issuing...' : 'Issue copy'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <label className="block space-y-1">
          <span className="font-medium text-body">Book Title</span>
          <Select
            ariaLabel="Book Title"
            value={bookId}
            disabled={initialBook !== null}
            options={
              (initialBook ? [initialBook] : availableBooks).map((b) => ({
                value: b.id,
                label: `${b.title} (${b.code}) · ${b.available_copies} left`,
              }))
            }
            onChange={(val) => {
              setBookId(val)
              setBorrowerId('')
            }}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="font-medium text-body">Borrower Role</span>
            <Select
              ariaLabel="Borrower Role"
              value={borrowerType}
              options={[
                { value: 'student', label: 'Student' },
                { value: 'staff', label: 'Teacher / Staff' },
              ]}
              onChange={(val) => {
                setBorrowerType(val === 'staff' ? 'staff' : 'student')
                setBorrowerId('')
              }}
            />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-body">Due Date</span>
            <DatePicker ariaLabel="Due Date" value={dueDate} onChange={setDueDate} />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="font-medium text-body">
            {borrowerType === 'student' ? 'Select Student' : 'Select Teacher / Staff'}
          </span>
          <Select
            ariaLabel="Borrower"
            value={borrowerId}
            disabled={loadingBorrowers}
            options={[
              {
                value: '',
                label: loadingBorrowers ? 'Loading borrowers...' : 'Choose borrower...',
              },
              ...borrowerOptions,
            ]}
            onChange={setBorrowerId}
          />
        </label>

        {selectedOverdueCount > 0 ? (
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            Heads up: this borrower currently has{' '}
            <span className="font-semibold num-tabular">{selectedOverdueCount}</span> overdue
            library loan{selectedOverdueCount > 1 ? 's' : ''}. You may still issue this copy if
            needed.
          </div>
        ) : null}

        <label className="block space-y-1">
          <span className="font-medium text-body">Notes (optional)</span>
          <input
            type="text"
            className="crm-input w-full px-3 py-1.5 text-xs"
            placeholder="e.g. Semester 1 textbook checkout"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        {error ? (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
