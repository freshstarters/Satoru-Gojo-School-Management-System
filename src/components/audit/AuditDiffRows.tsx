import { useState } from 'react'

type DiffEntry = {
  key: string
  before: string
  after: string
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function computeDiffEntries(
  beforeJson: Record<string, unknown> | null,
  afterJson: Record<string, unknown> | null,
): DiffEntry[] {
  const before = beforeJson && typeof beforeJson === 'object' ? beforeJson : {}
  const after = afterJson && typeof afterJson === 'object' ? afterJson : {}
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
  const entries: DiffEntry[] = []
  for (const key of keys) {
    const bVal = before[key]
    const aVal = after[key]
    const bStr = formatValue(bVal)
    const aStr = formatValue(aVal)
    if (Object.keys(before).length > 0 && Object.keys(after).length > 0 && bStr === aStr) {
      continue
    }
    entries.push({ key, before: bStr, after: aStr })
  }
  return entries
}

export function AuditDiffRows({
  beforeJson,
  afterJson,
  entityType,
  entityId,
  ipAddress,
}: {
  beforeJson: Record<string, unknown> | null
  afterJson: Record<string, unknown> | null
  entityType: string
  entityId: string
  ipAddress: string | null
}) {
  const [expanded, setExpanded] = useState(false)
  const diffs = computeDiffEntries(beforeJson, afterJson)
  const visibleDiffs = expanded ? diffs : diffs.slice(0, 3)
  const hasMore = diffs.length > 3 || Boolean(entityId) || Boolean(ipAddress)

  if (diffs.length === 0 && !entityId && !ipAddress) return null

  return (
    <div className="space-y-1 pt-1">
      {visibleDiffs.map((entry) => (
        <div
          key={entry.key}
          className="flex flex-wrap items-center gap-1.5 text-[11px] leading-snug text-body"
        >
          <span className="font-medium text-sub">{entry.key}:</span>
          <span className="rounded bg-slate-500/10 px-1.5 py-0.5 text-sub num-tabular">
            {entry.before}
          </span>
          <svg
            className="h-3 w-3 shrink-0 text-sub"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3.5 8h9" />
            <path d="M8.75 4.25L12.5 8l-3.75 3.75" />
          </svg>
          <span className="rounded bg-blue-500/10 px-1.5 py-0.5 font-medium text-main num-tabular">
            {entry.after}
          </span>
        </div>
      ))}
      {expanded && (entityId || ipAddress) ? (
        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-sub num-tabular">
          {entityId ? (
            <span>
              {entityType} #{entityId.slice(0, 8)}
            </span>
          ) : null}
          {ipAddress ? <span>IP {ipAddress}</span> : null}
        </div>
      ) : null}
      {hasMore ? (
        <button
          type="button"
          className="text-[11px] font-medium hover:underline"
          style={{ color: 'var(--brand-text)' }}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? 'Hide details' : diffs.length > 3 ? `Show ${diffs.length - 3} more & details` : 'Details'}
        </button>
      ) : null}
    </div>
  )
}
