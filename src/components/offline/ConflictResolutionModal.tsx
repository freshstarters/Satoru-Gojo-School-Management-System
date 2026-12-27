import { useMemo, useState } from 'react'
import { Badge } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Modal } from '../Modal.tsx'
import type { OutboxItem } from '../../offline/db.ts'
import {
  resolveKeepMine,
  resolveKeepServer,
  resolveMerge,
} from '../../offline/syncEngine.ts'

type DiffChoice = 'server' | 'mine'

function formatValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—'
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val)
    } catch {
      return String(val)
    }
  }
  return String(val)
}

export function ConflictResolutionModal({
  item,
  onClose,
}: {
  item: OutboxItem | null
  onClose: () => void
}) {
  const [choices, setChoices] = useState<Record<string, DiffChoice>>({})
  const [busy, setBusy] = useState(false)

  const gradeRows = useMemo(() => {
    if (!item || item.resource !== 'grades') return null
    const localPayload = (item.payload ?? {}) as { entries?: Array<Record<string, unknown>> }
    const serverPayload = (item.conflictServerRecord ?? {}) as {
      marking_period?: { code?: string; label?: string }
      rows?: Array<Record<string, unknown>>
    }
    const periodCode = String(serverPayload.marking_period?.code ?? '')
    const serverRows = Array.isArray(serverPayload.rows) ? serverPayload.rows : []
    const localByStudent = new Map<string, Record<string, unknown>>()
    for (const entry of localPayload.entries ?? []) {
      localByStudent.set(String(entry.student_id ?? ''), entry)
    }
    return {
      periodCode,
      periodLabel: String(serverPayload.marking_period?.label ?? periodCode),
      diffs: serverRows
        .map((row) => {
          const sid = String(row.student_id ?? '')
          const local = localByStudent.get(sid)
          if (!local) return null
          const scores = (row.scores ?? {}) as Record<string, unknown>
          const serverScore = scores[periodCode] ?? null
          const localScore =
            local.score === '' || local.score === undefined ? null : Number(local.score)
          const serverRemark = String(row.teacher_remark ?? '')
          const localRemark = String(local.teacher_remark ?? '')
          if (serverScore === localScore && serverRemark === localRemark) return null
          return {
            key: sid,
            name: String(row.full_name ?? row.student_code ?? sid),
            studentCode: String(row.student_code ?? ''),
            serverScore,
            localScore,
            serverRemark,
            localRemark,
          }
        })
        .filter((row): row is NonNullable<typeof row> => row != null),
    }
  }, [item])

  const fieldDiffs = useMemo(() => {
    if (!item || item.resource === 'grades') return []
    const local =
      item.payload && typeof item.payload === 'object'
        ? (item.payload as Record<string, unknown>)
        : {}
    const server =
      item.conflictServerRecord && typeof item.conflictServerRecord === 'object'
        ? (item.conflictServerRecord as Record<string, unknown>)
        : {}
    const keys = Array.from(new Set([...Object.keys(local), ...Object.keys(server)]))
    return keys
      .filter((key) => key !== 'updated_at' && key !== 'created_at' && key !== 'id')
      .map((key) => ({
        key,
        serverValue: server[key],
        localValue: local[key],
      }))
      .filter((row) => formatValue(row.serverValue) !== formatValue(row.localValue))
  }, [item])

  if (!item || item.id === undefined) return null
  const outboxId = item.id

  function choiceFor(key: string): DiffChoice {
    return choices[key] ?? 'mine'
  }

  async function handleKeepServer() {
    setBusy(true)
    try {
      await resolveKeepServer(outboxId)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  async function handleKeepMine() {
    setBusy(true)
    try {
      await resolveKeepMine(outboxId)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  async function handleMerge() {
    setBusy(true)
    try {
      if (item?.resource === 'grades' && gradeRows) {
        const localPayload = (item.payload ?? {}) as {
          classroom_id?: string
          subject_id?: string
          marking_period_id?: string
          entries?: Array<Record<string, unknown>>
        }
        const diffById = new Map(gradeRows.diffs.map((d) => [d.key, d]))
        const mergedEntries = (localPayload.entries ?? []).map((entry) => {
          const sid = String(entry.student_id ?? '')
          const diff = diffById.get(sid)
          if (!diff) return entry
          if (choiceFor(sid) === 'server') {
            return {
              student_id: sid,
              score: diff.serverScore,
              teacher_remark: diff.serverRemark,
            }
          }
          return entry
        })
        await resolveMerge(outboxId, {
          ...localPayload,
          entries: mergedEntries,
        })
      } else {
        const local =
          item?.payload && typeof item.payload === 'object'
            ? (item.payload as Record<string, unknown>)
            : {}
        const merged: Record<string, unknown> = { ...local }
        for (const diff of fieldDiffs) {
          if (choiceFor(diff.key) === 'server') {
            merged[diff.key] = diff.serverValue
          }
        }
        await resolveMerge(outboxId, merged)
      }
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={Boolean(item)}
      title="Resolve sync conflict"
      subtitle={item.conflictDetail || 'This record changed on the server while you were offline.'}
      maxWidthClass="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" disabled={busy} onClick={() => void handleKeepServer()}>
            Keep Server
          </Button>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" disabled={busy} onClick={() => void handleMerge()}>
            Merge Selected
          </Button>
          <Button className="px-3 py-1.5 text-xs" disabled={busy} onClick={() => void handleKeepMine()}>
            Keep Mine
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-2.5 crm-subtle">
          <span className="font-semibold text-main">{item.label}</span>
          <Badge tone="warn">409 Conflict</Badge>
        </div>

        {gradeRows ? (
          gradeRows.diffs.length === 0 ? (
            <p className="text-xs text-sub">
              The sheet timestamp changed on the server, but no individual entered score differs. Choose Keep Server or Keep Mine to finish syncing.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto rounded-lg border crm-border">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b text-[11px] uppercase text-sub crm-border">
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2">Server ({gradeRows.periodLabel})</th>
                    <th className="px-3 py-2">Your Offline Edit</th>
                    <th className="px-3 py-2 text-right">Use</th>
                  </tr>
                </thead>
                <tbody className="divide-y crm-border">
                  {gradeRows.diffs.map((diff) => {
                    const selected = choiceFor(diff.key)
                    return (
                      <tr key={diff.key}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-main">{diff.name}</div>
                          <div className="text-[11px] text-sub num-tabular">{diff.studentCode}</div>
                        </td>
                        <td className="px-3 py-2 num-tabular">
                          <div className="text-main">{formatValue(diff.serverScore)}</div>
                          {diff.serverRemark ? <div className="text-[11px] text-sub">{diff.serverRemark}</div> : null}
                        </td>
                        <td className="px-3 py-2 num-tabular">
                          <div className="font-semibold text-main">{formatValue(diff.localScore)}</div>
                          {diff.localRemark ? <div className="text-[11px] text-sub">{diff.localRemark}</div> : null}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <div className="inline-flex gap-1">
                            <Button
                              variant={selected === 'server' ? 'primary' : 'secondary'}
                              className="px-2 py-0.5 text-[11px]"
                              onClick={() => setChoices((prev) => ({ ...prev, [diff.key]: 'server' }))}
                            >
                              Server
                            </Button>
                            <Button
                              variant={selected === 'mine' ? 'primary' : 'secondary'}
                              className="px-2 py-0.5 text-[11px]"
                              onClick={() => setChoices((prev) => ({ ...prev, [diff.key]: 'mine' }))}
                            >
                              Mine
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : fieldDiffs.length === 0 ? (
          <p className="text-xs text-sub">
            The server record was updated after your offline read. Choose Keep Server to discard your queued edit or Keep Mine to overwrite with your version.
          </p>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded-lg border crm-border">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b text-[11px] uppercase text-sub crm-border">
                  <th className="px-3 py-2">Field</th>
                  <th className="px-3 py-2">Server Version</th>
                  <th className="px-3 py-2">Your Offline Edit</th>
                  <th className="px-3 py-2 text-right">Use</th>
                </tr>
              </thead>
              <tbody className="divide-y crm-border">
                {fieldDiffs.map((diff) => {
                  const selected = choiceFor(diff.key)
                  return (
                    <tr key={diff.key}>
                      <td className="px-3 py-2 font-medium text-main">{diff.key}</td>
                      <td className="px-3 py-2 text-sub break-all">{formatValue(diff.serverValue)}</td>
                      <td className="px-3 py-2 font-medium text-main break-all">{formatValue(diff.localValue)}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <Button
                            variant={selected === 'server' ? 'primary' : 'secondary'}
                            className="px-2 py-0.5 text-[11px]"
                            onClick={() => setChoices((prev) => ({ ...prev, [diff.key]: 'server' }))}
                          >
                            Server
                          </Button>
                          <Button
                            variant={selected === 'mine' ? 'primary' : 'secondary'}
                            className="px-2 py-0.5 text-[11px]"
                            onClick={() => setChoices((prev) => ({ ...prev, [diff.key]: 'mine' }))}
                          >
                            Mine
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  )
}
