import { useCallback, useEffect, useState, type DragEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { AdmissionsTrendsTab } from '../components/admissions/AdmissionsTrendsTab.tsx'
import { ApplicantFormModal } from '../components/admissions/ApplicantFormModal.tsx'
import { ApplicantInspectorDrawer } from '../components/admissions/ApplicantInspectorDrawer.tsx'
import { stageTone } from '../components/admissions/admissionsBadges.ts'
import { EnrollApplicantModal } from '../components/admissions/EnrollApplicantModal.tsx'
import { Badge } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { ClearFiltersButton } from '../components/ClearFiltersButton.tsx'
import { Select } from '../components/Select.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { pushToast } from '../hooks/useToasts.ts'
import {
  fetchAdmissions,
  fetchApplicantDetail,
  transitionApplicantStage,
  type AdmissionApplicant,
  type AdmissionApplicantDetail,
  type AdmissionsListResponse,
  type AdmissionStage,
} from '../service/admissions.ts'
import { isApiError } from '../service/apiClient.ts'
import {
  fetchAcademicYears,
  fetchCampuses,
  fetchGradeLevels,
  type AcademicYear,
  type CampusRecord,
  type GradeLevel,
} from '../service/settings.ts'
import { LoadingState } from '../components/LoadingState.tsx'

const BOARD_STAGES: { id: AdmissionStage; label: string }[] = [
  { id: 'inquiry', label: 'Inquiry' },
  { id: 'application', label: 'Application Submitted' },
  { id: 'placement_test', label: 'Placement Test' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'enrolled', label: 'Enrolled' },
]

export function AdmissionsScreen() {
  const { applicantId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const rawTab = searchParams.get('tab') || 'kanban'
  const view: 'kanban' | 'table' | 'trends' =
    rawTab === 'table' || rawTab === 'trends' ? rawTab : 'kanban'
  const search = searchParams.get('q') || ''
  const campusId = searchParams.get('campus') || ''
  const yearId = searchParams.get('year') || ''
  const showArchived = searchParams.get('archived') === '1'

  function patchQuery(patch: Record<string, string | null | undefined>) {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(patch)) {
      if (value == null || value === '' || (key === 'tab' && value === 'kanban')) {
        next.delete(key)
      } else {
        next.set(key, value)
      }
    }
    setSearchParams(next, { replace: true })
  }

  const [data, setData] = useState<AdmissionsListResponse | null>(null)
  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [years, setYears] = useState<AcademicYear[]>([])
  const [grades, setGrades] = useState<GradeLevel[]>([])
  const [loading, setLoading] = useState(true)
  const [errorText, setErrorText] = useState('')

  const [newModalOpen, setNewModalOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedDetail, setSelectedDetail] = useState<AdmissionApplicantDetail | null>(null)
  const [enrollTarget, setEnrollTarget] = useState<AdmissionApplicantDetail | null>(null)
  const [dragOverStage, setDragOverStage] = useState<AdmissionStage | null>(null)

  const [listReloadKey, setListReloadKey] = useState(0)
  const loadList = useCallback(() => {
    setLoading(true)
    setErrorText('')
    setListReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchAdmissions({
      q: search.trim() || undefined,
      campus_id: campusId || undefined,
      archive: showArchived ? 'all' : 'active',
    })
      .then((res) => {
        if (cancelled) return
        setData(res)
        setErrorText('')
      })
      .catch((err) => {
        if (cancelled) return
        setErrorText(isApiError(err) ? err.detail : 'Unable to load admissions pipeline.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [search, campusId, showArchived, listReloadKey])

  useEffect(() => {
    void Promise.all([fetchCampuses(), fetchGradeLevels(), fetchAcademicYears()])
      .then(([campusRows, gradeRows, yearRows]) => {
        setCampuses(campusRows)
        setGrades(gradeRows)
        setYears(yearRows)
      })
      .catch(() => {})
  }, [])

  const openInspector = useCallback(
    async (id: string, syncRoute = true) => {
      if (syncRoute && applicantId !== id) {
        const qs = searchParams.toString()
        navigate(qs ? `/admissions/${id}?${qs}` : `/admissions/${id}`)
      }
      setDrawerOpen(true)
      setDetailLoading(true)
      try {
        const detail = await fetchApplicantDetail(id)
        setSelectedDetail(detail)
      } catch (err) {
        pushToast(isApiError(err) ? err.detail : 'Unable to load applicant.', 'danger')
        setDrawerOpen(false)
      } finally {
        setDetailLoading(false)
      }
    },
    [applicantId, navigate, searchParams],
  )

  useEffect(() => {
    if (!applicantId) return
    let cancelled = false
    void fetchApplicantDetail(applicantId)
      .then((detail) => {
        if (cancelled) return
        setSelectedDetail(detail)
        setDrawerOpen(true)
        setDetailLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        pushToast(isApiError(err) ? err.detail : 'Unable to load applicant.', 'danger')
        setDrawerOpen(false)
        setDetailLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [applicantId])

  function closeInspector() {
    setDrawerOpen(false)
    setSelectedDetail(null)
    if (applicantId) {
      const qs = searchParams.toString()
      navigate(qs ? `/admissions?${qs}` : '/admissions')
    }
  }

  async function openEnrollFlow(id: string) {
    try {
      const detail = await fetchApplicantDetail(id)
      setEnrollTarget(detail)
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Unable to prepare enrollment.', 'danger')
    }
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>, targetStage: AdmissionStage) {
    event.preventDefault()
    setDragOverStage(null)
    if (!data?.permissions.can_write) return
    const droppedId = event.dataTransfer.getData('text/plain')
    if (!droppedId) return
    const applicant = data.applicants.find((a) => a.id === droppedId)
    if (!applicant || applicant.stage === targetStage) return
    if (applicant.stage === 'enrolled') {
      pushToast('Enrolled applicants cannot be moved back to an earlier stage.', 'warn')
      return
    }
    if (targetStage === 'enrolled') {
      await openEnrollFlow(applicant.id)
      return
    }
    try {
      const updated = await transitionApplicantStage(applicant.id, { stage: targetStage })
      pushToast(`Moved ${updated.full_name} to ${updated.stage_label}.`, 'success')
      await loadList()
      if (selectedDetail?.id === updated.id) {
        setSelectedDetail(updated)
      }
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not move applicant.', 'danger')
    }
  }

  const canWrite = data?.permissions.can_write ?? false
  const applicants = data?.applicants ?? []
  const archivedRows = applicants.filter((a) => a.is_archived)
  const hasFilters = Boolean(search.trim() || campusId || yearId || showArchived)

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b crm-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-main">Admissions Pipeline</h1>
          <p className="mt-0.5 text-xs text-sub">
            Track prospective Nursery–Grade 12 applicants from inquiry through placement test and
            enrollment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Subtabs
            tabs={[
              { id: 'kanban', label: 'Board' },
              { id: 'table', label: 'Table' },
              { id: 'trends', label: 'Trends' },
            ]}
            value={view}
            onChange={(id) => patchQuery({ tab: id })}
          />
          <GojoAiButton pane="admissions" subtab={view} variant="secondary" tooltip="Ask Gojo about admissions" />
          {view !== 'trends' ? (
            <input
              type="search"
              value={search}
              onChange={(e) => patchQuery({ q: e.target.value || null })}
              placeholder="Search applicants..."
              className="crm-input w-44 px-3 py-1.5 text-xs"
            />
          ) : null}
          <div className="w-44">
            <Select
              ariaLabel="Filter by Campus"
              value={campusId}
              onChange={(value) => patchQuery({ campus: value || null })}
              options={[
                { value: '', label: 'All campuses' },
                ...campuses.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
          {view === 'trends' ? (
            <div className="w-40">
              <Select
                ariaLabel="Filter by Academic Year"
                value={yearId}
                onChange={(value) => patchQuery({ year: value || null })}
                options={[
                  { value: '', label: 'All years' },
                  ...years.map((y) => ({
                    value: y.id,
                    label: y.is_current ? `${y.label} (Current)` : y.label,
                  })),
                ]}
              />
            </div>
          ) : (
            <Button
              variant={showArchived ? 'primary' : 'secondary'}
              className="px-2.5 py-1.5 text-xs"
              onClick={() => patchQuery({ archived: showArchived ? null : '1' })}
            >
              {showArchived ? 'Hide Archived' : `Archived (${data?.summary.archived ?? 0})`}
            </Button>
          )}
          <ClearFiltersButton
            visible={hasFilters}
            onClick={() => patchQuery({ q: null, campus: null, year: null, archived: null })}
          />
          {canWrite ? (
            <Button
              variant="primary"
              className="px-3 py-1.5 text-xs"
              onClick={() => setNewModalOpen(true)}
            >
              + New Applicant
            </Button>
          ) : null}
        </div>
      </div>

      {view === 'trends' ? (
        <AdmissionsTrendsTab
          campusId={campusId}
          academicYearId={yearId}
          reloadKey={listReloadKey}
        />
      ) : errorText ? (
        <Card className="p-4">
          <p className="text-xs text-rose-600 dark:text-rose-400">{errorText}</p>
        </Card>
      ) : loading && !data ? (
        <LoadingState variant="table" rows={6} label="Loading admissions pipeline..." />
      ) : view === 'kanban' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
            {BOARD_STAGES.map((col) => {
              const items = applicants.filter((a) => a.stage === col.id)
              const isDragOver = dragOverStage === col.id
              return (
                <div
                  key={col.id}
                  className={`kanban-col crm-subtle flex min-h-[360px] flex-col space-y-2.5 rounded-lg p-3 ${
                    isDragOver ? 'drag-over' : ''
                  }`}
                  onDragOver={(e) => {
                    if (!canWrite) return
                    e.preventDefault()
                    if (dragOverStage !== col.id) setDragOverStage(col.id)
                  }}
                  onDragLeave={() => {
                    if (dragOverStage === col.id) setDragOverStage(null)
                  }}
                  onDrop={(e) => void handleDrop(e, col.id)}
                >
                  <div className="flex items-center justify-between border-b crm-border pb-2">
                    <span className="text-xs font-semibold text-main">{col.label}</span>
                    <span className="badge badge-neutral num-tabular py-0 text-[10px]">
                      {items.length}
                    </span>
                  </div>
                  <div className="flex-1 space-y-2">
                    {items.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-sub">No applicants</p>
                    ) : (
                      items.map((item) => (
                        <KanbanCard
                          key={item.id}
                          applicant={item}
                          canWrite={canWrite}
                          onOpen={() => void openInspector(item.id)}
                          onEnroll={() => void openEnrollFlow(item.id)}
                        />
                      ))
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {showArchived ? (
            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-main">
                  Archived (Waitlisted &amp; Declined)
                </h2>
                <span className="badge badge-neutral num-tabular text-[10px]">
                  {archivedRows.length}
                </span>
              </div>
              {archivedRows.length === 0 ? (
                <p className="text-xs text-sub">No waitlisted or declined applicants match.</p>
              ) : (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                  {archivedRows.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void openInspector(item.id)}
                      className="crm-subtle crm-hover flex items-center justify-between rounded-lg p-2.5 text-left text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-main">{item.full_name}</div>
                        <div className="truncate text-[11px] text-sub">
                          {item.target_grade_name} · {item.target_campus_name}
                        </div>
                      </div>
                      <Badge tone={stageTone(item.stage)}>{item.stage_label}</Badge>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          ) : null}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Applying Grade</th>
                  <th className="px-4 py-3">Campus</th>
                  <th className="px-4 py-3">Guardian</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Test Score</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {applicants.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-xs text-sub">
                      No applicants match the current filters.
                    </td>
                  </tr>
                ) : (
                  applicants.map((item) => (
                    <tr
                      key={item.id}
                      className="crm-hover cursor-pointer"
                      onClick={() => void openInspector(item.id)}
                    >
                      <td className="px-4 py-3 font-semibold text-main">
                        {item.full_name}
                        {item.converted_student_code ? (
                          <div className="num-tabular text-[11px] font-normal text-sub">
                            {item.converted_student_code}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-body">{item.target_grade_name}</td>
                      <td className="px-4 py-3 text-body">{item.target_campus_name}</td>
                      <td className="px-4 py-3 text-body">
                        <div>{item.guardian_name}</div>
                        <div className="num-tabular text-[11px] text-sub">{item.guardian_phone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={stageTone(item.stage)}>{item.stage_label}</Badge>
                      </td>
                      <td className="px-4 py-3 num-tabular">
                        {item.placement_test_score != null
                          ? `${item.placement_test_score}%`
                          : 'Pending'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canWrite && item.stage === 'accepted' ? (
                            <Button
                              variant="primary"
                              className="px-2.5 py-1 text-[11px]"
                              onClick={(e) => {
                                e.stopPropagation()
                                void openEnrollFlow(item.id)
                              }}
                            >
                              Enroll
                            </Button>
                          ) : null}
                          <Button
                            variant="secondary"
                            className="px-2.5 py-1 text-[11px]"
                            onClick={(e) => {
                              e.stopPropagation()
                              void openInspector(item.id)
                            }}
                          >
                            Open
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ApplicantFormModal
        open={newModalOpen}
        campuses={campuses}
        grades={grades}
        onClose={() => setNewModalOpen(false)}
        onCreated={() => void loadList()}
      />

      <ApplicantInspectorDrawer
        open={drawerOpen}
        loading={detailLoading}
        applicant={selectedDetail}
        canWrite={canWrite}
        onClose={closeInspector}
        onUpdated={(updated) => {
          setSelectedDetail(updated)
          void loadList()
        }}
        onDeleted={() => void loadList()}
        onRequestEnroll={(detail) => setEnrollTarget(detail)}
      />

      <EnrollApplicantModal
        open={enrollTarget !== null}
        applicant={enrollTarget}
        onClose={() => setEnrollTarget(null)}
        onEnrolled={(updated) => {
          setSelectedDetail(updated)
          void loadList()
        }}
      />
    </div>
  )
}

function KanbanCard({
  applicant,
  canWrite,
  onOpen,
  onEnroll,
}: {
  applicant: AdmissionApplicant
  canWrite: boolean
  onOpen: () => void
  onEnroll: () => void
}) {
  return (
    <div
      draggable={canWrite && applicant.stage !== 'enrolled'}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', applicant.id)
      }}
      onClick={onOpen}
      className="crm-card cursor-pointer space-y-1.5 p-3 text-xs hover:border-blue-500"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[10px] text-sub">{applicant.target_campus_name}</span>
        {applicant.placement_test_score != null ? (
          <span className="badge badge-info num-tabular py-0 text-[10px]">
            {applicant.placement_test_score}%
          </span>
        ) : null}
      </div>
      <div className="font-semibold text-main">{applicant.full_name}</div>
      <div className="text-[11px] text-sub">
        {applicant.target_grade_name} · {applicant.guardian_name}
      </div>
      {applicant.converted_student_code ? (
        <div className="pt-0.5">
          <span className="badge badge-success num-tabular py-0 text-[10px]">
            {applicant.converted_student_code}
          </span>
        </div>
      ) : canWrite && applicant.stage === 'accepted' ? (
        <div className="pt-1">
          <Button
            variant="primary"
            className="w-full py-1 text-[11px]"
            onClick={(e) => {
              e.stopPropagation()
              onEnroll()
            }}
          >
            Enroll Applicant
          </Button>
        </div>
      ) : null}
    </div>
  )
}
