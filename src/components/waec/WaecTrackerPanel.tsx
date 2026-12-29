import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import { fetchCampuses, type AcademicYear, type CampusRecord } from '../../service/settings.ts'
import {
  fetchWaecCandidates,
  syncWaecCandidates,
  updateWaecCandidate,
  type WaecCandidate,
  type WaecFeeStatus,
  type WaecListResponse,
  type WaecReadinessFilter,
} from '../../service/waec.ts'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { Select } from '../Select.tsx'
import { WaecCandidateModal } from './WaecCandidateModal.tsx'
import { feeBadge, readinessBadge } from './waecBadges.ts'
import { LoadingState } from '../LoadingState.tsx'

const TRACK_OPTIONS = [
  { value: '', label: 'All Exam Tracks' },
  { value: 'ljhsce_g9', label: 'LJHSCE (Grade 9)' },
  { value: 'wassce_g12', label: 'WASSCE (Grade 12)' },
]

const READINESS_OPTIONS = [
  { value: '', label: 'All Readiness' },
  { value: 'attention', label: 'Needs Attention' },
  { value: 'ready', label: 'Ready' },
  { value: 'fee_pending', label: 'Fee Pending' },
  { value: 'at_risk', label: 'At Risk' },
]

const INLINE_FEE_OPTIONS = [
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'unpaid', label: 'Unpaid' },
]

export function WaecTrackerPanel({
  years,
  initialReadiness = '',
  onOpenStudent,
}: {
  years: AcademicYear[]
  initialReadiness?: WaecReadinessFilter
  onOpenStudent: (studentId: string) => void
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const defaultYearId = useMemo(() => {
    const current = years.find((row) => row.is_current)
    return current?.id ?? years[0]?.id ?? ''
  }, [years])
  const [selectedYearId, setSelectedYearId] = useState('')
  const academicYearId = selectedYearId || defaultYearId

  const campusId = searchParams.get('campus') || ''
  const examLevel = searchParams.get('exam_level') || ''
  const readiness = (searchParams.get('readiness') || initialReadiness) as WaecReadinessFilter
  const search = searchParams.get('q') || ''
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1)

  const [data, setData] = useState<WaecListResponse | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [syncBusy, setSyncBusy] = useState(false)
  const [feeBusyId, setFeeBusyId] = useState<string | null>(null)
  const [activeCandidate, setActiveCandidate] = useState<WaecCandidate | null>(null)

  function patchWaecParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    void fetchCampuses()
      .then(setCampuses)
      .catch(() => setCampuses([]))
  }, [])

  const loadCandidates = useCallback(async () => {
    setFailed(false)
    try {
      const next = await fetchWaecCandidates({
        academic_year_id: academicYearId || undefined,
        campus_id: campusId || undefined,
        exam_level: examLevel || undefined,
        readiness: readiness || undefined,
        search: search.trim() || undefined,
        page,
        page_size: 50,
      })
      setData(next)
      setReady(true)
    } catch {
      setFailed(true)
      setReady(true)
    }
  }, [academicYearId, campusId, examLevel, readiness, search, page])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCandidates()
    }, search ? 200 : 0)
    return () => window.clearTimeout(timer)
  }, [loadCandidates, search])

  const yearOptions = useMemo(
    () =>
      years.map((row) => ({
        value: row.id,
        label: row.is_current ? `${row.label} (Current)` : row.label,
      })),
    [years],
  )

  const campusOptions = useMemo(
    () => [
      { value: '', label: 'All Campuses' },
      ...campuses.map((row) => ({ value: row.id, label: row.name })),
    ],
    [campuses],
  )

  async function handleSync() {
    setSyncBusy(true)
    try {
      const res = await syncWaecCandidates(campusId || undefined)
      pushToast(
        res.created || res.updated
          ? `Synced Grade 9 & 12 roster (${res.created} added, ${res.updated} updated).`
          : 'Grade 9 & 12 WAEC roster is already up to date.',
        'success',
      )
      await loadCandidates()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not sync WAEC candidates.', 'danger')
    } finally {
      setSyncBusy(false)
    }
  }

  async function handleInlineFeeChange(candidate: WaecCandidate, nextFee: WaecFeeStatus) {
    if (nextFee === candidate.exam_fee_status) return
    setFeeBusyId(candidate.id)
    try {
      await updateWaecCandidate(candidate.id, { exam_fee_status: nextFee })
      pushToast(`Updated WAEC fee status for ${candidate.student_name}.`, 'success')
      await loadCandidates()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not update WAEC fee status.', 'danger')
    } finally {
      setFeeBusyId(null)
    }
  }

  const summary = data?.summary
  const permissions = data?.permissions
  const passThreshold = data?.pass_threshold ?? 70

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            className="crm-input w-56 px-3 py-1.5 text-xs"
            placeholder="Search candidate, code, or WAEC ID…"
            aria-label="Search WAEC candidates"
            value={search}
            onChange={(e) => patchWaecParams({ q: e.target.value || null, page: null })}
          />
          {yearOptions.length > 0 ? (
            <div className="w-44">
              <Select
                ariaLabel="Academic year"
                value={academicYearId}
                onChange={(value) => {
                  setSelectedYearId(value)
                  patchWaecParams({ page: null })
                }}
                options={yearOptions}
              />
            </div>
          ) : null}
          {campuses.length > 1 ? (
            <div className="w-40">
              <Select
                ariaLabel="Campus"
                value={campusId}
                onChange={(value) => patchWaecParams({ campus: value || null, page: null })}
                options={campusOptions}
              />
            </div>
          ) : null}
          <div className="w-44">
            <Select
              ariaLabel="Exam track"
              value={examLevel}
              onChange={(value) => patchWaecParams({ exam_level: value || null, page: null })}
              options={TRACK_OPTIONS}
            />
          </div>
          <div className="w-40">
            <Select
              ariaLabel="Readiness filter"
              value={readiness}
              onChange={(value) => patchWaecParams({ readiness: value || null, page: null })}
              options={READINESS_OPTIONS}
            />
          </div>
          <ClearFiltersButton
            visible={Boolean(
              search || campusId || examLevel || readiness || (defaultYearId && academicYearId !== defaultYearId),
            )}
            onClick={() => {
              setSelectedYearId('')
              patchWaecParams({
                q: null,
                campus: null,
                exam_level: null,
                readiness: null,
                page: null,
              })
            }}
          />
        </div>

        {permissions?.can_sync && data?.is_current_year ? (
          <Button
            className="px-3 py-1.5 text-xs"
            disabled={syncBusy}
            onClick={() => void handleSync()}
          >
            {syncBusy ? 'Syncing…' : 'Sync Grade 9 & 12 Roster'}
          </Button>
        ) : null}
      </div>

      {summary ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <div className="text-xs text-sub">Registered Candidates</div>
            <div className="num-tabular mt-1 text-xl font-bold text-main">{summary.total}</div>
            <div className="mt-1 text-[11px] text-sub">
              {summary.ready} Ready · {summary.attention} Need Attention
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-sub">WAEC Fee Cleared</div>
            <div className="num-tabular mt-1 text-xl font-bold text-main">
              {summary.fee_paid} / {summary.total}
            </div>
            <div className="mt-1 text-[11px] text-sub">
              {summary.fee_pending} fee pending
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-sub">Mock Pass (&ge;{passThreshold}%)</div>
            <div className="num-tabular mt-1 text-xl font-bold text-main">
              {summary.mock_passing} / {summary.total}
            </div>
            <div className="mt-1 text-[11px] text-sub">
              WASSCE Labs: {summary.lab_complete_g12} / {summary.g12_total}
            </div>
          </Card>
        </div>
      ) : null}

      {failed ? (
        <ErrorState onRetry={() => void loadCandidates()}>
          WAEC readiness records could not be loaded.
        </ErrorState>
      ) : null}

      {!failed && !ready ? <LoadingState variant="table" rows={5} label="Loading WAEC tracker..." /> : null}

      {!failed && ready && data && data.candidates.length === 0 ? (
        <EmptyState>No WAEC candidates match the selected filters.</EmptyState>
      ) : null}

      {!failed && ready && data && data.candidates.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Exam Track</th>
                  <th className="px-4 py-3">WAEC Reg ID</th>
                  <th className="px-4 py-3">Subjects &amp; Lab</th>
                  <th className="px-4 py-3">Mock Avg</th>
                  <th className="px-4 py-3">WAEC Fee Status</th>
                  <th className="px-4 py-3">Readiness</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {data.candidates.map((row) => {
                  const statusBadge = readinessBadge(row.readiness_status)
                  const fee = feeBadge(row.exam_fee_status)
                  const canEditFee = Boolean(permissions?.can_edit_fee)
                  return (
                    <tr key={row.id} className="crm-hover">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="text-left font-semibold text-main hover:underline"
                          onClick={() => onOpenStudent(row.student_id)}
                        >
                          {row.student_name}
                        </button>
                        <div className="text-[11px] text-sub">
                          {row.classroom_name || 'Unassigned'} · {row.campus_name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-body">
                        {row.exam_level === 'wassce_g12' ? 'WASSCE (Grade 12)' : 'LJHSCE (Grade 9)'}
                      </td>
                      <td className="num-tabular px-4 py-3 text-body">
                        {row.candidate_number || <span className="text-sub">Pending</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-body">
                          {row.registered_subjects.length} subject
                          {row.registered_subjects.length === 1 ? '' : 's'}
                        </div>
                        <div className="mt-0.5 text-[11px] text-sub">
                          {!row.lab_required ? (
                            'Lab: N/A'
                          ) : row.lab_practical_complete ? (
                            <span className="text-emerald-600 dark:text-emerald-400">Lab Complete</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">Lab Pending</span>
                          )}
                        </div>
                      </td>
                      <td className="num-tabular px-4 py-3 font-semibold text-main">
                        {row.mock_avg == null ? '—' : `${row.mock_avg.toFixed(1)}%`}
                      </td>
                      <td className="px-4 py-3">
                        {canEditFee ? (
                          <div className="w-28">
                            <Select
                              ariaLabel={`WAEC fee status for ${row.student_name}`}
                              value={row.exam_fee_status}
                              onChange={(value) =>
                                void handleInlineFeeChange(row, value as WaecFeeStatus)
                              }
                              options={INLINE_FEE_OPTIONS}
                            />
                            {feeBusyId === row.id ? (
                              <span className="mt-0.5 block text-[10px] text-sub">Saving…</span>
                            ) : null}
                          </div>
                        ) : (
                          <Badge tone={fee.tone}>
                            <span className="py-0 text-[10px]">{fee.label}</span>
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusBadge.tone}>
                          <span className="py-0 text-[10px]">{statusBadge.label}</span>
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          className="px-2.5 py-1 text-[11px]"
                          onClick={() => setActiveCandidate(row)}
                        >
                          {permissions?.can_edit_academic || permissions?.can_edit_fee
                            ? 'Manage'
                            : 'Details'}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {data.pagination && data.pagination.total_pages > 1 ? (
            <div className="flex items-center justify-between border-t crm-border px-4 py-2.5 text-xs text-sub">
              <span className="num-tabular">
                Page {data.pagination.page} of {data.pagination.total_pages} ({data.pagination.total} candidates)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  className="px-2.5 py-1 text-xs"
                  disabled={data.pagination.page <= 1}
                  onClick={() =>
                    patchWaecParams({ page: data.pagination!.page - 1 <= 1 ? null : String(data.pagination!.page - 1) })
                  }
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  className="px-2.5 py-1 text-xs"
                  disabled={data.pagination.page >= data.pagination.total_pages}
                  onClick={() => patchWaecParams({ page: String(data.pagination!.page + 1) })}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}

      <WaecCandidateModal
        candidate={activeCandidate}
        subjects={data?.subjects ?? []}
        permissions={
          permissions ?? {
            can_create: false,
            can_sync: false,
            can_edit_academic: false,
            can_edit_fee: false,
            can_delete: false,
            can_see_finance: false,
          }
        }
        passThreshold={passThreshold}
        onClose={() => setActiveCandidate(null)}
        onSaved={() => void loadCandidates()}
        onOpenStudent={onOpenStudent}
      />
    </div>
  )
}
