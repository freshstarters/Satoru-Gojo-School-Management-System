import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Badge } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { ClearFiltersButton } from '../components/ClearFiltersButton.tsx'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { EmptyState, ErrorState } from '../components/EmptyState.tsx'
import { Select } from '../components/Select.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { BookModal } from '../components/library/BookModal.tsx'
import { IssueLoanModal } from '../components/library/IssueLoanModal.tsx'
import { UploadMaterialModal } from '../components/library/UploadMaterialModal.tsx'
import { pushToast } from '../hooks/useToasts.ts'
import { isApiError } from '../service/apiClient.ts'
import {
  deleteLibraryBook,
  deleteLibraryMaterial,
  downloadMaterialPdf,
  fetchLibraryBooks,
  fetchLibraryLoans,
  fetchLibraryMaterials,
  returnLibraryLoan,
  viewMaterialPdf,
  type LibraryBookRecord,
  type LibraryBooksSummary,
  type LibraryLoanRecord,
  type LibraryLoansSummary,
  type LibraryMaterialRecord,
  type MaterialUploadOptions,
} from '../service/library.ts'
import { fetchCampuses, fetchGradeLevels, type CampusRecord, type GradeLevel } from '../service/settings.ts'
import { formatIsoDate, formatMonroviaDate } from '../utils/datetime.ts'
import { LoadingState } from '../components/LoadingState.tsx'

type LibraryTab = 'catalog' | 'loans' | 'materials'

function formatFileSize(bytes: number) {
  if (!bytes || bytes <= 0) return 'PDF'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function loanBadgeTone(status: string) {
  if (status === 'OVERDUE') return 'danger'
  if (status === 'RETURNED') return 'success'
  return 'info'
}

export function LibraryScreen() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const role = user?.role ?? ''
  const isPortalUser = role === 'student' || role === 'parent'
  const canManageLibrary = role === 'principal' || role === 'support_staff'
  const isTeacher = role === 'teacher'

  const rawTab = searchParams.get('tab')
  const defaultTab: LibraryTab = isPortalUser ? 'loans' : 'catalog'
  const activeTab: LibraryTab =
    rawTab === 'catalog' || rawTab === 'loans' || rawTab === 'materials' ? rawTab : defaultTab

  const studentFilterParam = searchParams.get('student') || ''
  const overdueParam = searchParams.get('overdue') === '1'

  const [books, setBooks] = useState<LibraryBookRecord[]>([])
  const [booksSummary, setBooksSummary] = useState<LibraryBooksSummary | null>(null)
  const [loans, setLoans] = useState<LibraryLoanRecord[]>([])
  const [loansSummary, setLoansSummary] = useState<LibraryLoansSummary | null>(null)
  const [materials, setMaterials] = useState<LibraryMaterialRecord[]>([])
  const [uploadOptions, setUploadOptions] = useState<MaterialUploadOptions | null>(null)

  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([])

  const [bookSearch, setBookSearch] = useState('')
  const [campusFilter, setCampusFilter] = useState('')
  const [bookGradeFilter, setBookGradeFilter] = useState('')
  const [availabilityFilter, setAvailabilityFilter] = useState('')

  const [loanSearch, setLoanSearch] = useState('')
  const [loanStatusFilter, setLoanStatusFilter] = useState(overdueParam ? 'OVERDUE' : '')
  const [loanBorrowerFilter, setLoanBorrowerFilter] = useState('')
  const [loanStudentFilter, setLoanStudentFilter] = useState(studentFilterParam)

  const [materialSearch, setMaterialSearch] = useState('')
  const [materialSubjectFilter, setMaterialSubjectFilter] = useState('')
  const [materialGradeFilter, setMaterialGradeFilter] = useState('')
  const [materialDeptFilter, setMaterialDeptFilter] = useState('')

  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const [bookModalOpen, setBookModalOpen] = useState(false)
  const [editingBook, setEditingBook] = useState<LibraryBookRecord | null>(null)
  const [issueModalOpen, setIssueModalOpen] = useState(false)
  const [issueInitialBook, setIssueInitialBook] = useState<LibraryBookRecord | null>(null)
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [confirmDeleteBook, setConfirmDeleteBook] = useState<LibraryBookRecord | null>(null)
  const [confirmDeleteMaterial, setConfirmDeleteMaterial] =
    useState<LibraryMaterialRecord | null>(null)

  const [workspaceReloadKey, setWorkspaceReloadKey] = useState(0)

  const switchTab = useCallback(
    (next: string) => {
      const params = new URLSearchParams(searchParams)
      params.set('tab', next)
      if (next !== 'loans') {
        params.delete('overdue')
        params.delete('student')
      }
      setSearchParams(params, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchCampuses(), fetchGradeLevels()])
      .then(([campusRows, gradeRows]) => {
        if (cancelled) return
        setCampuses(campusRows)
        setGradeLevels(gradeRows)
      })
      .catch(() => {
        if (!cancelled) {
          setCampuses([])
          setGradeLevels([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const loadWorkspace = useCallback(() => {
    setError('')
    setWorkspaceReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    void Promise.all([
      fetchLibraryBooks({
        search: bookSearch.trim() || undefined,
        campus: campusFilter || undefined,
        grade_level: bookGradeFilter || undefined,
        availability: availabilityFilter || undefined,
        page_size: 100,
      }),
      fetchLibraryLoans({
        search: loanSearch.trim() || undefined,
        status: loanStatusFilter || undefined,
        student: loanStudentFilter || undefined,
        borrower_type: loanBorrowerFilter || undefined,
        page_size: 100,
      }),
      fetchLibraryMaterials({
        search: materialSearch.trim() || undefined,
        subject: materialSubjectFilter || undefined,
        grade_level: materialGradeFilter || undefined,
        department: materialDeptFilter || undefined,
        page_size: 100,
      }),
    ])
      .then(([booksRes, loansRes, materialsRes]) => {
        if (cancelled) return
        setError('')
        setBooks(booksRes.results)
        setBooksSummary(booksRes.summary)
        setLoans(loansRes.results)
        setLoansSummary(loansRes.summary)
        setMaterials(materialsRes.results)
        setUploadOptions(materialsRes.upload_options)
        setReady(true)
      })
      .catch((caught) => {
        if (cancelled) return
        setError(isApiError(caught) ? caught.detail : 'Could not load library records.')
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [
    availabilityFilter,
    bookGradeFilter,
    bookSearch,
    campusFilter,
    loanBorrowerFilter,
    loanSearch,
    loanStatusFilter,
    loanStudentFilter,
    materialDeptFilter,
    materialGradeFilter,
    materialSearch,
    materialSubjectFilter,
    workspaceReloadKey,
  ])

  const tabs = useMemo(() => {
    if (isPortalUser) {
      return [
        { id: 'loans', label: 'My Borrowed Books' },
        { id: 'materials', label: 'PDF Study Materials' },
        { id: 'catalog', label: 'Library Catalog' },
      ]
    }
    return [
      { id: 'catalog', label: 'Catalog' },
      { id: 'loans', label: 'Circulation & Loans' },
      { id: 'materials', label: 'PDF Materials' },
    ]
  }, [isPortalUser])

  const hasCatalogFilters = Boolean(
    bookSearch.trim() || campusFilter || bookGradeFilter || availabilityFilter,
  )
  const hasLoanFilters = Boolean(
    loanSearch.trim() || loanStatusFilter || loanBorrowerFilter || loanStudentFilter,
  )
  const hasMaterialFilters = Boolean(
    materialSearch.trim() || materialSubjectFilter || materialGradeFilter || materialDeptFilter,
  )

  function clearCatalogFilters() {
    setBookSearch('')
    setCampusFilter('')
    setBookGradeFilter('')
    setAvailabilityFilter('')
  }

  function clearLoanFilters() {
    setLoanSearch('')
    setLoanStatusFilter('')
    setLoanBorrowerFilter('')
    setLoanStudentFilter('')
    const params = new URLSearchParams(searchParams)
    params.delete('student')
    params.delete('overdue')
    setSearchParams(params, { replace: true })
  }

  function clearMaterialFilters() {
    setMaterialSearch('')
    setMaterialSubjectFilter('')
    setMaterialGradeFilter('')
    setMaterialDeptFilter('')
  }

  async function handleReturnLoan(loan: LibraryLoanRecord) {
    setBusyId(loan.id)
    try {
      await returnLibraryLoan(loan.id)
      pushToast(`Returned ${loan.book_title}.`, 'success')
      await loadWorkspace()
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Could not return copy.', 'danger')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeleteBook() {
    if (!confirmDeleteBook) return
    setBusyId(confirmDeleteBook.id)
    try {
      await deleteLibraryBook(confirmDeleteBook.id)
      pushToast(`Removed ${confirmDeleteBook.title}.`, 'info')
      setConfirmDeleteBook(null)
      await loadWorkspace()
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Could not delete book.', 'danger')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeleteMaterial() {
    if (!confirmDeleteMaterial) return
    setBusyId(confirmDeleteMaterial.id)
    try {
      await deleteLibraryMaterial(confirmDeleteMaterial.id)
      pushToast(`Deleted ${confirmDeleteMaterial.title}.`, 'info')
      setConfirmDeleteMaterial(null)
      await loadWorkspace()
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Could not delete material.', 'danger')
    } finally {
      setBusyId(null)
    }
  }

  async function handleOpenPdf(material: LibraryMaterialRecord, download: boolean) {
    setBusyId(material.id)
    try {
      if (download) {
        await downloadMaterialPdf(material.id, material.original_filename)
      } else {
        await viewMaterialPdf(material.id, material.original_filename)
      }
    } catch (caught) {
      pushToast(
        isApiError(caught) ? caught.detail : 'Could not open this PDF material.',
        'danger',
      )
    } finally {
      setBusyId(null)
    }
  }

  const canUploadPdf = Boolean(uploadOptions?.can_upload && (canManageLibrary || isTeacher))

  const filterSubjects = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of uploadOptions?.subjects ?? []) map.set(s.id, s.name)
    for (const m of materials) map.set(m.subject_id, m.subject_name)
    return Array.from(map.entries()).map(([id, name]) => ({ value: id, label: name }))
  }, [uploadOptions?.subjects, materials])

  const filterDepartments = useMemo(() => {
    const map = new Map<string, string>()
    for (const d of uploadOptions?.departments ?? []) map.set(d.id, d.name)
    for (const m of materials) {
      if (m.department_id && m.department_name) map.set(m.department_id, m.department_name)
    }
    return Array.from(map.entries()).map(([id, name]) => ({ value: id, label: name }))
  }, [uploadOptions?.departments, materials])

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b pb-4 crm-border lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-main">
            {isPortalUser ? 'My Library & Study Materials' : 'Library & Textbook Inventory'}
          </h1>
          <p className="mt-0.5 text-xs text-sub">
            {isPortalUser
              ? 'View borrowed textbooks, overdue reminders, and PDF materials for your grade and department.'
              : 'Track MoE textbooks, PDF study packs, campus circulation, and overdue returns.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GojoAiButton pane="library" variant="secondary" tooltip="Ask Gojo about library & loans" />
          {canUploadPdf ? (
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => setUploadModalOpen(true)}
            >
              Upload PDF
            </Button>
          ) : null}
          {canManageLibrary ? (
            <>
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                onClick={() => {
                  setIssueInitialBook(null)
                  setIssueModalOpen(true)
                }}
              >
                Issue Copy
              </Button>
              <Button
                className="px-3 py-1.5 text-xs"
                onClick={() => {
                  setEditingBook(null)
                  setBookModalOpen(true)
                }}
              >
                + Add Book
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {error ? <ErrorState onRetry={() => void loadWorkspace()}>{error}</ErrorState> : null}

      {isPortalUser && (loansSummary?.overdue ?? 0) > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Badge tone="danger">Overdue</Badge>
            <span className="font-medium text-rose-700 dark:text-rose-300">
              You have {loansSummary?.overdue} overdue library{' '}
              {loansSummary?.overdue === 1 ? 'book' : 'books'}. Please return{' '}
              {loansSummary?.overdue === 1 ? 'it' : 'them'} to the campus library desk.
            </span>
          </div>
          <Button
            variant="secondary"
            className="px-2.5 py-1 text-xs"
            onClick={() => {
              switchTab('loans')
              setLoanStatusFilter('OVERDUE')
            }}
          >
            View overdue
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isPortalUser ? (
          <>
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-sub">
                Active Loans
              </div>
              <div className="num-tabular mt-1 text-2xl font-bold text-main">
                {(loansSummary?.issued ?? 0) + (loansSummary?.overdue ?? 0)}
              </div>
              <div className="mt-1 text-[11px] text-sub">Checked out to you</div>
            </Card>
            <button
              type="button"
              onClick={() => {
                switchTab('loans')
                setLoanStatusFilter('OVERDUE')
              }}
              className="text-left"
            >
              <Card className="h-full p-4 transition hover:brightness-95">
                <div className="text-[11px] font-medium uppercase tracking-wide text-sub">
                  Overdue Books
                </div>
                <div className="num-tabular mt-1 text-2xl font-bold text-main">
                  {loansSummary?.overdue ?? 0}
                </div>
                <div className="mt-1 text-[11px] text-sub">Click to filter overdue</div>
              </Card>
            </button>
            <button type="button" onClick={() => switchTab('materials')} className="text-left">
              <Card className="h-full p-4 transition hover:brightness-95">
                <div className="text-[11px] font-medium uppercase tracking-wide text-sub">
                  PDF Materials
                </div>
                <div className="num-tabular mt-1 text-2xl font-bold text-main">
                  {booksSummary?.total_materials ?? materials.length}
                </div>
                <div className="mt-1 text-[11px] text-sub">For your grade &amp; track</div>
              </Card>
            </button>
            <button type="button" onClick={() => switchTab('catalog')} className="text-left">
              <Card className="h-full p-4 transition hover:brightness-95">
                <div className="text-[11px] font-medium uppercase tracking-wide text-sub">
                  Campus Titles
                </div>
                <div className="num-tabular mt-1 text-2xl font-bold text-main">
                  {booksSummary?.total_titles ?? 0}
                </div>
                <div className="mt-1 text-[11px] text-sub">Available in catalog</div>
              </Card>
            </button>
          </>
        ) : (
          <>
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-sub">
                Catalog Titles
              </div>
              <div className="num-tabular mt-1 text-2xl font-bold text-main">
                {booksSummary?.total_titles ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-sub">
                {booksSummary?.total_copies ?? 0} total copies
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-sub">
                Available Copies
              </div>
              <div className="num-tabular mt-1 text-2xl font-bold text-main">
                {booksSummary?.available_copies ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-sub">Ready on shelves</div>
            </Card>
            <button
              type="button"
              onClick={() => {
                switchTab('loans')
                setLoanStatusFilter('ACTIVE')
              }}
              className="text-left"
            >
              <Card className="h-full p-4 transition hover:brightness-95">
                <div className="text-[11px] font-medium uppercase tracking-wide text-sub">
                  Issued Copies
                </div>
                <div className="num-tabular mt-1 text-2xl font-bold text-main">
                  {booksSummary?.issued_copies ?? 0}
                </div>
                <div className="mt-1 text-[11px] text-sub">In active circulation</div>
              </Card>
            </button>
            <button
              type="button"
              onClick={() => {
                switchTab('loans')
                setLoanStatusFilter('OVERDUE')
              }}
              className="text-left"
            >
              <Card className="h-full p-4 transition hover:brightness-95">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-sub">
                    Overdue Loans
                  </span>
                  {(booksSummary?.overdue_loans ?? 0) > 0 ? (
                    <Badge tone="danger">Action needed</Badge>
                  ) : null}
                </div>
                <div className="num-tabular mt-1 text-2xl font-bold text-main">
                  {booksSummary?.overdue_loans ?? 0}
                </div>
                <div className="mt-1 text-[11px] text-sub">Click to filter overdue items</div>
              </Card>
            </button>
          </>
        )}
      </div>

      <Subtabs tabs={tabs} value={activeTab} onChange={switchTab} />

      {!ready ? (
        <LoadingState variant="table" rows={6} label="Loading library workspace..." />
      ) : activeTab === 'catalog' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              className="crm-input w-56 px-3 py-1.5 text-xs"
              placeholder="Search ISBN, title, author..."
              value={bookSearch}
              onChange={(e) => setBookSearch(e.target.value)}
            />
            {!isPortalUser && campuses.length > 0 ? (
              <div className="w-44">
                <Select
                  ariaLabel="Filter by campus"
                  value={campusFilter}
                  options={[
                    { value: '', label: 'All Campuses' },
                    ...campuses.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  onChange={setCampusFilter}
                />
              </div>
            ) : null}
            <div className="w-40">
              <Select
                ariaLabel="Filter by grade"
                value={bookGradeFilter}
                options={[
                  { value: '', label: 'All Grades' },
                  ...gradeLevels.map((g) => ({ value: g.id, label: g.name })),
                ]}
                onChange={setBookGradeFilter}
              />
            </div>
            <div className="w-40">
              <Select
                ariaLabel="Filter by availability"
                value={availabilityFilter}
                options={[
                  { value: '', label: 'All Availability' },
                  { value: 'available', label: 'Available' },
                  { value: 'out_of_stock', label: 'Out of Stock' },
                ]}
                onChange={setAvailabilityFilter}
              />
            </div>
            <ClearFiltersButton visible={hasCatalogFilters} onClick={clearCatalogFilters} />
          </div>

          <Card className="overflow-hidden">
            {books.length === 0 ? (
              <div className="p-5">
                <EmptyState>No library books match your filters.</EmptyState>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                      <th className="px-4 py-3">Title &amp; Author</th>
                      <th className="px-4 py-3">Campus &amp; Grade</th>
                      <th className="px-4 py-3">Available</th>
                      <th className="px-4 py-3">Issued</th>
                      {canManageLibrary ? (
                        <th className="px-4 py-3 text-right">Circulation</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y crm-border text-xs">
                    {books.map((book) => (
                      <tr key={book.id} className="crm-hover">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-main">{book.title}</div>
                          <div className="mt-0.5 text-[11px] text-sub">
                            <span className="num-tabular">{book.code}</span>
                            {book.author ? ` · ${book.author}` : ''}
                            {book.shelf_location ? ` · Shelf ${book.shelf_location}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-body">{book.campus_name}</div>
                          <div className="mt-0.5 text-[11px] text-sub">
                            {book.grade_level_name || book.subject || 'General'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="num-tabular font-semibold text-main">
                              {book.available_copies} / {book.total_copies}
                            </span>
                            <Badge tone={book.available_copies > 0 ? 'success' : 'danger'}>
                              {book.available_copies > 0 ? 'In stock' : 'Out'}
                            </Badge>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="num-tabular text-body">{book.issued_copies}</span>
                            {book.overdue_copies > 0 ? (
                              <Badge tone="danger">{book.overdue_copies} overdue</Badge>
                            ) : null}
                          </div>
                        </td>
                        {canManageLibrary ? (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-xs"
                                disabled={book.available_copies <= 0}
                                onClick={() => {
                                  setIssueInitialBook(book)
                                  setIssueModalOpen(true)
                                }}
                              >
                                Issue
                              </Button>
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-xs"
                                onClick={() => {
                                  setEditingBook(book)
                                  setBookModalOpen(true)
                                }}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-xs"
                                onClick={() => setConfirmDeleteBook(book)}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : activeTab === 'loans' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              className="crm-input w-56 px-3 py-1.5 text-xs"
              placeholder="Search book or borrower..."
              value={loanSearch}
              onChange={(e) => setLoanSearch(e.target.value)}
            />
            <div className="w-40">
              <Select
                ariaLabel="Filter by loan status"
                value={loanStatusFilter}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'ACTIVE', label: 'Active (Issued & Overdue)' },
                  { value: 'ISSUED', label: 'Issued' },
                  { value: 'OVERDUE', label: 'Overdue' },
                  { value: 'RETURNED', label: 'Returned' },
                ]}
                onChange={setLoanStatusFilter}
              />
            </div>
            {!isPortalUser ? (
              <div className="w-36">
                <Select
                  ariaLabel="Filter by borrower type"
                  value={loanBorrowerFilter}
                  options={[
                    { value: '', label: 'All Borrowers' },
                    { value: 'student', label: 'Students' },
                    { value: 'staff', label: 'Teachers & Staff' },
                  ]}
                  onChange={setLoanBorrowerFilter}
                />
              </div>
            ) : null}
            <Button
              variant={loanStatusFilter === 'OVERDUE' ? 'primary' : 'secondary'}
              className="px-3 py-1.5 text-xs"
              onClick={() =>
                setLoanStatusFilter((cur) => (cur === 'OVERDUE' ? '' : 'OVERDUE'))
              }
            >
              Overdue Only
            </Button>
            <ClearFiltersButton visible={hasLoanFilters} onClick={clearLoanFilters} />
          </div>

          <Card className="overflow-hidden">
            {loans.length === 0 ? (
              <div className="p-5">
                <EmptyState>No library loans match your filters.</EmptyState>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                      <th className="px-4 py-3">Book</th>
                      <th className="px-4 py-3">Borrower</th>
                      <th className="px-4 py-3">Issued &amp; Due Date</th>
                      <th className="px-4 py-3">Status</th>
                      {canManageLibrary ? (
                        <th className="px-4 py-3 text-right">Action</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y crm-border text-xs">
                    {loans.map((loan) => (
                      <tr key={loan.id} className="crm-hover">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-main">{loan.book_title}</div>
                          <div className="mt-0.5 text-[11px] text-sub">
                            <span className="num-tabular">{loan.book_code}</span> · {loan.campus_name}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {loan.borrower_type === 'student' && !isPortalUser ? (
                            <button
                              type="button"
                              className="text-left font-medium text-main hover:underline"
                              onClick={() => navigate(`/students/${loan.borrower_id}`)}
                            >
                              {loan.borrower_name}
                            </button>
                          ) : (
                            <div className="font-medium text-main">{loan.borrower_name}</div>
                          )}
                          <div className="mt-0.5 text-[11px] text-sub">
                            <span className="num-tabular">{loan.borrower_code}</span> ·{' '}
                            {loan.borrower_detail}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="num-tabular text-body">
                            Due {formatIsoDate(loan.due_date)}
                          </div>
                          <div className="mt-0.5 num-tabular text-[11px] text-sub">
                            Issued {formatMonroviaDate(loan.issued_at)}
                            {loan.returned_at
                              ? ` · Returned ${formatMonroviaDate(loan.returned_at)}`
                              : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={loanBadgeTone(loan.status)}>{loan.status_label}</Badge>
                            {loan.status === 'OVERDUE' && loan.days_overdue > 0 ? (
                              <span className="num-tabular text-[11px] text-rose-600 dark:text-rose-400">
                                {loan.days_overdue}d late
                              </span>
                            ) : null}
                          </div>
                        </td>
                        {canManageLibrary ? (
                          <td className="px-4 py-3 text-right">
                            {loan.status !== 'RETURNED' ? (
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-xs"
                                disabled={busyId === loan.id}
                                onClick={() => void handleReturnLoan(loan)}
                              >
                                {busyId === loan.id ? 'Returning...' : 'Return Copy'}
                              </Button>
                            ) : (
                              <span className="text-[11px] text-sub">Completed</span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              className="crm-input w-56 px-3 py-1.5 text-xs"
              placeholder="Search title, subject, file..."
              value={materialSearch}
              onChange={(e) => setMaterialSearch(e.target.value)}
            />
            <div className="w-44">
              <Select
                ariaLabel="Filter by subject"
                value={materialSubjectFilter}
                options={[{ value: '', label: 'All Subjects' }, ...filterSubjects]}
                onChange={setMaterialSubjectFilter}
              />
            </div>
            <div className="w-40">
              <Select
                ariaLabel="Filter by grade level"
                value={materialGradeFilter}
                options={[
                  { value: '', label: 'All Grades' },
                  ...gradeLevels.map((g) => ({ value: g.id, label: g.name })),
                ]}
                onChange={setMaterialGradeFilter}
              />
            </div>
            <div className="w-44">
              <Select
                ariaLabel="Filter by department"
                value={materialDeptFilter}
                options={[{ value: '', label: 'All Departments' }, ...filterDepartments]}
                onChange={setMaterialDeptFilter}
              />
            </div>
            <ClearFiltersButton visible={hasMaterialFilters} onClick={clearMaterialFilters} />
          </div>

          <Card className="overflow-hidden">
            {materials.length === 0 ? (
              <div className="p-5">
                <EmptyState>
                  {isPortalUser
                    ? 'No PDF study materials are published for your grade and department yet.'
                    : 'No PDF study materials match your filters.'}
                </EmptyState>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                      <th className="px-4 py-3">Study Material (PDF)</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Grade &amp; Department</th>
                      <th className="px-4 py-3">Uploaded By</th>
                      <th className="px-4 py-3 text-right">File</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y crm-border text-xs">
                    {materials.map((mat) => {
                      const canDelete =
                        canManageLibrary || (isTeacher && mat.uploaded_by_id === user?.id)
                      return (
                        <tr key={mat.id} className="crm-hover">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-main">{mat.title}</div>
                            <div className="mt-0.5 text-[11px] text-sub">
                              {mat.original_filename} ·{' '}
                              <span className="num-tabular">{formatFileSize(mat.file_size)}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-body">{mat.subject_name}</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="info">{mat.grade_level_name}</Badge>
                              <Badge tone="neutral">
                                {mat.department_name || 'All Departments'}
                              </Badge>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-body">{mat.uploaded_by_name}</div>
                            <div className="mt-0.5 num-tabular text-[11px] text-sub">
                              {formatMonroviaDate(mat.created_at)}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-xs"
                                disabled={busyId === mat.id}
                                onClick={() => void handleOpenPdf(mat, false)}
                              >
                                View
                              </Button>
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-xs"
                                disabled={busyId === mat.id}
                                onClick={() => void handleOpenPdf(mat, true)}
                              >
                                Download
                              </Button>
                              {canDelete ? (
                                <Button
                                  variant="secondary"
                                  className="px-2.5 py-1 text-xs"
                                  disabled={busyId === mat.id}
                                  onClick={() => setConfirmDeleteMaterial(mat)}
                                >
                                  Delete
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      <BookModal
        open={bookModalOpen}
        book={editingBook}
        campuses={campuses}
        gradeLevels={gradeLevels}
        defaultCampusId={user?.campus_id ?? undefined}
        onClose={() => {
          setBookModalOpen(false)
          setEditingBook(null)
        }}
        onSaved={() => void loadWorkspace()}
      />

      <IssueLoanModal
        open={issueModalOpen}
        books={books}
        initialBook={issueInitialBook}
        onClose={() => {
          setIssueModalOpen(false)
          setIssueInitialBook(null)
        }}
        onIssued={() => void loadWorkspace()}
      />

      <UploadMaterialModal
        open={uploadModalOpen}
        options={uploadOptions}
        onClose={() => setUploadModalOpen(false)}
        onUploaded={() => void loadWorkspace()}
      />

      <ConfirmDialog
        open={confirmDeleteBook !== null}
        title="Delete library book?"
        message={
          confirmDeleteBook
            ? `Remove "${confirmDeleteBook.title}" (${confirmDeleteBook.code}) from ${confirmDeleteBook.campus_name}? Books with loan history cannot be deleted.`
            : ''
        }
        confirmLabel="Delete book"
        destructive
        busy={confirmDeleteBook !== null && busyId === confirmDeleteBook.id}
        onClose={() => setConfirmDeleteBook(null)}
        onConfirm={() => void handleDeleteBook()}
      />

      <ConfirmDialog
        open={confirmDeleteMaterial !== null}
        title="Delete study PDF?"
        message={
          confirmDeleteMaterial
            ? `Delete "${confirmDeleteMaterial.title}"? Students will no longer be able to view or download this PDF.`
            : ''
        }
        confirmLabel="Delete PDF"
        destructive
        busy={confirmDeleteMaterial !== null && busyId === confirmDeleteMaterial.id}
        onClose={() => setConfirmDeleteMaterial(null)}
        onConfirm={() => void handleDeleteMaterial()}
      />
    </div>
  )
}
