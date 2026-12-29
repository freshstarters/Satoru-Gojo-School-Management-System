import { useCallback, useEffect, useMemo, useState } from 'react'
import { pushToast } from '../../hooks/useToasts.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  exportPromotionDecisionsCsv,
  fetchPromotionDecisions,
  type PromotionDecisionRecord,
  type PromotionOutcome,
} from '../../service/promotions.ts'
import type { AcademicYear } from '../../service/settings.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { DataTable } from '../DataTable.tsx'
import { ErrorState } from '../EmptyState.tsx'
import { Select } from '../Select.tsx'
import { LoadingState } from '../LoadingState.tsx'

function outcomeTone(outcome: PromotionOutcome): BadgeTone {
  if (outcome === 'promoted' || outcome === 'graduated') return 'success'
  if (outcome === 'probation') return 'warn'
  return 'danger'
}

export function PromotionHistoryPanel({ years }: { years: AcademicYear[] }) {
  const [fromYearId, setFromYearId] = useState('')
  const [outcome, setOutcome] = useState<PromotionOutcome | ''>('')
  const [overriddenOnly, setOverriddenOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<PromotionDecisionRecord[]>([])
  const [count, setCount] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrev, setHasPrev] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [exportBusy, setExportBusy] = useState(false)

  const loadDecisions = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchPromotionDecisions({
        from_academic_year: fromYearId || undefined,
        outcome,
        overridden_only: overriddenOnly,
        q: search.trim() || undefined,
        page,
        page_size: 25,
      })
      setRows(data.results)
      setCount(data.count)
      setHasNext(Boolean(data.next))
      setHasPrev(Boolean(data.previous))
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not load promotion history.')
    } finally {
      setLoading(false)
    }
  }, [fromYearId, outcome, overriddenOnly, search, page])

  useEffect(() => {
    let cancelled = false
    fetchPromotionDecisions({
      from_academic_year: fromYearId || undefined,
      outcome,
      overridden_only: overriddenOnly,
      q: search.trim() || undefined,
      page,
      page_size: 25,
    })
      .then((data) => {
        if (cancelled) return
        setRows(data.results)
        setCount(data.count)
        setHasNext(Boolean(data.next))
        setHasPrev(Boolean(data.previous))
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(isApiError(err) ? err.detail : 'Could not load promotion history.')
      })
    return () => {
      cancelled = true
    }
  }, [fromYearId, outcome, overriddenOnly, search, page])

  const yearOptions = useMemo(
    () => [
      { value: '', label: 'All source years' },
      ...years.map((y) => ({ value: y.id, label: y.label })),
    ],
    [years],
  )

  const outcomeOptions = [
    { value: '', label: 'All outcomes' },
    { value: 'promoted', label: 'Promoted' },
    { value: 'probation', label: 'Probation' },
    { value: 'retained', label: 'Retained' },
    { value: 'graduated', label: 'Graduated' },
  ]

  const hasFilters = Boolean(fromYearId || outcome || overriddenOnly || search)

  async function handleExport() {
    setExportBusy(true)
    try {
      await exportPromotionDecisionsCsv({
        from_academic_year: fromYearId || undefined,
        outcome,
        overridden_only: overriddenOnly,
        q: search.trim() || undefined,
      })
      pushToast('Promotion decisions CSV downloaded.', 'success')
    } catch (err) {
      pushToast(isApiError(err) ? err.detail : 'Could not export CSV.', 'danger')
    } finally {
      setExportBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Search student or override reason..."
            aria-label="Search promotion decisions"
            className="crm-input w-64 px-3 py-1.5 text-xs"
          />
          <div className="w-44">
            <Select
              ariaLabel="Source Academic Year"
              value={fromYearId}
              options={yearOptions}
              onChange={(value) => {
                setFromYearId(value)
                setPage(1)
              }}
            />
          </div>
          <div className="w-40">
            <Select
              ariaLabel="Outcome"
              value={outcome}
              options={outcomeOptions}
              onChange={(value) => {
                setOutcome(value as PromotionOutcome | '')
                setPage(1)
              }}
            />
          </div>
          <Button
            variant={overriddenOnly ? 'primary' : 'secondary'}
            className="px-3 py-1.5 text-xs"
            onClick={() => {
              setOverriddenOnly((v) => !v)
              setPage(1)
            }}
          >
            Overrides Only
          </Button>
          <ClearFiltersButton
            visible={hasFilters}
            onClick={() => {
              setFromYearId('')
              setOutcome('')
              setOverriddenOnly(false)
              setSearch('')
              setPage(1)
            }}
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-sub num-tabular">
            {count} {count === 1 ? 'decision' : 'decisions'}
          </span>
          <Button
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            disabled={exportBusy}
            onClick={() => void handleExport()}
          >
            {exportBusy ? 'Exporting...' : 'Export CSV'}
          </Button>
        </div>
      </div>

      {error ? <ErrorState onRetry={() => void loadDecisions()}>{error}</ErrorState> : null}

      {!error && loading && rows.length === 0 ? (
        <LoadingState variant="table" rows={5} label="Loading promotion decisions..." />
      ) : null}

      {!error && (!loading || rows.length > 0) ? (
        <DataTable
          rows={rows}
          empty="No promotion decisions match the current filters."
          columns={[
            {
              key: 'student',
              header: 'Student',
              render: (row) => (
                <div>
                  <div className="font-medium text-main">{row.student_name}</div>
                  <div className="text-[11px] text-sub num-tabular">{row.student_code}</div>
                </div>
              ),
            },
            {
              key: 'path',
              header: 'Transition',
              render: (row) => (
                <div className="text-xs">
                  <div className="text-main">
                    {row.from_academic_year_label} → {row.to_academic_year_label}
                  </div>
                  <div className="text-[11px] text-sub">
                    {row.from_classroom || '—'} → {row.to_classroom || '—'}
                  </div>
                </div>
              ),
            },
            {
              key: 'avg',
              header: 'Yearly Avg',
              numeric: true,
              render: (row) => (row.yearly_avg ? `${row.yearly_avg}%` : '—'),
            },
            {
              key: 'recommended',
              header: 'Recommended',
              render: (row) => (
                <Badge tone={outcomeTone(row.recommended_outcome)}>
                  <span className="py-0 text-[10px]">{row.recommended_label}</span>
                </Badge>
              ),
            },
            {
              key: 'final',
              header: 'Final',
              render: (row) => (
                <div className="flex flex-wrap items-center gap-1">
                  <Badge tone={outcomeTone(row.final_outcome)}>
                    <span className="py-0 text-[10px]">{row.final_label}</span>
                  </Badge>
                  {row.is_overridden ? (
                    <Badge tone="warn">
                      <span className="py-0 text-[10px]">Override</span>
                    </Badge>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'reason',
              header: 'Override Reason',
              render: (row) => <span className="text-sub">{row.override_reason || '—'}</span>,
            },
            {
              key: 'decided',
              header: 'Decided By',
              render: (row) => (
                <div className="text-xs">
                  <div className="text-main">{row.decided_by_name || '—'}</div>
                  <div className="text-[11px] text-sub num-tabular">
                    {formatMonroviaDateTime(row.created_at)}
                  </div>
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {hasPrev || hasNext ? (
        <div className="flex items-center justify-between text-xs">
          <Button
            variant="secondary"
            className="px-3 py-1 text-xs"
            disabled={!hasPrev || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-sub num-tabular">Page {page}</span>
          <Button
            variant="secondary"
            className="px-3 py-1 text-xs"
            disabled={!hasNext || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>
  )
}
