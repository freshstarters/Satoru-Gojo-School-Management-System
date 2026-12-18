import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/useAuth.ts'
import { roleLabel } from '../../navigation.ts'
import { fetchAuditLogs, type AuditEventRecord } from '../../service/audit.ts'
import { isApiError } from '../../service/apiClient.ts'
import {
  exportPromotionDecisionsCsv,
  fetchPromotionDecisions,
  type PromotionDecisionRecord,
} from '../../service/promotions.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { ClearFiltersButton } from '../ClearFiltersButton.tsx'
import { DatePicker } from '../DatePicker.tsx'
import { Drawer } from '../Drawer.tsx'
import { EmptyState, ErrorState } from '../EmptyState.tsx'
import { Select } from '../Select.tsx'
import { Subtabs } from '../Subtabs.tsx'
import { AuditDiffRows } from './AuditDiffRows.tsx'
import { subscribeAuditChanged, type AuditDrawerTab } from './auditDrawerBus.ts'

const PROMOTION_ROLES = new Set(['principal', 'registrar', 'vice_principal_instruction'])

function actionTone(action: string): BadgeTone {
  if (action.includes('void') || action.includes('fail') || action.includes('mismatch') || action.includes('delete') || action.includes('deactivat')) {
    return 'danger'
  }
  if (action.includes('unlock') || action.includes('override') || action.includes('edit_after_lock')) {
    return 'warn'
  }
  if (action.includes('create') || action.includes('enroll') || action.includes('recorded') || action.includes('login_success')) {
    return 'success'
  }
  return 'info'
}

function outcomeTone(outcome: string): BadgeTone {
  if (outcome === 'promoted' || outcome === 'graduated') return 'success'
  if (outcome === 'probation') return 'warn'
  return 'danger'
}

export function AuditDrawer({
  open,
  initialTab = 'log',
  onClose,
}: {
  open: boolean
  initialTab?: AuditDrawerTab
  onClose: () => void
}) {
  const { user } = useAuth()
  const role = user?.role ?? ''
  const canSeePromotions = PROMOTION_ROLES.has(role)

  const [selectedTab, setSelectedTab] = useState<AuditDrawerTab | null>(null)
  const tab: AuditDrawerTab =
    selectedTab ?? (initialTab === 'promotions' && canSeePromotions ? 'promotions' : 'log')
  const [actorFilter, setActorFilter] = useState('')
  const [moduleFilter, setModuleFilter] = useState('')
  const [entityFilter, setEntityFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  const [events, setEvents] = useState<AuditEventRecord[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrev, setHasPrev] = useState(false)
  const [availableModules, setAvailableModules] = useState<string[]>([])
  const [availableEntities, setAvailableEntities] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [promoRows, setPromoRows] = useState<PromotionDecisionRecord[]>([])
  const [promoLoading, setPromoLoading] = useState(false)
  const [promoError, setPromoError] = useState('')
  const [promoOverriddenOnly, setPromoOverriddenOnly] = useState(false)
  const [promoSearch, setPromoSearch] = useState('')
  const [exportBusy, setExportBusy] = useState(false)

  const loadLogs = useCallback(async () => {
    if (!open) return
    setLoading(true)
    setError('')
    try {
      const data = await fetchAuditLogs({
        actor: actorFilter.trim() || undefined,
        module: moduleFilter || undefined,
        entity_type: entityFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: 25,
      })
      setEvents(data.results)
      setTotalCount(data.count)
      setHasNext(Boolean(data.next))
      setHasPrev(Boolean(data.previous))
      setAvailableModules(data.available_modules ?? [])
      setAvailableEntities(data.available_entity_types ?? [])
    } catch (err) {
      setError(isApiError(err) ? err.detail : 'Could not load audit events.')
    } finally {
      setLoading(false)
    }
  }, [open, actorFilter, moduleFilter, entityFilter, dateFrom, dateTo, page])

  const loadPromotions = useCallback(async () => {
    if (!open || !canSeePromotions) return
    setPromoLoading(true)
    setPromoError('')
    try {
      const data = await fetchPromotionDecisions({
        overridden_only: promoOverriddenOnly,
        q: promoSearch.trim() || undefined,
        page_size: 25,
      })
      setPromoRows(data.results)
    } catch (err) {
      setPromoError(isApiError(err) ? err.detail : 'Could not load promotion decisions.')
    } finally {
      setPromoLoading(false)
    }
  }, [open, canSeePromotions, promoOverriddenOnly, promoSearch])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    if (tab === 'log') {
      fetchAuditLogs({
        actor: actorFilter.trim() || undefined,
        module: moduleFilter || undefined,
        entity_type: entityFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: 25,
      })
        .then((data) => {
          if (cancelled) return
          setEvents(data.results)
          setTotalCount(data.count)
          setHasNext(Boolean(data.next))
          setHasPrev(Boolean(data.previous))
          setAvailableModules(data.available_modules ?? [])
          setAvailableEntities(data.available_entity_types ?? [])
          setError('')
        })
        .catch((err) => {
          if (!cancelled) setError(isApiError(err) ? err.detail : 'Could not load audit events.')
        })
    } else if (canSeePromotions) {
      fetchPromotionDecisions({
        overridden_only: promoOverriddenOnly,
        q: promoSearch.trim() || undefined,
        page_size: 25,
      })
        .then((data) => {
          if (cancelled) return
          setPromoRows(data.results)
          setPromoError('')
        })
        .catch((err) => {
          if (!cancelled) setPromoError(isApiError(err) ? err.detail : 'Could not load promotion decisions.')
        })
    }
    return () => {
      cancelled = true
    }
  }, [
    open,
    tab,
    canSeePromotions,
    actorFilter,
    moduleFilter,
    entityFilter,
    dateFrom,
    dateTo,
    page,
    promoOverriddenOnly,
    promoSearch,
  ])

  useEffect(() => {
    if (!open) return
    return subscribeAuditChanged(() => {
      if (tab === 'log') void loadLogs()
      else void loadPromotions()
    })
  }, [open, tab, loadLogs, loadPromotions])

  const hasFilters = Boolean(actorFilter || moduleFilter || entityFilter || dateFrom || dateTo)

  const moduleOptions = useMemo(
    () => [
      { value: '', label: 'All modules' },
      ...availableModules.map((mod) => ({ value: mod, label: mod })),
    ],
    [availableModules],
  )

  const entityOptions = useMemo(
    () => [
      { value: '', label: 'All entities' },
      ...availableEntities.map((ent) => ({ value: ent, label: ent })),
    ],
    [availableEntities],
  )

  async function handleExportCsv() {
    setExportBusy(true)
    try {
      await exportPromotionDecisionsCsv({
        overridden_only: promoOverriddenOnly,
        q: promoSearch.trim() || undefined,
      })
    } finally {
      setExportBusy(false)
    }
  }

  return (
    <Drawer
      open={open}
      title="Campus Audit Log"
      width="min(100%, 36rem)"
      onClose={() => {
        setSelectedTab(null)
        onClose()
      }}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-sub">
            Immutable record of sensitive writes, security events, and diffs.
          </p>
          {canSeePromotions ? (
            <Subtabs
              tabs={[
                { id: 'log', label: 'Campus Log' },
                { id: 'promotions', label: 'Promotion Decisions' },
              ]}
              value={tab}
              onChange={(next) => setSelectedTab(next as AuditDrawerTab)}
            />
          ) : null}
        </div>

        {tab === 'log' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={actorFilter}
                onChange={(event) => {
                  setActorFilter(event.target.value)
                  setPage(1)
                }}
                placeholder="Filter by actor name or email..."
                aria-label="Filter by actor"
                className="crm-input w-full px-3 py-1.5 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <Select
                  ariaLabel="Module"
                  value={moduleFilter}
                  options={moduleOptions}
                  onChange={(value) => {
                    setModuleFilter(value)
                    setPage(1)
                  }}
                />
                <Select
                  ariaLabel="Entity Type"
                  value={entityFilter}
                  options={entityOptions}
                  onChange={(value) => {
                    setEntityFilter(value)
                    setPage(1)
                  }}
                />
              </div>
              <DatePicker
                ariaLabel="From date"
                value={dateFrom}
                onChange={(value) => {
                  setDateFrom(value)
                  setPage(1)
                }}
              />
              <DatePicker
                ariaLabel="To date"
                value={dateTo}
                onChange={(value) => {
                  setDateTo(value)
                  setPage(1)
                }}
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-sub num-tabular">
                {totalCount} {totalCount === 1 ? 'event' : 'events'}
              </span>
              <div className="flex items-center gap-2">
                <ClearFiltersButton
                  visible={hasFilters}
                  onClick={() => {
                    setActorFilter('')
                    setModuleFilter('')
                    setEntityFilter('')
                    setDateFrom('')
                    setDateTo('')
                    setPage(1)
                  }}
                />
                <Button
                  variant="secondary"
                  className="px-2.5 py-1 text-xs"
                  disabled={loading}
                  onClick={() => void loadLogs()}
                >
                  {loading ? 'Refreshing...' : 'Refresh'}
                </Button>
              </div>
            </div>

            {error ? <ErrorState>{error}</ErrorState> : null}
            {!error && !loading && events.length === 0 ? (
              <EmptyState>No audit events match the current filters.</EmptyState>
            ) : null}

            <div className="space-y-2.5">
              {events.map((item) => (
                <div key={item.id} className="crm-subtle space-y-1.5 rounded-lg p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-main">{item.actor_name || 'System'}</span>
                      {item.role ? (
                        <Badge tone="neutral">
                          <span className="py-0 text-[10px]">{roleLabel(item.role)}</span>
                        </Badge>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-sub num-tabular">
                      {formatMonroviaDateTime(item.created_at)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.module ? (
                      <Badge tone="neutral">
                        <span className="py-0 text-[10px]">{item.module}</span>
                      </Badge>
                    ) : null}
                    <Badge tone={actionTone(item.action)}>
                      <span className="py-0 text-[10px]">{item.action}</span>
                    </Badge>
                    <span className="text-body">{item.headline}</span>
                  </div>
                  <AuditDiffRows
                    beforeJson={item.before_json}
                    afterJson={item.after_json}
                    entityType={item.entity_type}
                    entityId={item.entity_id}
                    ipAddress={item.ip_address}
                  />
                </div>
              ))}
            </div>

            {hasPrev || hasNext ? (
              <div className="flex items-center justify-between border-t crm-border pt-3 text-xs">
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
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={promoSearch}
                onChange={(event) => setPromoSearch(event.target.value)}
                placeholder="Search student or override reason..."
                aria-label="Search promotion decisions"
                className="crm-input min-w-[12rem] flex-1 px-3 py-1.5 text-xs"
              />
              <Button
                variant={promoOverriddenOnly ? 'primary' : 'secondary'}
                className="px-2.5 py-1.5 text-xs"
                onClick={() => setPromoOverriddenOnly((v) => !v)}
              >
                Overrides Only
              </Button>
              <Button
                variant="secondary"
                className="px-2.5 py-1.5 text-xs"
                disabled={exportBusy}
                onClick={() => void handleExportCsv()}
              >
                {exportBusy ? 'Exporting...' : 'Export CSV'}
              </Button>
            </div>

            {promoError ? <ErrorState>{promoError}</ErrorState> : null}
            {!promoError && !promoLoading && promoRows.length === 0 ? (
              <EmptyState>No promotion decisions recorded yet.</EmptyState>
            ) : null}

            <div className="space-y-2.5">
              {promoRows.map((row) => (
                <div key={row.id} className="crm-subtle space-y-1.5 rounded-lg p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-main">
                      {row.student_name}{' '}
                      <span className="font-normal text-sub num-tabular">({row.student_code})</span>
                    </div>
                    <span className="text-[11px] text-sub num-tabular">
                      {formatMonroviaDateTime(row.created_at)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-sub">
                    <span>{row.from_academic_year_label} → {row.to_academic_year_label}</span>
                    {row.yearly_avg ? <span className="num-tabular">· Avg {row.yearly_avg}%</span> : null}
                    {row.decided_by_name ? <span>· By {row.decided_by_name}</span> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={outcomeTone(row.recommended_outcome)}>
                      <span className="py-0 text-[10px]">Rec: {row.recommended_label}</span>
                    </Badge>
                    <Badge tone={outcomeTone(row.final_outcome)}>
                      <span className="py-0 text-[10px]">Final: {row.final_label}</span>
                    </Badge>
                    {row.is_overridden ? (
                      <Badge tone="warn">
                        <span className="py-0 text-[10px]">Override</span>
                      </Badge>
                    ) : null}
                  </div>
                  {row.override_reason ? (
                    <p className="text-[11px] text-body">Reason: {row.override_reason}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  )
}
