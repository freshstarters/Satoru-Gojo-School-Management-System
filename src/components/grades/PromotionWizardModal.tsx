import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/useAuth.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { ConfirmDialog } from '../ConfirmDialog.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { ArrowRightIcon } from '../Icons.tsx'
import { Modal } from '../Modal.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  cloneAcademicYearStructure,
  executePromotions,
  fetchPromotionPreview,
  type PromotionOutcome,
  type PromotionPreviewResponse,
  type PromotionPreviewRow,
  type PromotionStatusFilter,
} from '../../service/promotions.ts'
import {
  fetchCampuses,
  fetchGradeLevels,
  type AcademicYear,
  type CampusRecord,
  type GradeLevel,
} from '../../service/settings.ts'

type DraftDecision = {
  selected: boolean
  final_outcome: PromotionOutcome
  to_classroom_id: string
  override_reason: string
}

const OUTCOME_LABEL: Record<PromotionOutcome, string> = {
  promoted: 'Promoted',
  probation: 'Probation / Summer School',
  retained: 'Retained',
  graduated: 'Graduated',
}

function outcomeTone(outcome: PromotionOutcome): BadgeTone {
  if (outcome === 'promoted') return 'success'
  if (outcome === 'graduated') return 'teal'
  if (outcome === 'probation') return 'warn'
  return 'danger'
}

export function PromotionWizardModal({
  open,
  years,
  defaultFromYearId,
  onClose,
  onCompleted,
}: {
  open: boolean
  years: AcademicYear[]
  defaultFromYearId?: string
  onClose: () => void
  onCompleted?: () => void
}) {
  const { user } = useAuth()
  const isPrincipal = user?.role === 'principal'

  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([])
  const [fromYearId, setFromYearId] = useState('')
  const [toYearId, setToYearId] = useState('')
  const [passThreshold, setPassThreshold] = useState('70')
  const [campusId, setCampusId] = useState('')
  const [gradeLevelId, setGradeLevelId] = useState('')
  const [statusFilter, setStatusFilter] = useState<PromotionStatusFilter>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [preview, setPreview] = useState<PromotionPreviewResponse | null>(null)
  const [rowCache, setRowCache] = useState<Record<string, PromotionPreviewRow>>({})
  const [drafts, setDrafts] = useState<Record<string, DraftDecision>>({})
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState('')
  const [cloning, setCloning] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [setAsCurrentYear, setSetAsCurrentYear] = useState(false)
  const [executing, setExecuting] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())

  useEffect(() => {
    if (!open) return
    void Promise.all([fetchCampuses(), fetchGradeLevels()])
      .then(([nextCampuses, nextGrades]) => {
        setCampuses(nextCampuses)
        setGradeLevels(nextGrades)
      })
      .catch(() => {})
  }, [open])

  useEffect(() => {
    if (!open || years.length === 0) return
    const current = years.find((row) => row.id === defaultFromYearId) ?? years.find((row) => row.is_current) ?? years[0]
    if (!fromYearId && current) {
      setFromYearId(current.id)
    }
    if (!toYearId) {
      const target = years.find((row) => row.id !== (fromYearId || current?.id))
      if (target) setToYearId(target.id)
    }
  }, [open, years, defaultFromYearId, fromYearId, toYearId])

  async function loadPreview(nextPage = page, resetDrafts = false) {
    if (!fromYearId || !toYearId || fromYearId === toYearId) {
      setPreview(null)
      return
    }
    setLoading(true)
    setFailed('')
    try {
      const next = await fetchPromotionPreview({
        from_year: fromYearId,
        to_year: toYearId,
        pass_threshold: passThreshold,
        campus_id: campusId || undefined,
        grade_level_id: gradeLevelId || undefined,
        status: statusFilter,
        q: search.trim() || undefined,
        page: nextPage,
        page_size: 50,
      })
      setPreview(next)
      setRowCache((prev) => {
        const base = resetDrafts ? {} : { ...prev }
        for (const row of next.rows) {
          base[row.student_id] = row
        }
        return base
      })
      setDrafts((prev) => {
        const nextDrafts = resetDrafts ? {} : { ...prev }
        for (const row of next.rows) {
          if (!nextDrafts[row.student_id] || row.already_decided) {
            nextDrafts[row.student_id] = {
              selected: !row.already_decided,
              final_outcome: row.final_outcome,
              to_classroom_id: row.default_to_classroom_id ?? '',
              override_reason: row.override_reason ?? '',
            }
          }
        }
        return nextDrafts
      })
      setIdempotencyKey(crypto.randomUUID())
    } catch (err) {
      setFailed(isApiError(err) ? err.detail : 'Could not load promotion preview.')
      setPreview(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open || !fromYearId || !toYearId || fromYearId === toYearId) return
    const timer = window.setTimeout(() => {
      void loadPreview(page)
    }, search ? 200 : 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fromYearId, toYearId, campusId, gradeLevelId, statusFilter, search, page])

  const classroomsById = useMemo(() => {
    const map = new Map<string, PromotionPreviewResponse['target_year_classrooms'][number]>()
    for (const room of preview?.target_year_classrooms ?? []) {
      map.set(room.id, room)
    }
    return map
  }, [preview])

  function needsOverrideReason(row: PromotionPreviewRow, draft: DraftDecision) {
    if (draft.final_outcome !== row.recommended_outcome) return true
    if (draft.final_outcome === 'graduated') return false
    const chosen = classroomsById.get(draft.to_classroom_id)
    if (!chosen) return false
    const expectedSort =
      draft.final_outcome === 'retained' ? row.from_grade_sort_order : row.from_grade_sort_order + 1
    return chosen.grade_sort_order !== expectedSort
  }

  function updateDraft(studentId: string, patch: Partial<DraftDecision>) {
    setDrafts((current) => {
      const prev = current[studentId]
      if (!prev) return current
      return { ...current, [studentId]: { ...prev, ...patch } }
    })
  }

  function handleOutcomeChange(row: PromotionPreviewRow, outcome: PromotionOutcome) {
    const campusRooms = (preview?.target_year_classrooms ?? []).filter((r) => r.campus_id === row.campus_id)
    let nextClassroomId = drafts[row.student_id]?.to_classroom_id ?? ''
    if (outcome === 'graduated') {
      nextClassroomId = ''
    } else {
      const targetSort = outcome === 'retained' ? row.from_grade_sort_order : row.from_grade_sort_order + 1
      const match =
        campusRooms.find((r) => r.grade_sort_order === targetSort) ??
        campusRooms.find((r) => r.grade_sort_order >= row.from_grade_sort_order) ??
        preview?.target_year_classrooms[0]
      if (match) nextClassroomId = match.id
    }
    updateDraft(row.student_id, { final_outcome: outcome, to_classroom_id: nextClassroomId })
  }

  const pendingRows = useMemo(
    () => (preview?.rows ?? []).filter((row) => !row.already_decided),
    [preview],
  )
  const pageSelectedRows = useMemo(
    () => pendingRows.filter((row) => drafts[row.student_id]?.selected),
    [pendingRows, drafts],
  )
  const selectedRows = useMemo(
    () => Object.values(rowCache).filter((row) => !row.already_decided && drafts[row.student_id]?.selected),
    [rowCache, drafts],
  )

  const summaryCounts = useMemo(() => {
    const counts = { promoted: 0, probation: 0, retained: 0, graduated: 0 }
    for (const row of selectedRows) {
      const outcome = drafts[row.student_id]?.final_outcome ?? row.recommended_outcome
      counts[outcome] += 1
    }
    return counts
  }, [selectedRows, drafts])

  async function handleCloneStructure() {
    if (!toYearId || !fromYearId) return
    setCloning(true)
    try {
      const result = await cloneAcademicYearStructure(toYearId, fromYearId)
      pushToast(
        `Cloned ${result.classrooms_created} classrooms and ${result.assignments_created} subject assignments into ${result.target_academic_year_label}.`,
        'success',
      )
      await loadPreview()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not clone classroom structure.', 'danger')
    } finally {
      setCloning(false)
    }
  }

  function openConfirm() {
    if (selectedRows.length === 0) {
      pushToast('Select at least one pending student to promote.', 'warn')
      return
    }
    for (const row of selectedRows) {
      const draft = drafts[row.student_id]
      if (!draft) continue
      if (draft.final_outcome !== 'graduated' && !draft.to_classroom_id) {
        pushToast(`Select a target classroom for ${row.full_name}.`, 'danger')
        return
      }
      if (needsOverrideReason(row, draft) && !draft.override_reason.trim()) {
        pushToast(`Enter an override reason for ${row.full_name}.`, 'danger')
        return
      }
    }
    setConfirmOpen(true)
  }

  async function handleExecute() {
    if (!preview) return
    setExecuting(true)
    try {
      const result = await executePromotions(
        {
          from_academic_year_id: preview.from_academic_year.id,
          to_academic_year_id: preview.to_academic_year.id,
          pass_threshold: preview.pass_threshold,
          set_as_current_year: isPrincipal ? setAsCurrentYear : false,
          decisions: selectedRows.map((row) => {
            const draft = drafts[row.student_id]
            return {
              student_id: row.student_id,
              final_outcome: draft.final_outcome,
              to_classroom_id: draft.final_outcome === 'graduated' ? null : draft.to_classroom_id || null,
              override_reason: draft.override_reason.trim(),
            }
          }),
        },
        idempotencyKey,
      )
      pushToast(
        `Processed ${result.processed_count} student${result.processed_count === 1 ? '' : 's'} into ${preview.to_academic_year.label}.`,
        'success',
      )
      setConfirmOpen(false)
      setSetAsCurrentYear(false)
      onCompleted?.()
      await loadPreview(page, true)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not execute promotions.', 'danger')
      setIdempotencyKey(crypto.randomUUID())
    } finally {
      setExecuting(false)
    }
  }

  const fromYearOptions = years.map((y) => ({ value: y.id, label: y.label }))
  const toYearOptions = [
    { value: '', label: 'Select target year' },
    ...years.filter((y) => y.id !== fromYearId).map((y) => ({ value: y.id, label: y.label })),
  ]
  const campusOptions = [{ value: '', label: 'All campuses' }, ...campuses.map((c) => ({ value: c.id, label: c.name }))]
  const gradeOptions = [
    { value: '', label: 'All grades' },
    ...gradeLevels.map((g) => ({ value: g.id, label: g.name })),
  ]

  const allPendingSelected = pendingRows.length > 0 && pageSelectedRows.length === pendingRows.length

  return (
    <>
      <Modal
        open={open}
        title="Year-End Promotion & Retention Workflow"
        subtitle="Preview Liberian promotion outcomes, apply audited overrides, and batch-enroll students into the next Academic Year."
        maxWidthClass="max-w-5xl"
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onClose}>
              Close
            </Button>
            <Button
              className="px-3 py-1.5 text-xs"
              disabled={loading || executing || selectedRows.length === 0}
              onClick={openConfirm}
            >
              Execute Promotions ({selectedRows.length})
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-5">
            <label className="text-xs">
              <span className="mb-1 block font-medium text-body">From Year</span>
              <Select
                ariaLabel="From academic year"
                value={fromYearId}
                onChange={(val) => {
                  setFromYearId(val)
                  setRowCache({})
                  setDrafts({})
                  setPage(1)
                }}
                options={fromYearOptions}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-medium text-body">To Year</span>
              <Select
                ariaLabel="To academic year"
                value={toYearId}
                onChange={(val) => {
                  setToYearId(val)
                  setRowCache({})
                  setDrafts({})
                  setPage(1)
                }}
                options={toYearOptions}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-medium text-body">Pass Threshold (%)</span>
              <div className="flex gap-1">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  className="crm-input w-full px-2.5 py-1.5 text-xs num-tabular"
                  value={passThreshold}
                  onChange={(e) => setPassThreshold(e.target.value)}
                />
                <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => void loadPreview(1, true)}>
                  Apply
                </Button>
              </div>
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-medium text-body">Campus</span>
              <Select
                ariaLabel="Filter by campus"
                value={campusId}
                onChange={(val) => {
                  setCampusId(val)
                  setPage(1)
                }}
                options={campusOptions}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-medium text-body">Grade Level</span>
              <Select
                ariaLabel="Filter by grade level"
                value={gradeLevelId}
                onChange={(val) => {
                  setGradeLevelId(val)
                  setPage(1)
                }}
                options={gradeOptions}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                className="crm-input w-64 px-3 py-1.5 text-xs"
                placeholder="Search student name, ID, or class…"
                aria-label="Search promotion candidates"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
              />
              <div className="w-40">
                <Select
                  ariaLabel="Decision status"
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(val as PromotionStatusFilter)
                    setPage(1)
                  }}
                  options={[
                    { value: 'all', label: 'Status: All' },
                    { value: 'pending', label: 'Status: Pending' },
                    { value: 'decided', label: 'Status: Decided' },
                  ]}
                />
              </div>
            </div>
            <ClearFiltersButton
              visible={Boolean(search || campusId || gradeLevelId || statusFilter !== 'all' || passThreshold !== '70')}
              onClick={() => {
                setSearch('')
                setCampusId('')
                setGradeLevelId('')
                setStatusFilter('all')
                setPassThreshold('70')
                setRowCache({})
                setDrafts({})
                setPage(1)
              }}
            />
          </div>

          {fromYearId && toYearId && fromYearId === toYearId ? (
            <EmptyState>Select a different target Academic Year to preview promotions.</EmptyState>
          ) : null}

          {!toYearId && years.length < 2 ? (
            <EmptyState>
              Create the next Academic Year in Settings <ArrowRightIcon className="inline h-3 w-3 align-middle" /> Academic Calendar first.
            </EmptyState>
          ) : null}

          {preview && preview.target_year_classroom_count === 0 ? (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-3.5">
              <div>
                <p className="text-xs font-semibold text-main">
                  {preview.to_academic_year.label} has no classrooms or subject assignments yet.
                </p>
                <p className="text-xs text-sub">
                  Clone sections, homeroom teachers, and subject assignments from {preview.from_academic_year.label} in one click.
                </p>
              </div>
              <Button
                className="px-3 py-1.5 text-xs"
                disabled={cloning}
                onClick={() => void handleCloneStructure()}
              >
                {cloning ? 'Cloning...' : 'Clone classrooms & subjects from prior year'}
              </Button>
            </Card>
          ) : null}

          {preview ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <Card className="p-2.5">
                <p className="text-[11px] text-sub">Selected Batch</p>
                <p className="text-sm font-semibold text-main num-tabular">{selectedRows.length}</p>
              </Card>
              <Card className="p-2.5">
                <p className="text-[11px] text-sub">Promoted</p>
                <p className="text-sm font-semibold text-main num-tabular">{summaryCounts.promoted}</p>
              </Card>
              <Card className="p-2.5">
                <p className="text-[11px] text-sub">Probation</p>
                <p className="text-sm font-semibold text-main num-tabular">{summaryCounts.probation}</p>
              </Card>
              <Card className="p-2.5">
                <p className="text-[11px] text-sub">Retained</p>
                <p className="text-sm font-semibold text-main num-tabular">{summaryCounts.retained}</p>
              </Card>
              <Card className="p-2.5">
                <p className="text-[11px] text-sub">Graduated</p>
                <p className="text-sm font-semibold text-main num-tabular">{summaryCounts.graduated}</p>
              </Card>
            </div>
          ) : null}

          {failed ? <ErrorState onRetry={() => void loadPreview()}>{failed}</ErrorState> : null}
          {loading ? <EmptyState>Evaluating student averages and promotion rules...</EmptyState> : null}

          {!loading && !failed && preview && preview.rows.length === 0 ? (
            <EmptyState>No active students found in {preview.from_academic_year.label} for this filter.</EmptyState>
          ) : null}

          {!loading && !failed && preview && preview.rows.length > 0 ? (
            <div className="max-h-[46vh] overflow-auto rounded-lg border crm-border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b crm-border bg-[var(--bg-subtle)] text-[11px] uppercase text-sub">
                  <tr>
                    <th className="px-2.5 py-2">
                      <label className="crm-checkbox">
                        <input
                          type="checkbox"
                          className="crm-checkbox-input"
                          aria-label="Select all pending students"
                          checked={allPendingSelected}
                          disabled={pendingRows.length === 0}
                          onChange={(e) => {
                            const checked = e.target.checked
                            setDrafts((current) => {
                              const next = { ...current }
                              for (const row of pendingRows) {
                                if (next[row.student_id]) {
                                  next[row.student_id] = { ...next[row.student_id], selected: checked }
                                }
                              }
                              return next
                            })
                          }}
                        />
                        <span aria-hidden="true" className="crm-checkbox-box" />
                      </label>
                    </th>
                    <th className="px-2.5 py-2">Student</th>
                    <th className="px-2.5 py-2">Current Class</th>
                    <th className="px-2.5 py-2 text-right">Yearly Avg</th>
                    <th className="px-2.5 py-2">Recommended</th>
                    <th className="px-2.5 py-2">Final Decision</th>
                    <th className="px-2.5 py-2">Target Classroom</th>
                    <th className="px-2.5 py-2">Override Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y crm-border">
                  {preview.rows.map((row) => {
                    const draft = drafts[row.student_id]
                    const overrideRequired = draft ? needsOverrideReason(row, draft) : false
                    const outcomeChoices: { value: PromotionOutcome; label: string }[] = row.is_grade_12
                      ? [
                          { value: 'graduated', label: 'Graduated' },
                          { value: 'probation', label: 'Probation / Summer School' },
                          { value: 'retained', label: 'Retained' },
                        ]
                      : [
                          { value: 'promoted', label: 'Promoted' },
                          { value: 'probation', label: 'Probation / Summer School' },
                          { value: 'retained', label: 'Retained' },
                        ]

                    const classroomChoices = [
                      { value: '', label: draft?.final_outcome === 'graduated' ? 'Graduated (N/A)' : 'Select classroom' },
                      ...preview.target_year_classrooms
                        .filter(
                          (room) =>
                            room.campus_id === row.campus_id &&
                            room.grade_sort_order >= row.from_grade_sort_order,
                        )
                        .map((room) => ({
                          value: room.id,
                          label: room.name,
                        })),
                    ]

                    return (
                      <tr key={row.student_id} className={row.already_decided ? 'opacity-65' : ''}>
                        <td className="px-2.5 py-2 align-top">
                          <label className="crm-checkbox">
                            <input
                              type="checkbox"
                              className="crm-checkbox-input"
                              aria-label={`Select ${row.full_name}`}
                              checked={Boolean(draft?.selected)}
                              disabled={row.already_decided}
                              onChange={(e) => updateDraft(row.student_id, { selected: e.target.checked })}
                            />
                            <span aria-hidden="true" className="crm-checkbox-box" />
                          </label>
                        </td>
                        <td className="px-2.5 py-2 align-top">
                          <p className="font-medium text-main">{row.full_name}</p>
                          <p className="text-[11px] text-sub num-tabular">{row.student_code}</p>
                        </td>
                        <td className="px-2.5 py-2 align-top">
                          <p className="text-main">{row.from_classroom_name}</p>
                          <p className="text-[11px] text-sub">{row.campus_name}</p>
                        </td>
                        <td className="px-2.5 py-2 align-top text-right num-tabular">
                          {row.yearly_avg == null ? '—' : `${row.yearly_avg.toFixed(2)}%`}
                        </td>
                        <td className="px-2.5 py-2 align-top">
                          <Badge tone={outcomeTone(row.recommended_outcome)}>
                            <span className="text-[10px]">{OUTCOME_LABEL[row.recommended_outcome]}</span>
                          </Badge>
                          <p className="mt-1 max-w-[14rem] text-[11px] text-sub">{row.evaluation_reason}</p>
                        </td>
                        <td className="px-2.5 py-2 align-top min-w-[11rem]">
                          {row.already_decided ? (
                            <Badge tone={outcomeTone(row.final_outcome)}>
                              <span className="text-[10px]">{OUTCOME_LABEL[row.final_outcome]} (Done)</span>
                            </Badge>
                          ) : (
                            <Select
                              ariaLabel={`Final decision for ${row.full_name}`}
                              value={draft?.final_outcome ?? row.recommended_outcome}
                              onChange={(val) => handleOutcomeChange(row, val as PromotionOutcome)}
                              options={outcomeChoices}
                            />
                          )}
                        </td>
                        <td className="px-2.5 py-2 align-top min-w-[12rem]">
                          {row.already_decided ? (
                            <span className="text-sub">{row.default_to_classroom_name ?? '—'}</span>
                          ) : (
                            <Select
                              ariaLabel={`Target classroom for ${row.full_name}`}
                              value={draft?.to_classroom_id ?? ''}
                              disabled={draft?.final_outcome === 'graduated'}
                              onChange={(val) => updateDraft(row.student_id, { to_classroom_id: val })}
                              options={classroomChoices}
                            />
                          )}
                        </td>
                        <td className="px-2.5 py-2 align-top min-w-[12rem]">
                          {row.already_decided ? (
                            <span className="text-sub">{row.override_reason || '—'}</span>
                          ) : (
                            <input
                              type="text"
                              className="crm-input w-full px-2 py-1 text-xs"
                              placeholder={overrideRequired ? 'Required reason...' : 'Optional note'}
                              value={draft?.override_reason ?? ''}
                              onChange={(e) =>
                                updateDraft(row.student_id, { override_reason: e.target.value })
                              }
                            />
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : null}

          {!loading && !failed && preview?.pagination && preview.pagination.total_pages > 1 ? (
            <div className="flex items-center justify-between text-xs text-sub">
              <span className="num-tabular">
                Page {preview.pagination.page} of {preview.pagination.total_pages} ({preview.pagination.total} students)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  className="px-2.5 py-1 text-xs"
                  disabled={preview.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  className="px-2.5 py-1 text-xs"
                  disabled={preview.pagination.page >= preview.pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Year-End Promotion Batch"
        confirmLabel={executing ? 'Executing...' : 'Confirm & Enroll'}
        busy={executing}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void handleExecute()}
        message={
          <div className="space-y-3">
            <p>
              You are about to process <strong className="num-tabular">{selectedRows.length}</strong> student
              {selectedRows.length === 1 ? '' : 's'}
              {selectedRows.length !== pageSelectedRows.length ? (
                <span className="text-sub">
                  {' '}
                  ({pageSelectedRows.length} on current page, {selectedRows.length} across visited pages)
                </span>
              ) : null}{' '}
              from <strong>{preview?.from_academic_year.label}</strong> into{' '}
              <strong>{preview?.to_academic_year.label}</strong>:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-xs num-tabular">
              <li>Promoted: {summaryCounts.promoted}</li>
              <li>Probation / Summer School: {summaryCounts.probation}</li>
              <li>Retained: {summaryCounts.retained}</li>
              <li>Graduated (Grade 12): {summaryCounts.graduated}</li>
            </ul>
            {isPrincipal ? (
              <label className="crm-checkbox pt-1 text-xs text-main">
                <input
                  type="checkbox"
                  className="crm-checkbox-input"
                  checked={setAsCurrentYear}
                  onChange={(e) => setSetAsCurrentYear(e.target.checked)}
                />
                <span aria-hidden="true" className="crm-checkbox-box" />
                <span className="crm-checkbox-label">
                  Also set {preview?.to_academic_year.label} as the active Academic Year
                </span>
              </label>
            ) : null}
          </div>
        }
      />
    </>
  )
}
