import { useCallback, useEffect, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Card } from '../Card.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { ConfirmDialog } from '../ConfirmDialog.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'
import { Select } from '../Select.tsx'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  deleteClinicVisit,
  fetchClinicVisits,
  type ClinicSummary,
  type ClinicVisitRecord,
} from '../../service/clinic.ts'
import type { CampusRecord } from '../../service/settings.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { DISPOSITION_OPTIONS, dispositionTone } from './clinicBadges.ts'
import { LogClinicVisitModal } from './LogClinicVisitModal.tsx'

export function ClinicVisitsTab({
  campuses,
  onOpenStudent,
  reloadSignal = 0,
}: {
  campuses: CampusRecord[]
  onOpenStudent: (studentId: string) => void
  reloadSignal?: number
}) {
  const [search, setSearch] = useState('')
  const [campusId, setCampusId] = useState('')
  const [disposition, setDisposition] = useState('')
  const [allergyFilter, setAllergyFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [rows, setRows] = useState<ClinicVisitRecord[]>([])
  const [summary, setSummary] = useState<ClinicSummary | null>(null)
  const [count, setCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [canWrite, setCanWrite] = useState(false)
  const [canDelete, setCanDelete] = useState(false)
  const [localReload, setLocalReload] = useState(0)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingVisit, setEditingVisit] = useState<ClinicVisitRecord | null>(null)
  const [deletingVisit, setDeletingVisit] = useState<ClinicVisitRecord | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const requestKey = `${search}|${campusId}|${disposition}|${allergyFilter}|${dateFrom}|${dateTo}|${page}|${localReload}|${reloadSignal}`
  const loading = loadedKey !== requestKey

  const reload = useCallback(() => {
    setLocalReload((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchClinicVisits({
      q: search.trim() || undefined,
      campus_id: campusId || undefined,
      disposition: disposition || undefined,
      has_allergy_alert: allergyFilter || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      page,
      page_size: 25,
    })
      .then((res) => {
        if (cancelled) return
        setError('')
        setRows(res.results)
        setSummary(res.summary)
        setCount(res.count)
        setTotalPages(res.total_pages ?? Math.max(1, Math.ceil(res.count / 25)))
        setCanWrite(res.permissions.can_write)
        setCanDelete(res.permissions.can_delete)
        setLoadedKey(requestKey)
      })
      .catch((err) => {
        if (cancelled) return
        setRows([])
        setSummary(null)
        setCount(0)
        setError(isApiError(err) ? err.detail : 'Could not load clinic visits.')
        setLoadedKey(requestKey)
      })
    return () => {
      cancelled = true
    }
  }, [search, campusId, disposition, allergyFilter, dateFrom, dateTo, page, requestKey])

  async function confirmDelete() {
    if (!deletingVisit) return
    setDeleteBusy(true)
    try {
      await deleteClinicVisit(deletingVisit.id)
      pushToast('Clinic visit deleted.', 'success')
      setDeletingVisit(null)
      reload()
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not delete clinic visit.', 'danger')
    } finally {
      setDeleteBusy(false)
    }
  }

  const hasFilters = Boolean(search.trim() || campusId || disposition || allergyFilter || dateFrom || dateTo)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Total Visits', summary?.total ?? 0, ''],
          ['Today', summary?.today_count ?? 0, ''],
          ['Allergy Alerts', summary?.allergy_alerts ?? 0, 'text-rose-600 dark:text-rose-400'],
          ['Sent Home', summary?.sent_home ?? 0, ''],
          ['Hospital Referral', summary?.hospital_referral ?? 0, 'text-rose-600 dark:text-rose-400'],
          ['Guardian Notified', summary?.guardian_notified_count ?? 0, ''],
        ].map(([label, value, color]) => (
          <Card key={String(label)} className="p-3.5">
            <div className="text-[11px] text-sub">{label}</div>
            <div className={`num-tabular mt-1 text-lg font-bold ${color || 'text-main'}`}>
              {loading && !summary ? '—' : value}
            </div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Search student or complaint..."
            className="crm-input w-56 px-3 py-1.5 text-xs"
          />
          <div className="w-40">
            <Select
              ariaLabel="Filter clinic visits by campus"
              value={campusId}
              onChange={(value) => {
                setCampusId(value)
                setPage(1)
              }}
              options={[
                { value: '', label: 'All Campuses' },
                ...campuses.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
          <div className="w-44">
            <Select
              ariaLabel="Filter clinic visits by disposition"
              value={disposition}
              onChange={(value) => {
                setDisposition(value)
                setPage(1)
              }}
              options={[
                { value: '', label: 'All Dispositions' },
                ...DISPOSITION_OPTIONS,
              ]}
            />
          </div>
          <div className="w-40">
            <Select
              ariaLabel="Filter clinic visits by allergy alert"
              value={allergyFilter}
              onChange={(value) => {
                setAllergyFilter(value)
                setPage(1)
              }}
              options={[
                { value: '', label: 'All Students' },
                { value: 'true', label: 'Allergy Alerts Only' },
                { value: 'false', label: 'No Allergy Flag' },
              ]}
            />
          </div>
          <div className="w-36">
            <DatePicker
              ariaLabel="Clinic visits from date"
              value={dateFrom}
              onChange={(value) => {
                setDateFrom(value)
                setPage(1)
              }}
            />
          </div>
          <div className="w-36">
            <DatePicker
              ariaLabel="Clinic visits to date"
              value={dateTo}
              onChange={(value) => {
                setDateTo(value)
                setPage(1)
              }}
            />
          </div>
          <ClearFiltersButton
            visible={hasFilters}
            onClick={() => {
              setSearch('')
              setCampusId('')
              setDisposition('')
              setAllergyFilter('')
              setDateFrom('')
              setDateTo('')
              setPage(1)
            }}
          />
        </div>

        {canWrite ? (
          <Button
            variant="primary"
            className="px-3 py-1.5 text-xs"
            onClick={() => {
              setEditingVisit(null)
              setModalOpen(true)
            }}
          >
            + Log Clinic Visit
          </Button>
        ) : null}
      </div>

      {error ? (
        <ErrorState onRetry={reload}>{error}</ErrorState>
      ) : loading && rows.length === 0 ? (
        <LoadingState variant="table" rows={6} label="Loading campus clinic visits..." />
      ) : rows.length === 0 ? (
        <Card className="p-6">
          <EmptyState>No clinic visits match the current filters.</EmptyState>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Medical Alert</th>
                  <th className="px-4 py-3">Visited</th>
                  <th className="px-4 py-3">Complaint &amp; Vitals</th>
                  <th className="px-4 py-3">Treatment</th>
                  <th className="px-4 py-3">Disposition</th>
                  <th className="px-4 py-3">Guardian</th>
                  {canWrite || canDelete ? (
                    <th className="px-4 py-3 text-right">Action</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y crm-border text-xs">
                {rows.map((visit) => (
                  <tr key={visit.id} className="crm-hover align-top">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenStudent(visit.student_id)}
                        className="text-left"
                      >
                        <div className="font-semibold text-main hover:underline">
                          {visit.student_name}
                        </div>
                        <div className="num-tabular text-[11px] text-sub">
                          {visit.student_code} · {visit.classroom_name || visit.campus_name}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        {visit.welfare.has_allergy_alert ? (
                          <Badge tone="danger">Allergy: {visit.welfare.allergies}</Badge>
                        ) : (
                          <span className="text-[11px] text-sub">No allergies</span>
                        )}
                        {visit.welfare.blood_group ? (
                          <Badge tone="info">Blood {visit.welfare.blood_group}</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-body">
                      <div className="num-tabular">{formatMonroviaDateTime(visit.visited_at)}</div>
                      <div className="text-[11px] text-sub">{visit.campus_name}</div>
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <div className="font-medium text-main">{visit.complaint}</div>
                      {visit.vital_notes ? (
                        <div className="mt-0.5 text-[11px] text-sub">{visit.vital_notes}</div>
                      ) : null}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-body">
                      {visit.treatment || <span className="text-sub">—</span>}
                      <div className="mt-0.5 text-[11px] text-sub">
                        By {visit.recorded_by_name}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge tone={dispositionTone(visit.disposition)}>
                        {visit.disposition_label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge tone={visit.guardian_notified ? 'success' : 'neutral'}>
                        {visit.guardian_notified ? 'Notified' : 'Not notified'}
                      </Badge>
                    </td>
                    {canWrite || canDelete ? (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canWrite ? (
                            <Button
                              variant="secondary"
                              className="px-2 py-1 text-[11px]"
                              onClick={() => {
                                setEditingVisit(visit)
                                setModalOpen(true)
                              }}
                            >
                              Edit
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button
                              variant="secondary"
                              className="px-2 py-1 text-[11px] text-rose-600"
                              onClick={() => setDeletingVisit(visit)}
                            >
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t crm-border px-4 py-3 text-xs">
            <span className="num-tabular text-sub">
              {count} visits · page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-[11px]"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-[11px]"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {modalOpen ? (
        <LogClinicVisitModal
          open
          editingVisit={editingVisit}
          onClose={() => {
            setModalOpen(false)
            setEditingVisit(null)
          }}
          onSaved={() => {
            reload()
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deletingVisit !== null}
        title="Delete clinic visit?"
        message={
          deletingVisit
            ? `This removes the clinic visit logged for ${deletingVisit.student_name} on ${formatMonroviaDateTime(deletingVisit.visited_at)}. This action is recorded in the audit log.`
            : ''
        }
        confirmLabel="Delete Visit"
        busy={deleteBusy}
        destructive
        onClose={() => setDeletingVisit(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
