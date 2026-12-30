import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Avatar } from '../components/Avatar.tsx'
import { Badge } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { ClearFiltersButton } from '../components/ClearFiltersButton.tsx'
import { DatePicker } from '../components/DatePicker.tsx'
import { PortalAccountBlock } from '../components/account/PortalAccountBlock.tsx'
import { Drawer } from '../components/Drawer.tsx'
import { EmptyState, ErrorState } from '../components/EmptyState.tsx'
import { LoadingState } from '../components/LoadingState.tsx'
import { DirectoryRowMenu, type DirectoryRowMenuTarget } from '../components/DirectoryRowMenu.tsx'
import { ArrowRightIcon } from '../components/Icons.tsx'
import { Modal } from '../components/Modal.tsx'
import { Select } from '../components/Select.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { pushToast } from '../hooks/useToasts.ts'
import { fieldText, isApiError } from '../service/apiClient.ts'
import { downloadStudentReportCard, downloadStudentTranscript, type ReportScope } from '../service/grades.ts'
import {
  fetchLibraryLoans,
  returnLibraryLoan,
  type LibraryLoanRecord,
} from '../service/library.ts'
import { AssignStudentModal } from '../components/transport/AssignStudentModal.tsx'
import {
  fetchBusRoutes,
  removeBusAssignment,
  type BusRouteRecord,
} from '../service/transport.ts'
import { fetchParents, type GuardianRecord } from '../service/parents.ts'
import { formatIsoDate, formatMonroviaDate, formatMonroviaDateTime } from '../utils/datetime.ts'
import { ClinicVisitsTab } from '../components/clinic/ClinicVisitsTab.tsx'
import { LogClinicVisitModal } from '../components/clinic/LogClinicVisitModal.tsx'
import { dispositionTone } from '../components/clinic/clinicBadges.ts'
import {
  fetchStudentClinicVisits,
  type ClinicVisitRecord,
} from '../service/clinic.ts'
import {
  fetchClassrooms,
  type ClassroomRecord,
} from '../service/classes.ts'
import {
  fetchAcademicYears,
  fetchCampuses,
  fetchGradeLevels,
  type CampusRecord,
  type GradeLevel,
  type MarkingPeriod,
} from '../service/settings.ts'
import {
  addConduct,
  createPickup,
  deletePickup,
  enrollStudent,
  fetchConduct,
  fetchPickups,
  fetchStudent,
  fetchStudents,
  fetchWelfare,
  saveStudent,
  saveWelfare,
  sendStudentInvite,
  withdrawStudent,
  type ConductRecord,
  type PickupRecord,
  type StudentRecord,
  type StudentSummary,
  type WelfareRecord,
} from '../service/students.ts'

const INSPECTOR_TABS = [
  { id: 'profile', label: 'Profile & Academics' },
  { id: 'welfare', label: 'Welfare & Pickup' },
  { id: 'conduct', label: 'Conduct & Notes' },
  { id: 'library', label: 'Library' },
  { id: 'account', label: 'Account' },
]

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'honor_roll', label: 'Honor Roll' },
  { value: 'at_risk', label: 'At Risk' },
  { value: 'waec_candidate', label: 'WAEC Candidate' },
  { value: 'withdrawn', label: 'Withdrawn' },
  { value: 'graduated', label: 'Graduated' },
]

function dash(value: string | number | null | undefined) {
  if (value == null || value === '') return '—'
  return String(value)
}

function formatGuardianLabel(fullName: string, phone: string) {
  return phone ? `${fullName} (${phone})` : fullName
}

function guardianOptions(
  guardians: GuardianRecord[],
  current: StudentRecord['primary_guardian'],
) {
  const options = guardians.map((row) => ({
    value: row.id,
    label: formatGuardianLabel(row.full_name, row.phone),
  }))
  if (current && !options.some((row) => row.value === current.id)) {
    options.unshift({
      value: current.id,
      label: formatGuardianLabel(current.full_name, current.phone),
    })
  }
  return [{ value: '', label: 'No primary guardian' }, ...options]
}

function statusTone(status: string) {
  if (status === 'honor_roll') return 'success' as const
  if (status === 'at_risk') return 'danger' as const
  if (status === 'withdrawn') return 'neutral' as const
  if (status === 'graduated') return 'info' as const
  return 'neutral' as const
}

const INSPECTOR_TAB_IDS = new Set(INSPECTOR_TABS.map((tab) => tab.id))

const STUDENTS_VIEW_TABS = [
  { id: 'roster', label: 'Roster' },
  { id: 'clinic', label: 'Clinic' },
]

export function StudentsScreen() {
  const { studentId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const role = user?.role ?? ''
  const canEnroll = role === 'principal' || role === 'registrar'
  const canEditProfile = canEnroll
  const view = searchParams.get('view') === 'clinic' ? 'clinic' : 'roster'

  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [rows, setRows] = useState<StudentRecord[]>([])
  const [summary, setSummary] = useState<StudentSummary | null>(null)
  const [count, setCount] = useState(0)
  const q = searchParams.get('q') || ''
  const campusId = searchParams.get('campus') || ''
  const divisionId = searchParams.get('division') || ''
  const gradeId = searchParams.get('grade') || ''
  const classroomId = searchParams.get('section') || searchParams.get('classroom') || ''
  const status = searchParams.get('status') || ''
  const catchment = searchParams.get('catchment') || ''
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1)
  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [grades, setGrades] = useState<GradeLevel[]>([])
  const [classrooms, setClassrooms] = useState<ClassroomRecord[]>([])
  const [enrollOpen, setEnrollOpen] = useState(false)
  const [active, setActive] = useState<StudentRecord | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [menu, setMenu] = useState<DirectoryRowMenuTarget | null>(null)
  const rawTab = searchParams.get('tab') || 'profile'
  const inspectorTab = INSPECTOR_TAB_IDS.has(rawTab) ? rawTab : 'profile'

  function patchFilters(patch: Record<string, string | number | null | undefined>) {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(patch)) {
      if (value == null || value === '' || (key === 'page' && Number(value) <= 1)) next.delete(key)
      else next.set(key, String(value))
    }
    setSearchParams(next, { replace: true })
  }

  function setInspectorTab(id: string) {
    const next = new URLSearchParams(searchParams)
    if (id === 'profile') next.delete('tab')
    else next.set('tab', id)
    setSearchParams(next, { replace: true })
  }

  const pageSize = 50
  const pageCount = Math.max(1, Math.ceil(count / pageSize))

  const divisionOptions = useMemo(() => {
    const byId = new Map<string, string>()
    for (const grade of grades) {
      if (grade.division_id && grade.division) byId.set(grade.division_id, grade.division)
    }
    return [
      { value: '', label: 'All Divisions' },
      ...[...byId.entries()].map(([id, name]) => ({ value: id, label: name })),
    ]
  }, [grades])

  const gradeOptions = useMemo(() => {
    const filtered = divisionId
      ? grades.filter((grade) => grade.division_id === divisionId)
      : grades
    return [
      { value: '', label: 'All Grades' },
      ...filtered.map((grade) => ({ value: grade.id, label: grade.name })),
    ]
  }, [grades, divisionId])

  const classroomOptions = useMemo(() => {
    let list = classrooms
    if (campusId) list = list.filter((row) => row.campus_id === campusId)
    if (gradeId) list = list.filter((row) => row.grade_level.id === gradeId)
    if (divisionId) {
      const divName = divisionOptions.find((opt) => opt.value === divisionId)?.label
      if (divName) list = list.filter((row) => row.grade_level.division === divName)
    }
    return [
      { value: '', label: 'All Sections' },
      ...list.map((row) => ({ value: row.id, label: row.name })),
    ]
  }, [classrooms, campusId, gradeId, divisionId, divisionOptions])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [campusRows, gradeRows, classRows] = await Promise.all([
          fetchCampuses(),
          fetchGradeLevels(),
          fetchClassrooms(),
        ])
        if (cancelled) return
        setCampuses(campusRows)
        setGrades(gradeRows)
        setClassrooms(classRows)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  function refreshList() {
    setReady(false)
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const data = await fetchStudents({
          q: q.trim() || undefined,
          campus: campusId || undefined,
          division: divisionId || undefined,
          grade: gradeId || undefined,
          classroom: classroomId || undefined,
          status: status || undefined,
          catchment: catchment || undefined,
          page,
          page_size: pageSize,
        })
        if (cancelled) return
        setRows(data.results)
        setSummary(data.summary)
        setCount(data.count)
        setFailed(false)
        setReady(true)
      } catch (err) {
        if (!cancelled) {
          setRows([])
          setSummary(null)
          setCount(0)
          setFailed(true)
          setReady(true)
          pushToast(isApiError(err) ? err.detail : 'Could not load students.', 'danger')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [q, campusId, divisionId, gradeId, classroomId, status, catchment, page, reloadKey])

  useEffect(() => {
    if (!studentId) return
    let cancelled = false
    ;(async () => {
      try {
        const row = await fetchStudent(studentId)
        if (!cancelled) setActive(row)
      } catch {
        if (!cancelled) {
          setActive(null)
          pushToast('Student was not found.', 'warn')
          navigate('/students', { replace: true })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [studentId, navigate, reloadKey])

  function openStudent(id: string) {
    const next = searchParams.toString()
    navigate(next ? `/students/${id}?${next}` : `/students/${id}`)
  }

  function closeInspector() {
    setActive(null)
    const next = new URLSearchParams(searchParams)
    next.delete('tab')
    const qs = next.toString()
    navigate(qs ? `/students?${qs}` : '/students')
  }

  function setViewTab(id: string) {
    const next = new URLSearchParams(searchParams)
    if (id === 'roster') next.delete('view')
    else next.set('view', id)
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    if (!studentId && searchParams.has('tab')) {
      const next = new URLSearchParams(searchParams)
      next.delete('tab')
      setSearchParams(next, { replace: true })
    }
  }, [studentId, searchParams, setSearchParams])

  return (
    <section className="space-y-5 w-full">
      <div className="space-y-3 border-b crm-border pb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-main">Students Directory</h1>
            <p className="mt-0.5 text-xs text-sub">
              Nursery through Grade 12 student roster, welfare &amp; pickup authorization, conduct, and exam
              clearance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Subtabs tabs={STUDENTS_VIEW_TABS} value={view} onChange={setViewTab} />
            <GojoAiButton
              pane="students"
              subtab={view}
              variant="secondary"
              tooltip={view === 'clinic' ? 'Ask Gojo about clinic alerts' : 'Ask Gojo about students'}
            />
            {canEnroll && view === 'roster' ? (
              <Button className="shrink-0 px-3 py-1.5 text-xs" onClick={() => setEnrollOpen(true)}>
                + Enroll Student
              </Button>
            ) : null}
          </div>
        </div>
        {view === 'roster' ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={q}
            onChange={(event) => {
              refreshList()
              patchFilters({ q: event.target.value, page: 1 })
            }}
            placeholder="Search students or ID..."
            className="crm-input w-44 px-3 py-1.5 text-xs"
          />
          <div className="w-40">
            <Select
              value={campusId}
              ariaLabel="Campus filter"
              onChange={(value) => {
                refreshList()
                patchFilters({ campus: value, page: 1 })
              }}
              options={[{ value: '', label: 'All Campuses' }, ...campuses.map((row) => ({ value: row.id, label: row.name }))]}
            />
          </div>
          <div className="w-40">
            <Select
              value={divisionId}
              ariaLabel="Division filter"
              onChange={(value) => {
                refreshList()
                patchFilters({ division: value, grade: '', page: 1 })
              }}
              options={divisionOptions}
            />
          </div>
          <div className="w-36">
            <Select
              value={gradeId}
              ariaLabel="Grade filter"
              onChange={(value) => {
                refreshList()
                patchFilters({ grade: value, page: 1 })
              }}
              options={gradeOptions}
            />
          </div>
          <div className="w-36">
            <Select
              value={classroomId}
              ariaLabel="Section filter"
              onChange={(value) => {
                refreshList()
                patchFilters({ section: value, classroom: null, page: 1 })
              }}
              options={classroomOptions}
            />
          </div>
          <div className="w-40">
            <Select
              value={status}
              ariaLabel="Status filter"
              onChange={(value) => {
                refreshList()
                patchFilters({ status: value, page: 1 })
              }}
              options={STATUS_OPTIONS}
            />
          </div>
          <ClearFiltersButton
            visible={Boolean(q || campusId || divisionId || gradeId || classroomId || status || catchment)}
            onClick={() => {
              refreshList()
              patchFilters({
                q: null,
                campus: null,
                division: null,
                grade: null,
                section: null,
                classroom: null,
                status: null,
                catchment: null,
                page: 1,
              })
            }}
          />
        </div>
        ) : null}
      </div>

      {view === 'clinic' ? (
        <ClinicVisitsTab
          campuses={campuses}
          onOpenStudent={openStudent}
          reloadSignal={reloadKey}
        />
      ) : (
      <>
      {failed ? (
        <ErrorState
          onRetry={() => {
            refreshList()
            setReloadKey((value) => value + 1)
          }}
        >
          Could not load students.
        </ErrorState>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        {[
          ['Visible Students', ready ? dash(summary?.total) : '—'],
          ['Honor Roll (≥85%)', ready ? dash(summary?.honor_roll) : '—'],
          ['At Risk (<70%)', ready ? dash(summary?.at_risk) : '—'],
          ['Exam Cleared', ready ? `${dash(summary?.exam_cleared)} / ${dash(summary?.total)}` : '—'],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <div className="text-xs text-sub">{label}</div>
            <div className="num-tabular mt-1 text-xl font-bold text-main">{value}</div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Division &amp; Grade</th>
                <th className="px-4 py-3">Guardian</th>
                <th className="px-4 py-3">Attendance</th>
                <th className="px-4 py-3">Yearly Avg</th>
                <th className="px-4 py-3">Exam Clearance</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y crm-border text-xs">
              {!ready ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sub">
                    Loading students.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sub">
                    No students match this filter.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    className="crm-hover cursor-pointer"
                    onClick={() => openStudent(row.id)}
                    onContextMenu={(event) => {
                      event.preventDefault()
                      setMenu({
                        type: 'student',
                        id: row.id,
                        label: row.student_code,
                        x: event.clientX,
                        y: event.clientY,
                      })
                    }}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={row.photo_url} name={row.full_name} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-main">{row.full_name}</div>
                          <div className="text-[11px] text-sub">{row.student_code}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-main">{dash(row.classroom_name || row.grade)}</div>
                      {row.session ? (
                        <div className="text-[11px] text-sub">
                          {row.session === 'evening' ? 'Evening' : 'Morning'}
                        </div>
                      ) : null}
                      <div className="text-[11px] text-sub">{dash(row.division)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-body">{row.primary_guardian?.full_name ?? '—'}</div>
                      {row.primary_guardian?.phone ? (
                        <div className="text-[11px] text-sub">{row.primary_guardian.phone}</div>
                      ) : null}
                    </td>
                    <td className="num-tabular px-4 py-3 text-main">
                      {row.attendance_pct == null ? '—' : `${row.attendance_pct}%`}
                    </td>
                    <td className="num-tabular px-4 py-3 font-semibold text-main">
                      {row.academic_yearly_avg_pct == null ? '—' : `${row.academic_yearly_avg_pct.toFixed(2)}%`}
                    </td>
                    <td className="px-4 py-3">
                      {row.exam_clearance ? (
                        <Badge tone="success">{row.exam_clearance}</Badge>
                      ) : (
                        <span className="text-sub">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="secondary"
                        className="px-2.5 py-1 text-[11px]"
                        onClick={(event) => {
                          event.stopPropagation()
                          openStudent(row.id)
                        }}
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t crm-border px-4 py-3 text-xs">
          <span className="text-sub num-tabular">
            {count} students · page {page} of {pageCount}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="px-2.5 py-1 text-[11px]"
              disabled={page <= 1}
              onClick={() => {
                refreshList()
                patchFilters({ page: Math.max(1, page - 1) })
              }}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              className="px-2.5 py-1 text-[11px]"
              disabled={page >= pageCount}
              onClick={() => {
                refreshList()
                patchFilters({ page: Math.min(pageCount, page + 1) })
              }}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
      </>
      )}

      {enrollOpen ? (
        <EnrollModal
          key="enroll-open"
          open
          campuses={campuses}
          classrooms={classrooms}
          preferredCampusId={user?.campus_id ?? null}
          onClose={() => setEnrollOpen(false)}
          onCreated={() => {
            setEnrollOpen(false)
            refreshList()
            patchFilters({ page: 1 })
            setReloadKey((value) => value + 1)
          }}
        />
      ) : null}

      <DirectoryRowMenu
        target={menu}
        onClose={() => setMenu(null)}
        onOpen={(target) => openStudent(target.id)}
        onQuickNote={async (target, note) => {
          await addConduct(target.id, {
            note_type: 'homeroom_note',
            severity: 'low',
            description: note,
          })
          setReloadKey((value) => value + 1)
        }}
      />

      {studentId ? (
        active && active.id === studentId ? (
          <StudentInspectorDrawer
            key={active.id}
            open={Boolean(studentId)}
            student={active}
            tab={inspectorTab}
            onTab={setInspectorTab}
            canEditProfile={canEditProfile}
            campuses={campuses}
            classrooms={classrooms}
            onClose={closeInspector}
            onSaved={() => {
              refreshList()
              setReloadKey((value) => value + 1)
            }}
          />
        ) : (
          <Drawer open title="Student details" onClose={closeInspector}>
            <div className="space-y-4">
              <LoadingState variant="inline" label="Loading student record..." />
              <LoadingState variant="skeleton" rows={7} label="Loading student record..." />
            </div>
          </Drawer>
        )
      ) : null}
    </section>
  )
}

function defaultEnrollCampusId(
  campuses: CampusRecord[],
  preferredCampusId: string | null,
) {
  if (preferredCampusId && campuses.some((row) => row.id === preferredCampusId)) {
    return preferredCampusId
  }
  return campuses[0]?.id ?? ''
}

function EnrollModal({
  open,
  campuses,
  classrooms,
  preferredCampusId,
  onClose,
  onCreated,
}: {
  open: boolean
  campuses: CampusRecord[]
  classrooms: ClassroomRecord[]
  preferredCampusId: string | null
  onClose: () => void
  onCreated: () => void
}) {
  const [fullName, setFullName] = useState('')
  const [campusId, setCampusId] = useState(
    defaultEnrollCampusId(campuses, preferredCampusId),
  )
  const [classroomId, setClassroomId] = useState('')
  const [dob, setDob] = useState('')
  const [gender, setGender] = useState('female')
  const [catchment, setCatchment] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [guardianId, setGuardianId] = useState('')
  const [guardians, setGuardians] = useState<GuardianRecord[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const classroomChoices = classrooms
    .filter((row) => !campusId || row.campus_id === campusId)
    .map((row) => ({ value: row.id, label: `${row.name} · ${row.campus_name}` }))

  useEffect(() => {
    let cancelled = false
    void fetchParents({ page: 1, page_size: 100 }).then(
      (body) => {
        if (!cancelled) setGuardians(body.results)
      },
      () => {
        if (!cancelled) setGuardians([])
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const created = await enrollStudent({
        full_name: fullName.trim(),
        campus_id: campusId,
        classroom_id: classroomId,
        date_of_birth: dob,
        gender,
        catchment_zone: catchment.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        photo,
        primary_guardian_id: guardianId || undefined,
      })
      pushToast(`Enrolled ${created.full_name} as ${created.student_code}.`, 'success')
      onCreated()
    } catch (err) {
      setError(
        fieldText(err, 'full_name') ||
          fieldText(err, 'classroom_id') ||
          fieldText(err, 'date_of_birth') ||
          fieldText(err, 'primary_guardian_id') ||
          (isApiError(err) ? err.detail : 'Could not enroll student.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Enroll New Student"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-4 py-1.5 text-xs" onClick={onClose}>
            Cancel
          </Button>
          <Button className="px-4 py-1.5 text-xs" loading={busy} onClick={submit}>
            Enroll Student
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div>
          <label className="mb-1 block font-medium text-body">Student Full Name</label>
          <input
            className="crm-input w-full px-3 py-2"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="e.g. Comfort Kollie"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Campus</label>
            <Select
              ariaLabel="Enroll campus"
              value={campusId}
              onChange={(value) => {
                setCampusId(value)
                setClassroomId('')
              }}
              options={campuses.map((row) => ({ value: row.id, label: row.name }))}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Classroom</label>
            <Select
              ariaLabel="Enroll classroom"
              value={classroomId}
              onChange={setClassroomId}
              options={[{ value: '', label: 'Select classroom' }, ...classroomChoices]}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Date of Birth</label>
            <DatePicker ariaLabel="Date of birth" value={dob} onChange={setDob} />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Gender</label>
            <Select
              ariaLabel="Gender"
              value={gender}
              onChange={setGender}
              options={[
                { value: 'female', label: 'Female' },
                { value: 'male', label: 'Male' },
              ]}
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Primary Guardian</label>
          <Select
            ariaLabel="Primary guardian"
            value={guardianId}
            onChange={setGuardianId}
            options={[
              { value: '', label: 'No primary guardian' },
              ...guardians.map((row) => ({
                value: row.id,
                label: `${row.full_name} (${row.phone})`,
              })),
            ]}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-body">Email (optional)</label>
            <input
              type="email"
              className="crm-input w-full px-3 py-2"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="student@gojo.test"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-body">Phone (optional)</label>
            <input
              className="crm-input w-full px-3 py-2"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+231 77…"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Photo (optional)</label>
          <input
            type="file"
            accept="image/*"
            className="crm-input w-full px-3 py-2 text-xs"
            onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
          />
        </div>
        <div>
          <label className="mb-1 block font-medium text-body">Catchment zone (optional)</label>
          <input
            className="crm-input w-full px-3 py-2"
            value={catchment}
            onChange={(event) => setCatchment(event.target.value)}
            placeholder="e.g. Sinkor & Central"
          />
        </div>
        {error ? <p className="text-xs text-sub">{error}</p> : null}
      </div>
    </Modal>
  )
}

function StudentInspectorDrawer({
  open,
  student,
  tab,
  onTab,
  canEditProfile,
  campuses,
  classrooms,
  onClose,
  onSaved,
}: {
  open: boolean
  student: StudentRecord
  tab: string
  onTab: (id: string) => void
  canEditProfile: boolean
  campuses: CampusRecord[]
  classrooms: ClassroomRecord[]
  onClose: () => void
  onSaved: () => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [reportBusy, setReportBusy] = useState(false)
  const [reportNotice, setReportNotice] = useState('')
  const [fullName, setFullName] = useState(student.full_name)
  const [campusId, setCampusId] = useState(student.campus_id)
  const [classroomId, setClassroomId] = useState(student.classroom_id ?? '')
  const [status, setStatus] = useState(student.status)
  const [waec, setWaec] = useState(student.is_waec_candidate)
  const [dob, setDob] = useState(student.date_of_birth)
  const [gender, setGender] = useState(student.gender)
  const [catchment, setCatchment] = useState(student.catchment_zone)
  const [photo, setPhoto] = useState<File | null>(null)
  const [guardianId, setGuardianId] = useState(student.primary_guardian?.id ?? '')
  const [guardians, setGuardians] = useState<GuardianRecord[]>([])
  const [welfare, setWelfare] = useState<WelfareRecord | null>(null)
  const [pickups, setPickups] = useState<PickupRecord[]>([])
  const [notes, setNotes] = useState<ConductRecord[]>([])
  const [studentLoans, setStudentLoans] = useState<LibraryLoanRecord[]>([])
  const [returningLoanId, setReturningLoanId] = useState<string | null>(null)
  const [busRoutes, setBusRoutes] = useState<BusRouteRecord[]>([])
  const [busModalOpen, setBusModalOpen] = useState(false)
  const [busBusy, setBusBusy] = useState(false)
  const [clinicVisits, setClinicVisits] = useState<ClinicVisitRecord[]>([])
  const [canWriteClinic, setCanWriteClinic] = useState(false)
  const [clinicModalOpen, setClinicModalOpen] = useState(false)
  const [clinicReload, setClinicReload] = useState(0)
  const [pickupName, setPickupName] = useState('')
  const [pickupRelationship, setPickupRelationship] = useState('')
  const [pickupPhone, setPickupPhone] = useState('')
  const [pickupNote, setPickupNote] = useState('')
  const [noteType, setNoteType] = useState('merit')
  const [noteSeverity, setNoteSeverity] = useState('medium')
  const [noteText, setNoteText] = useState('')
  const [error, setError] = useState('')
  const [reportScope, setReportScope] = useState<ReportScope>('annual')
  const [reportPeriodId, setReportPeriodId] = useState('')
  const [markingPeriods, setMarkingPeriods] = useState<MarkingPeriod[]>([])
  const [portalOverride, setPortalOverride] = useState<{ id: string; value: string } | null>(null)
  const portalStatus =
    portalOverride?.id === student.id ? portalOverride.value : student.portal_status ?? 'not_invited'

  function setPortalStatus(value: string) {
    setPortalOverride({ id: student.id, value })
  }

  const gradeNumber = useMemo(() => {
    const name = student.grade || ''
    const match = name.match(/Grade\s+(\d+)/i)
    return match ? Number(match[1]) : null
  }, [student])

  const showWaec = gradeNumber === 9 || gradeNumber === 12
  const showTranscript = gradeNumber !== null && gradeNumber >= 10 && gradeNumber <= 12

  async function handleDownloadReportCard() {
    setReportBusy(true)
    setReportNotice('')
    try {
      await downloadStudentReportCard(student.id, {
        scope: reportScope,
        marking_period_id: reportScope === 'period' ? reportPeriodId || undefined : undefined,
      })
      pushToast('Report card PDF downloaded.', 'success')
    } catch (err) {
      const msg = isApiError(err) ? err.detail : 'Could not download report card.'
      if (isApiError(err) && err.code === 'clearance_hold') {
        setReportNotice(msg)
      }
      pushToast(msg, 'danger')
    } finally {
      setReportBusy(false)
    }
  }

  async function handleDownloadTranscript() {
    setReportBusy(true)
    setReportNotice('')
    try {
      await downloadStudentTranscript(student.id)
      pushToast('Official transcript PDF downloaded.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not download transcript.', 'danger')
    } finally {
      setReportBusy(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    void fetchParents({ page: 1, page_size: 100 }).then(
      (body) => {
        if (!cancelled) setGuardians(body.results)
      },
      () => {
        if (!cancelled) setGuardians([])
      },
    )
    void fetchAcademicYears().then(
      (yearRows) => {
        if (cancelled) return
        const current = yearRows.find((row) => row.is_current) ?? yearRows[0]
        const periods = current?.marking_periods ?? []
        setMarkingPeriods(periods)
        const active =
          periods.find((p) => p.is_active || p.id === current?.active_marking_period_id) ??
          periods.find((p) => !p.is_locked) ??
          periods[0]
        if (active) setReportPeriodId((prev) => prev || active.id)
      },
      () => {
        if (!cancelled) setMarkingPeriods([])
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  const canReadLibrary = [
    'principal',
    'registrar',
    'vice_principal_instruction',
    'vice_principal_student_affairs',
    'teacher',
    'support_staff',
  ].includes(user?.role ?? '')
  const canReturnLibrary = user?.role === 'principal' || user?.role === 'support_staff'
  const canViewTransport = [
    'principal',
    'registrar',
    'teacher',
    'support_staff',
    'parent',
    'student',
  ].includes(user?.role ?? '')
  const canManageTransport = user?.role === 'principal' || user?.role === 'support_staff'
  const isEnrolledStatus = ['active', 'honor_roll', 'at_risk'].includes(student.status)

  async function openBusAssignModal() {
    setBusModalOpen(true)
    try {
      const res = await fetchBusRoutes({
        campus: student.campus_id,
        status: 'active',
        page_size: 100,
      })
      setBusRoutes(res.results)
    } catch {
      setBusRoutes([])
    }
  }

  async function handleRemoveBusAssignment() {
    if (!student.bus_assignment) return
    setBusBusy(true)
    try {
      await removeBusAssignment(student.bus_assignment.id)
      pushToast('Removed student from bus route.', 'success')
      onSaved()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not remove bus assignment.', 'danger')
    } finally {
      setBusBusy(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [welfareRow, pickupRows, noteRows, loansRes] = await Promise.all([
          fetchWelfare(student.id),
          fetchPickups(student.id),
          fetchConduct(student.id),
          canReadLibrary
            ? fetchLibraryLoans({ student: student.id, page_size: 50 }).catch(() => null)
            : Promise.resolve(null),
        ])
        if (cancelled) return
        setWelfare(welfareRow)
        setPickups(pickupRows)
        setNotes(noteRows)
        setStudentLoans(loansRes?.results ?? [])
      } catch {
        if (!cancelled) setError('Could not load inspector details.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [student.id, canReadLibrary])

  useEffect(() => {
    let cancelled = false
    void fetchStudentClinicVisits(student.id)
      .then((res) => {
        if (cancelled) return
        setClinicVisits(res.results)
        setCanWriteClinic(res.can_write)
      })
      .catch(() => {
        if (cancelled) return
        setClinicVisits([])
        setCanWriteClinic(false)
      })
    return () => {
      cancelled = true
    }
  }, [student.id, clinicReload])

  async function handleReturnStudentLoan(loan: LibraryLoanRecord) {
    setReturningLoanId(loan.id)
    try {
      const updated = await returnLibraryLoan(loan.id)
      setStudentLoans((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      pushToast(`Returned ${loan.book_title}.`, 'success')
      onSaved()
    } catch (caught) {
      pushToast(isApiError(caught) ? caught.detail : 'Could not return book copy.', 'danger')
    } finally {
      setReturningLoanId(null)
    }
  }

  const classroomChoices = classrooms
    .filter((row) => !campusId || row.campus_id === campusId)
    .map((row) => ({ value: row.id, label: row.name }))

  async function saveProfile() {
    if (!canEditProfile) return
    try {
      await saveStudent(student.id, {
        full_name: fullName.trim(),
        campus_id: campusId,
        classroom_id: classroomId || null,
        status,
        is_waec_candidate: waec,
        date_of_birth: dob,
        gender,
        catchment_zone: catchment.trim(),
        photo,
        primary_guardian_id: guardianId,
      })
      setPhoto(null)
      pushToast('Student profile saved.', 'success')
      onSaved()
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not save student.')
    }
  }

  async function saveWelfareTab() {
    if (!student || !welfare) return
    try {
      const saved = await saveWelfare(student.id, {
        allergies: welfare.allergies,
        medical_notes: welfare.medical_notes,
        blood_group: welfare.blood_group,
        emergency_contact: welfare.emergency_contact,
      })
      setWelfare(saved)
      pushToast('Welfare saved.', 'success')
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not save welfare.')
    }
  }

  async function addPickupRow() {
    if (!student) return
    try {
      const row = await createPickup(student.id, {
        name: pickupName.trim(),
        relationship: pickupRelationship.trim(),
        phone: pickupPhone.trim(),
        id_note: pickupNote.trim(),
      })
      setPickups((current) => [...current, row])
      setPickupName('')
      setPickupRelationship('')
      setPickupPhone('')
      setPickupNote('')
      pushToast('Pickup person added.', 'success')
    } catch (err) {
      setError(
        fieldText(err, 'phone') || (isApiError(err) ? err.detail : 'Could not add pickup.'),
      )
    }
  }

  async function removePickup(id: string) {
    if (!student) return
    try {
      await deletePickup(student.id, id)
      setPickups((current) => current.filter((row) => row.id !== id))
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not remove pickup.')
    }
  }

  async function logNote() {
    if (!student) return
    try {
      const row = await addConduct(student.id, {
        note_type: noteType,
        severity: noteSeverity,
        description: noteText.trim(),
      })
      setNotes((current) => [row, ...current])
      setNoteText('')
      pushToast('Conduct note logged.', 'success')
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not log note.')
    }
  }

  async function withdraw() {
    if (!student || !canEditProfile) return
    try {
      await withdrawStudent(student.id)
      pushToast('Student withdrawn.', 'success')
      onSaved()
      onClose()
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not withdraw student.')
    }
  }

  return (
    <Drawer open={open} title={student.full_name} onClose={onClose}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-sub">{student.student_code}</span>
          {student.division ? <Badge tone="info">{student.division}</Badge> : null}
          <Badge tone={statusTone(student.status)}>{student.status_label}</Badge>
          {(student.scholarships ?? []).map((sch) => {
            const canFees = ['principal', 'business_manager', 'registrar'].includes(user?.role ?? '')
            const canVpAdmin = user?.role === 'vice_principal_administration'
            if (canFees) {
              return (
                <button
                  key={sch.id}
                  type="button"
                  title="View in Scholarships & Wards"
                  onClick={() => {
                    const q = new URLSearchParams({
                      tab: 'scholarships',
                      q: student.student_code,
                    })
                    onClose()
                    navigate(`/fees?${q.toString()}`)
                  }}
                >
                  <Badge tone="success">{sch.program_name}</Badge>
                </button>
              )
            }
            if (canVpAdmin) {
              return (
                <button
                  key={sch.id}
                  type="button"
                  onClick={() => {
                    onClose()
                    navigate(`/teachers?view=wards&q=${encodeURIComponent(student.student_code)}`)
                  }}
                >
                  <Badge tone="success">{sch.program_name}</Badge>
                </button>
              )
            }
            return (
              <Badge key={sch.id} tone="success">
                {sch.program_name}
              </Badge>
            )
          })}
          {student.staff_ward ? (() => {
            const isFlagged = student.staff_ward.status === 'STAFF_INACTIVE_REVIEW'
            const tone = isFlagged ? 'warn' : 'info'
            const label = isFlagged ? 'Ward Review Needed' : "Teacher's Ward"
            const canFees = ['principal', 'business_manager', 'registrar'].includes(user?.role ?? '')
            const canVpAdmin = user?.role === 'vice_principal_administration'
            if (canFees) {
              return (
                <button
                  type="button"
                  title="View Teacher's Ward assignment"
                  onClick={() => {
                    const q = new URLSearchParams({
                      tab: 'scholarships',
                      q: student.student_code,
                    })
                    if (isFlagged) q.set('ward_status', 'STAFF_INACTIVE_REVIEW')
                    onClose()
                    navigate(`/fees?${q.toString()}`)
                  }}
                >
                  <Badge tone={tone}>{label}</Badge>
                </button>
              )
            }
            if (canVpAdmin) {
              return (
                <button
                  type="button"
                  title="View in Staff Wards"
                  onClick={() => {
                    onClose()
                    navigate(`/teachers?view=wards&q=${encodeURIComponent(student.student_code)}`)
                  }}
                >
                  <Badge tone={tone}>{label}</Badge>
                </button>
              )
            }
            return <Badge tone={tone}>{label}</Badge>
          })() : null}
          {(student.overdue_loans_count ?? 0) > 0 ||
          studentLoans.some((loan) => loan.status === 'OVERDUE') ? (
            <button type="button" onClick={() => onTab('library')}>
              <Badge tone="danger">
                {student.overdue_loans_count ||
                  studentLoans.filter((loan) => loan.status === 'OVERDUE').length}{' '}
                Overdue Book
                {(student.overdue_loans_count ||
                  studentLoans.filter((loan) => loan.status === 'OVERDUE').length) > 1
                  ? 's'
                  : ''}
              </Badge>
            </button>
          ) : null}
        </div>
        <p className="text-xs text-sub">
          {dash(student.classroom_name)}
          {student.session ? ` · ${student.session === 'evening' ? 'Evening' : 'Morning'}` : ''} ·{' '}
          {dash(student.campus_name)}
        </p>

        <Subtabs tabs={INSPECTOR_TABS} value={tab} onChange={onTab} />

        {tab === 'profile' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5 rounded-lg p-3 text-center crm-subtle">
              <button
                type="button"
                disabled={!student.classroom_id}
                onClick={() => {
                  if (!student.classroom_id) return
                  const q = new URLSearchParams({
                    classroom: student.classroom_id,
                    campus: student.campus_id,
                  })
                  onClose()
                  navigate(`/attendance?${q.toString()}`)
                }}
                className="rounded-md px-1 py-0.5 text-center transition hover:bg-black/5 disabled:cursor-default disabled:hover:bg-transparent"
              >
                <div className="text-sub">Attendance</div>
                <div className="num-tabular mt-0.5 text-sm font-bold text-main">
                  {student.attendance_pct == null ? '—' : `${student.attendance_pct}%`}
                </div>
                {student.classroom_id ? (
                  <div className="inline-flex items-center justify-center gap-1 text-[10px] font-medium" style={{ color: 'var(--brand-text)' }}>
                    <span>Open register</span>
                    <ArrowRightIcon className="h-2.5 w-2.5 shrink-0" />
                  </div>
                ) : null}
              </button>
              <button
                type="button"
                disabled={!student.classroom_id}
                onClick={() => {
                  if (!student.classroom_id) return
                  const q = new URLSearchParams({
                    classroom: student.classroom_id,
                    subject: 'ALL',
                  })
                  onClose()
                  navigate(`/grades?${q.toString()}`)
                }}
                className="rounded-md px-1 py-0.5 text-center transition hover:bg-black/5 disabled:cursor-default disabled:hover:bg-transparent"
              >
                <div className="text-sub">Yearly Avg</div>
                <div className="num-tabular mt-0.5 text-sm font-bold text-main">
                  {student.academic_yearly_avg_pct == null ? '—' : `${student.academic_yearly_avg_pct.toFixed(2)}%`}
                </div>
                {student.classroom_id ? (
                  <div className="inline-flex items-center justify-center gap-1 text-[10px] font-medium" style={{ color: 'var(--brand-text)' }}>
                    <span>Open gradebook</span>
                    <ArrowRightIcon className="h-2.5 w-2.5 shrink-0" />
                  </div>
                ) : null}
              </button>
              <button
                type="button"
                disabled={
                  !['principal', 'business_manager', 'registrar', 'parent'].includes(
                    user?.role ?? '',
                  )
                }
                onClick={() => {
                  onClose()
                  navigate(`/fees?student=${encodeURIComponent(student.id)}`)
                }}
                className="rounded-md px-1 py-0.5 text-center transition hover:bg-black/5 disabled:cursor-default disabled:hover:bg-transparent"
              >
                <div className="text-sub">LRD Balance</div>
                <div className="num-tabular mt-0.5 text-sm font-bold text-main">
                  {student.lrd_balance_lrd == null ? '—' : `LRD ${student.lrd_balance_lrd}`}
                </div>
                {['principal', 'business_manager', 'registrar', 'parent'].includes(
                  user?.role ?? '',
                ) ? (
                  <div
                    className="inline-flex items-center justify-center gap-1 text-[10px] font-medium"
                    style={{ color: 'var(--brand-text)' }}
                  >
                    <span>
                      {student.exam_clearance === 'cleared'
                        ? 'Cleared · Fees'
                        : student.exam_clearance === 'conditional'
                          ? 'Conditional · Fees'
                          : 'Open fees'}
                    </span>
                    <ArrowRightIcon className="h-2.5 w-2.5 shrink-0" />
                  </div>
                ) : null}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-36">
                <Select
                  ariaLabel="Report card scope"
                  value={reportScope}
                  onChange={(value) => setReportScope(value as ReportScope)}
                  options={[
                    { value: 'annual', label: 'Annual' },
                    { value: 'semester_1', label: 'Semester 1' },
                    { value: 'semester_2', label: 'Semester 2' },
                    { value: 'period', label: 'Period' },
                  ]}
                />
              </div>
              {reportScope === 'period' && markingPeriods.length > 0 ? (
                <div className="w-40">
                  <Select
                    ariaLabel="Report card marking period"
                    value={reportPeriodId}
                    onChange={setReportPeriodId}
                    options={markingPeriods.map((p) => {
                      const tags = [p.is_active ? 'Active' : '', p.is_locked ? 'Locked' : ''].filter(Boolean)
                      return {
                        value: p.id,
                        label: tags.length ? `${p.label} (${tags.join(' · ')})` : p.label,
                      }
                    })}
                  />
                </div>
              ) : null}
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                disabled={reportBusy}
                onClick={() => void handleDownloadReportCard()}
              >
                Report Card (PDF)
              </Button>
              {showTranscript ? (
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  disabled={reportBusy}
                  onClick={() => void handleDownloadTranscript()}
                >
                  Official Transcript (PDF)
                </Button>
              ) : null}
            </div>
            {reportNotice ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-main">
                {reportNotice}
              </div>
            ) : null}
            <div className="flex items-center gap-3">
              <Avatar src={student.photo_url} name={student.full_name} size="lg" />
              {canEditProfile ? (
                <label className="block flex-1 space-y-1">
                  <span className="font-medium text-body">Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="crm-input w-full px-3 py-2 text-xs"
                    onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
                  />
                </label>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block font-medium text-body">Full Name</label>
              <input
                className="crm-input w-full px-3 py-2"
                value={fullName}
                disabled={!canEditProfile}
                onChange={(event) => setFullName(event.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-body">Campus</label>
                <Select ariaLabel="Select"
                  value={campusId}
                  disabled={!canEditProfile}
                  onChange={(value) => {
                    setCampusId(value)
                    setClassroomId('')
                  }}
                  options={campuses.map((row) => ({ value: row.id, label: row.name }))}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-body">Classroom</label>
                <Select ariaLabel="Select"
                  value={classroomId}
                  disabled={!canEditProfile}
                  onChange={setClassroomId}
                  options={[{ value: '', label: 'Unassigned' }, ...classroomChoices]}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-body">Date of Birth</label>
                <DatePicker ariaLabel="Student date of birth" value={dob} onChange={setDob} disabled={!canEditProfile} />
              </div>
              <div>
                <label className="mb-1 block font-medium text-body">Academic Status</label>
                <Select ariaLabel="Select"
                  value={status}
                  disabled={!canEditProfile}
                  onChange={setStatus}
                  options={STATUS_OPTIONS.filter((row) => row.value && row.value !== 'waec_candidate')}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-body">Gender</label>
                <Select ariaLabel="Select"
                  value={gender}
                  disabled={!canEditProfile}
                  onChange={setGender}
                  options={[
                    { value: 'female', label: 'Female' },
                    { value: 'male', label: 'Male' },
                  ]}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-body">Catchment</label>
                <input
                  className="crm-input w-full px-3 py-2"
                  value={catchment}
                  disabled={!canEditProfile}
                  onChange={(event) => setCatchment(event.target.value)}
                />
              </div>
            </div>
            {showWaec ? (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={waec}
                  disabled={!canEditProfile}
                  onChange={(event) => setWaec(event.target.checked)}
                />
                <span className="font-medium text-body">WAEC candidate</span>
              </label>
            ) : null}
            <div>
              <label className="mb-1 block font-medium text-body">Primary Guardian</label>
              <Select
                ariaLabel="Primary guardian"
                value={guardianId}
                disabled={!canEditProfile}
                onChange={setGuardianId}
                options={guardianOptions(guardians, student.primary_guardian)}
              />
            </div>
            {canEditProfile ? (
              <div className="flex gap-2 pt-1">
                <Button className="px-3 py-1.5 text-xs" onClick={saveProfile}>
                  Save Student
                </Button>
                <Button variant="secondary" className="px-3 py-1.5 text-xs text-rose-600" onClick={withdraw}>
                  Withdraw
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === 'welfare' ? (
          <div className="space-y-3">
            {welfare ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-body">Blood Group</label>
                    <input
                      className="crm-input w-full px-3 py-2"
                      value={welfare.blood_group}
                      onChange={(event) =>
                        setWelfare({ ...welfare, blood_group: event.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-body">Emergency Phone</label>
                    <input
                      className="crm-input w-full px-3 py-2"
                      value={welfare.emergency_contact}
                      onChange={(event) =>
                        setWelfare({ ...welfare, emergency_contact: event.target.value })
                      }
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-body">Allergies</label>
                  <textarea
                    className="crm-input w-full p-2.5 text-xs"
                    rows={2}
                    value={welfare.allergies}
                    onChange={(event) => setWelfare({ ...welfare, allergies: event.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-body">Medical Notes</label>
                  <textarea
                    className="crm-input w-full p-2.5 text-xs"
                    rows={2}
                    value={welfare.medical_notes}
                    onChange={(event) =>
                      setWelfare({ ...welfare, medical_notes: event.target.value })
                    }
                  />
                </div>
                <Button className="px-3 py-1.5 text-xs" onClick={saveWelfareTab}>
                  Save Welfare
                </Button>
              </>
            ) : (
              <LoadingState variant="skeleton" rows={4} label="Loading welfare..." />
            )}

            <div className="border-t crm-border pt-3 space-y-2">
              <div className="font-semibold text-main">Authorized Pickup Persons</div>
              {pickups.length === 0 ? <EmptyState>No authorized pickups yet.</EmptyState> : null}
              {pickups.map((row) => (
                <div key={row.id} className="flex items-start justify-between gap-2 rounded-lg p-2.5 crm-subtle">
                  <div>
                    <div className="font-medium text-main">{row.name}</div>
                    <div className="text-[11px] text-sub">
                      {row.relationship} · {row.phone}
                      {row.id_note ? ` · ${row.id_note}` : ''}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    className="px-2 py-1 text-[11px]"
                    onClick={() => removePickup(row.id)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-2">
                <input
                  className="crm-input px-2.5 py-1.5 text-xs"
                  placeholder="Name"
                  value={pickupName}
                  onChange={(event) => setPickupName(event.target.value)}
                />
                <input
                  className="crm-input px-2.5 py-1.5 text-xs"
                  placeholder="Relationship"
                  value={pickupRelationship}
                  onChange={(event) => setPickupRelationship(event.target.value)}
                />
                <input
                  className="crm-input px-2.5 py-1.5 text-xs"
                  placeholder="+231 phone"
                  value={pickupPhone}
                  onChange={(event) => setPickupPhone(event.target.value)}
                />
                <input
                  className="crm-input px-2.5 py-1.5 text-xs"
                  placeholder="ID note"
                  value={pickupNote}
                  onChange={(event) => setPickupNote(event.target.value)}
                />
              </div>
              <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={addPickupRow}>
                Add Pickup
              </Button>
            </div>

            <div className="border-t crm-border pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-main">School Bus Route</div>
                <div className="flex items-center gap-1.5">
                  {canViewTransport ? (
                    <Button
                      variant="secondary"
                      className="px-2.5 py-1 text-[11px]"
                      onClick={() => {
                        onClose()
                        navigate('/transport')
                      }}
                    >
                      Bus Routes
                    </Button>
                  ) : null}
                  {canManageTransport && isEnrolledStatus ? (
                    student.bus_assignment ? (
                      <>
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          onClick={openBusAssignModal}
                          disabled={busBusy}
                        >
                          Change Route / Stop
                        </Button>
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          onClick={handleRemoveBusAssignment}
                          disabled={busBusy}
                        >
                          Remove
                        </Button>
                      </>
                    ) : (
                      <Button
                        className="px-2.5 py-1 text-[11px]"
                        onClick={openBusAssignModal}
                      >
                        Assign Bus Route
                      </Button>
                    )
                  ) : null}
                </div>
              </div>

              {student.bus_assignment ? (
                <div className="space-y-1.5 rounded-lg p-3 crm-subtle text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="info">{student.bus_assignment.route_code}</Badge>
                      <span className="font-semibold text-main">
                        {student.bus_assignment.route_name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone="neutral">{student.bus_assignment.vehicle_plate}</Badge>
                      {student.bus_assignment.over_capacity_approved ? (
                        <Badge tone="warn">Principal Override</Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-body">
                    Stop #{student.bus_assignment.stop_order}: {student.bus_assignment.stop_name}
                    {' · '}
                    <span className="num-tabular text-sub">
                      Pickup {student.bus_assignment.pickup_time ?? '—'} / Drop-off{' '}
                      {student.bus_assignment.dropoff_time ?? '—'}
                    </span>
                  </div>
                  <div className="text-[11px] text-sub">
                    Driver: {student.bus_assignment.driver_name} (
                    {student.bus_assignment.driver_phone})
                    {student.bus_assignment.conductor_name
                      ? ` · Conductor: ${student.bus_assignment.conductor_name}${
                          student.bus_assignment.conductor_phone
                            ? ` (${student.bus_assignment.conductor_phone})`
                            : ''
                        }`
                      : ''}
                  </div>
                </div>
              ) : (
                <EmptyState>No school bus route assigned.</EmptyState>
              )}
            </div>

            <div className="border-t crm-border pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-main">Campus Clinic / Infirmary History</div>
                {canWriteClinic ? (
                  <Button
                    variant="primary"
                    className="px-2.5 py-1 text-[11px]"
                    onClick={() => setClinicModalOpen(true)}
                  >
                    + Log Clinic Visit
                  </Button>
                ) : null}
              </div>
              {welfare?.allergies?.trim() ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11px] text-rose-800 dark:text-rose-200"
                >
                  <span className="font-semibold">Allergy Alert:</span> {welfare.allergies}
                  {welfare.blood_group ? ` · Blood Group ${welfare.blood_group}` : ''}
                </div>
              ) : null}
              {clinicVisits.length === 0 ? (
                <EmptyState>No clinic visits logged for this student.</EmptyState>
              ) : (
                <div className="space-y-2">
                  {clinicVisits.map((visit) => (
                    <div key={visit.id} className="space-y-1 rounded-lg p-2.5 crm-subtle">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <Badge tone={dispositionTone(visit.disposition)}>
                          {visit.disposition_label}
                        </Badge>
                        <span className="num-tabular text-[11px] text-sub">
                          {formatMonroviaDateTime(visit.visited_at)}
                        </span>
                      </div>
                      <div className="font-medium text-main">{visit.complaint}</div>
                      {visit.vital_notes ? (
                        <div className="text-[11px] text-sub">Vitals: {visit.vital_notes}</div>
                      ) : null}
                      {visit.treatment ? (
                        <div className="text-[11px] text-body">Care: {visit.treatment}</div>
                      ) : null}
                      <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5 text-[10px] text-sub">
                        <span>Logged by {visit.recorded_by_name}</span>
                        <span>
                          {visit.guardian_notified ? 'Guardian notified' : 'Guardian not notified'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {clinicModalOpen ? (
          <LogClinicVisitModal
            open
            preselectedStudent={{
              id: student.id,
              full_name: student.full_name,
              student_code: student.student_code,
              campus_name: student.campus_name,
              classroom_name: student.classroom_name,
            }}
            onClose={() => setClinicModalOpen(false)}
            onSaved={() => {
              setClinicReload((k) => k + 1)
              onSaved()
            }}
          />
        ) : null}

        <AssignStudentModal
          open={busModalOpen}
          routes={busRoutes}
          preselectedStudent={{
            id: student.id,
            full_name: student.full_name,
            student_code: student.student_code,
            campus_id: student.campus_id,
          }}
          existingAssignment={student.bus_assignment ?? null}
          canOverrideCapacity={user?.role === 'principal'}
          onClose={() => setBusModalOpen(false)}
          onSaved={onSaved}
        />

        {tab === 'library' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs text-sub">
                Active and past textbook loans for {student.full_name}.
              </div>
              {canReadLibrary ? (
                <Button
                  variant="secondary"
                  className="px-2.5 py-1 text-xs"
                  onClick={() => {
                    onClose()
                    navigate(`/library?tab=loans&student=${encodeURIComponent(student.id)}`)
                  }}
                >
                  Open Library
                </Button>
              ) : null}
            </div>
            {!canReadLibrary ? (
              <EmptyState>Library loan records are visible to library and academic staff.</EmptyState>
            ) : studentLoans.length === 0 ? (
              <EmptyState>No library loans recorded for this student.</EmptyState>
            ) : (
              <div className="space-y-2">
                {studentLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-2.5 crm-subtle"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-main">{loan.book_title}</div>
                      <div className="mt-0.5 text-[11px] text-sub">
                        <span className="num-tabular">{loan.book_code}</span> · Due{' '}
                        <span className="num-tabular">{formatIsoDate(loan.due_date)}</span>
                        {loan.returned_at
                          ? ` · Returned ${formatMonroviaDate(loan.returned_at)}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={
                          loan.status === 'OVERDUE'
                            ? 'danger'
                            : loan.status === 'RETURNED'
                              ? 'success'
                              : 'info'
                        }
                      >
                        {loan.status === 'OVERDUE' && loan.days_overdue > 0
                          ? `Overdue (${loan.days_overdue}d)`
                          : loan.status_label}
                      </Badge>
                      {canReturnLibrary && loan.status !== 'RETURNED' ? (
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-xs"
                          disabled={returningLoanId === loan.id}
                          onClick={() => void handleReturnStudentLoan(loan)}
                        >
                          {returningLoanId === loan.id ? 'Returning...' : 'Return'}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'account' ? (
          <PortalAccountBlock
            kind="student"
            recordId={student.id}
            fullName={student.full_name}
            email={student.email ?? ''}
            phone={student.phone ?? ''}
            portalStatus={portalStatus}
            userId={student.user_id}
            loginHint={student.student_code}
            canEdit={canEditProfile}
            canInvite={canEditProfile}
            inactive={student.status === 'withdrawn' || student.status === 'graduated'}
            onInvite={async () => {
              const row = await sendStudentInvite(student.id)
              setPortalStatus(row.portal_status)
              pushToast('Portal invite sent.', 'success')
              onSaved()
            }}
            onSaved={onSaved}
          />
        ) : null}

        {tab === 'conduct' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Select ariaLabel="Select"
                value={noteType}
                onChange={setNoteType}
                options={[
                  { value: 'merit', label: 'Merit' },
                  { value: 'incident', label: 'Incident' },
                  { value: 'homeroom_note', label: 'Homeroom Note' },
                ]}
              />
              <Select ariaLabel="Select"
                value={noteSeverity}
                onChange={setNoteSeverity}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                ]}
              />
              <input
                className="crm-input flex-1 px-3 py-1.5 text-xs"
                placeholder="Log conduct note..."
                value={noteText}
                onChange={(event) => setNoteText(event.target.value)}
              />
              <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={logNote}>
                Log
              </Button>
            </div>
            {notes.length === 0 ? <EmptyState>No conduct notes yet.</EmptyState> : null}
            <div className="space-y-2">
              {notes.map((row) => (
                <div key={row.id} className="rounded-lg p-2.5 crm-subtle">
                  <div className="flex items-center gap-2">
                    <Badge tone={row.note_type === 'incident' ? 'danger' : 'info'}>
                      {row.note_type_label}
                    </Badge>
                    <span className="text-[11px] text-sub">{row.severity_label}</span>
                  </div>
                  <p className="mt-1 text-main">{row.description}</p>
                  <p className="mt-1 text-[11px] text-sub">
                    {row.author_name} · {new Date(row.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
            {user?.role === 'teacher' ? (
              <p className="text-[11px] text-sub">Teachers may log notes only for assigned classes.</p>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="text-xs text-sub">{error}</p> : null}
      </div>
    </Drawer>
  )
}
