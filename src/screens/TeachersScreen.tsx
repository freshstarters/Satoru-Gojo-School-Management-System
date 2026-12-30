import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/useAuth.ts'
import { Avatar } from '../components/Avatar.tsx'
import { Badge } from '../components/Badge.tsx'
import { Button } from '../components/Button.tsx'
import { Card } from '../components/Card.tsx'
import { ClearFiltersButton } from '../components/ClearFiltersButton.tsx'
import { DirectoryRowMenu, type DirectoryRowMenuTarget } from '../components/DirectoryRowMenu.tsx'
import { Drawer } from '../components/Drawer.tsx'
import { ErrorState } from '../components/EmptyState.tsx'
import { LoadingState } from '../components/LoadingState.tsx'
import { Select } from '../components/Select.tsx'
import { Subtabs } from '../components/Subtabs.tsx'
import { GojoAiButton } from '../components/ai/GojoAiButton.tsx'
import { NewStaffModal } from '../components/teachers/NewStaffModal.tsx'
import { StaffWardsReadOnlyPanel } from '../components/teachers/StaffWardsReadOnlyPanel.tsx'
import { TeacherInspectorDrawer } from '../components/teachers/TeacherInspectorDrawer.tsx'
import { pushToast } from '../hooks/useToasts.ts'
import { fetchCampuses, fetchGradeLevels, type CampusRecord } from '../service/settings.ts'
import { fetchTeacher, fetchTeachers, type StaffRecord } from '../service/teachers.ts'

const INSPECTOR_TABS = new Set(['profile', 'assignments', 'account'])

function dash(value: string | number | null | undefined) {
  if (value == null || value === '') return '—'
  return String(value)
}

function portalTone(status: string) {
  if (status === 'active') return 'success' as const
  if (status === 'invited') return 'info' as const
  if (status === 'inactive') return 'neutral' as const
  return 'warn' as const
}

function portalLabel(status: string) {
  if (status === 'not_invited') return 'Not Invited'
  if (status === 'invited') return 'Invited'
  if (status === 'inactive') return 'Inactive'
  return 'Active'
}

export function TeachersScreen() {
  const { teacherId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const canCreate = user?.role === 'principal'
  const canEdit =
    user?.role === 'principal' || user?.role === 'vice_principal_administration'
  const canChangeRole = user?.role === 'principal'
  const canSeeWards =
    user?.role === 'principal' ||
    user?.role === 'business_manager' ||
    user?.role === 'registrar' ||
    user?.role === 'vice_principal_administration'
  const viewMode = canSeeWards && searchParams.get('view') === 'wards' ? 'wards' : 'directory'

  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [rows, setRows] = useState<StaffRecord[]>([])
  const [count, setCount] = useState(0)
  const q = searchParams.get('q') || ''
  const campusId = searchParams.get('campus') || ''
  const divisionId = searchParams.get('division') || ''
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1)
  const [menu, setMenu] = useState<DirectoryRowMenuTarget | null>(null)
  const [campuses, setCampuses] = useState<CampusRecord[]>([])
  const [divisions, setDivisions] = useState<{ id: string; name: string }[]>([])
  const [addOpen, setAddOpen] = useState(false)
  const [active, setActive] = useState<StaffRecord | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const rawTab = searchParams.get('tab') || 'profile'
  const inspectorTab = INSPECTOR_TABS.has(rawTab) ? rawTab : 'profile'
  const pageSize = 50
  const pageCount = Math.max(1, Math.ceil(count / pageSize))

  const divisionOptions = useMemo(
    () => [{ value: '', label: 'All Divisions' }, ...divisions.map((row) => ({ value: row.id, label: row.name }))],
    [divisions],
  )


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

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [campusRows, gradeRows] = await Promise.all([fetchCampuses(), fetchGradeLevels()])
        if (cancelled) return
        setCampuses(campusRows)
        const byId = new Map<string, string>()
        for (const grade of gradeRows) {
          if (grade.division_id && grade.division) byId.set(grade.division_id, grade.division)
        }
        setDivisions([...byId.entries()].map(([id, name]) => ({ id, name })))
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
        const data = await fetchTeachers({
          q: q.trim() || undefined,
          campus: campusId || undefined,
          division: divisionId || undefined,
          page,
          page_size: pageSize,
        })
        if (cancelled) return
        setRows(data.results)
        setCount(data.count)
        setFailed(false)
        setReady(true)
      } catch {
        if (!cancelled) {
          setFailed(true)
          setReady(true)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [q, campusId, divisionId, page, reloadKey])

  useEffect(() => {
    if (!teacherId) return
    let cancelled = false
    ;(async () => {
      try {
        const row = await fetchTeacher(teacherId)
        if (!cancelled) setActive(row)
      } catch {
        if (!cancelled) {
          setActive(null)
          pushToast('Staff member was not found.', 'warn')
          navigate('/teachers', { replace: true })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [teacherId, navigate, reloadKey])

  useEffect(() => {
    if (!teacherId && searchParams.has('tab')) {
      const next = new URLSearchParams(searchParams)
      next.delete('tab')
      setSearchParams(next, { replace: true })
    }
  }, [teacherId, searchParams, setSearchParams])

  return (
    <section className="w-full space-y-5">
      <div className="flex flex-col gap-3 border-b crm-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-main">Teachers &amp; Administrative Staff</h1>
          <p className="mt-0.5 text-xs text-sub">
            Faculty directory, homeroom leads, subject specialties, and MoE certifications.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSeeWards ? (
            <Subtabs
              tabs={[
                { id: 'directory', label: 'Staff Directory' },
                { id: 'wards', label: 'Staff Wards' },
              ]}
              value={viewMode}
              onChange={(next) => patchFilters({ view: next === 'wards' ? 'wards' : null, page: 1 })}
            />
          ) : null}
          <input
            type="search"
            value={q}
            onChange={(event) => {
              refreshList()
              patchFilters({ q: event.target.value, page: 1 })
            }}
            placeholder="Search staff..."
            className="crm-input w-44 px-3 py-1.5 text-xs"
          />
          <div className="w-40">
            <Select
              value={divisionId}
              ariaLabel="Division filter"
              onChange={(value) => {
                refreshList()
                patchFilters({ division: value, page: 1 })
              }}
              options={divisionOptions}
            />
          </div>
          <div className="w-40">
            <Select
              value={campusId}
              ariaLabel="Campus filter"
              onChange={(value) => {
                refreshList()
                patchFilters({ campus: value, page: 1 })
              }}
              options={[
                { value: '', label: 'All Campuses' },
                ...campuses.map((row) => ({ value: row.id, label: row.name })),
              ]}
            />
          </div>
          <ClearFiltersButton
            visible={Boolean(q || divisionId || campusId)}
            onClick={() => {
              refreshList()
              patchFilters({ q: null, division: null, campus: null, page: 1 })
            }}
          />
          <GojoAiButton pane="teachers" variant="secondary" tooltip="Ask Gojo about staff & leadership" />
          {canCreate ? (
            <Button className="px-3 py-1.5 text-xs" onClick={() => setAddOpen(true)}>
              + Add Staff
            </Button>
          ) : null}
        </div>
      </div>

      {viewMode === 'wards' ? (
        <StaffWardsReadOnlyPanel search={q} />
      ) : (
      <>
      {failed ? (
        <ErrorState
          onRetry={() => {
            refreshList()
            setReloadKey((value) => value + 1)
          }}
        >
          Could not load staff.
        </ErrorState>
      ) : null}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b crm-border text-[11px] font-semibold uppercase text-sub">
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3">Role &amp; Division</th>
                <th className="px-4 py-3">Homeroom</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y crm-border text-xs">
              {!ready ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sub">
                    Loading staff.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sub">
                    No staff match this filter.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    className="crm-hover cursor-pointer"
                    onClick={() => navigate(`/teachers/${row.id}`)}
                    onContextMenu={(event) => {
                      event.preventDefault()
                      setMenu({ type: 'staff', id: row.id, label: row.staff_code, x: event.clientX, y: event.clientY })
                    }}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={row.avatar_url} name={row.full_name} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-main">{row.full_name}</div>
                          <div className="text-[11px] text-sub">{row.staff_code}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-main">{dash(row.job_title || row.role_label)}</div>
                      <div className="text-[11px] text-sub">{dash(row.division)}</div>
                    </td>
                    <td className="px-4 py-3 text-body">
                      {row.homerooms.length ? row.homerooms.map((item) => item.name).join(', ') : '—'}
                    </td>
                    <td className="px-4 py-3 text-body">{row.phone || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={portalTone(row.portal_status)}>{portalLabel(row.portal_status)}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="secondary"
                        className="px-2.5 py-1 text-[11px]"
                        onClick={(event) => {
                          event.stopPropagation()
                          navigate(`/teachers/${row.id}`)
                        }}
                      >
                        Open
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t crm-border px-4 py-3 text-xs">
          <span className="num-tabular text-sub">
            {count} staff · page {page} of {pageCount}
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

      {addOpen ? (
        <NewStaffModal
          open
          campuses={campuses}
          divisions={divisions}
          onClose={() => setAddOpen(false)}
          onCreated={() => {
            setAddOpen(false)
            refreshList()
            patchFilters({ page: 1 })
            setReloadKey((value) => value + 1)
          }}
        />
      ) : null}

      <DirectoryRowMenu
        target={menu}
        onClose={() => setMenu(null)}
        onOpen={(target) => navigate(`/teachers/${target.id}`)}
      />

      {teacherId ? (
        active && active.id === teacherId ? (
          <TeacherInspectorDrawer
            key={active.id}
            open={Boolean(teacherId)}
            staff={active}
            tab={inspectorTab}
            onTab={setInspectorTab}
            canEdit={canEdit}
            canChangeRole={canChangeRole}
            canInvite={canCreate}
            campuses={campuses}
            divisions={divisions}
            onClose={() => {
              setActive(null)
              navigate('/teachers')
            }}
            onSaved={() => setReloadKey((value) => value + 1)}
          />
        ) : (
          <Drawer
            open
            title="Staff details"
            onClose={() => {
              setActive(null)
              navigate('/teachers')
            }}
          >
            <div className="space-y-4">
              <LoadingState variant="inline" label="Loading staff record..." />
              <LoadingState variant="skeleton" rows={6} label="Loading staff record..." />
            </div>
          </Drawer>
        )
      ) : null}
    </section>
  )
}
