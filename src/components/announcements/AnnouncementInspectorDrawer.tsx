import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { formatLrd } from '../../utils/money.ts'
import type { AnnouncementRecord } from '../../service/communications.ts'
import { Badge, type BadgeTone } from '../Badge.tsx'
import { Button } from '../Button.tsx'
import { Drawer } from '../Drawer.tsx'
import { EmptyState } from '../EmptyState.tsx'
import { LoadingState } from '../LoadingState.tsx'

function statusTone(status: string): BadgeTone {
  switch (status) {
    case 'PUBLISHED':
    case 'SENT':
    case 'DELIVERED':
      return 'success'
    case 'SCHEDULED':
    case 'QUEUED':
      return 'info'
    case 'UNCONFIGURED':
    case 'DRAFT':
      return 'warn'
    case 'FAILED':
      return 'danger'
    default:
      return 'neutral'
  }
}

export function AnnouncementInspectorDrawer({
  open,
  loading = false,
  announcement,
  canWrite,
  onClose,
  onEdit,
  onPublish,
  onArchive,
}: {
  open?: boolean
  loading?: boolean
  announcement: AnnouncementRecord | null
  canWrite: boolean
  onClose: () => void
  onEdit: (record: AnnouncementRecord) => void
  onPublish: (record: AnnouncementRecord) => void
  onArchive: (record: AnnouncementRecord) => void
}) {
  return (
    <Drawer
      open={open ?? Boolean(announcement)}
      title={announcement?.title ?? 'Announcement'}
      onClose={onClose}
    >
      {loading ? (
        <div className="space-y-4">
          <LoadingState variant="inline" label="Loading announcement details..." />
          <LoadingState variant="skeleton" rows={5} label="Loading announcement details..." />
        </div>
      ) : announcement ? (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone(announcement.status)}>{announcement.status}</Badge>
            <Badge tone="neutral">{announcement.audience_label}</Badge>
            {announcement.channels.map((ch) => (
              <Badge key={ch} tone="indigo">
                {ch}
              </Badge>
            ))}
          </div>

          <div className="crm-subtle rounded-lg p-3">
            <p className="whitespace-pre-wrap leading-relaxed text-body">{announcement.body}</p>
          </div>

          <div className="crm-card space-y-2 rounded-lg p-3">
            <div className="flex justify-between">
              <span className="text-sub">Created by</span>
              <span className="text-main">{announcement.created_by_name ?? 'Staff'}</span>
            </div>
            {announcement.scheduled_for ? (
              <div className="flex justify-between">
                <span className="text-sub">Scheduled for</span>
                <span className="text-main">{formatMonroviaDateTime(announcement.scheduled_for)}</span>
              </div>
            ) : null}
            {announcement.published_at ? (
              <div className="flex justify-between">
                <span className="text-sub">Published</span>
                <span className="text-main">{formatMonroviaDateTime(announcement.published_at)}</span>
              </div>
            ) : null}
            {announcement.channels.includes('SMS') ? (
              <>
                <div className="flex justify-between">
                  <span className="text-sub">Estimated SMS Cost</span>
                  <span className="num-tabular text-main">
                    {formatLrd(announcement.estimate?.estimated_sms_cost_lrd ?? announcement.estimated_sms_cost_lrd)}
                  </span>
                </div>
                {announcement.status === 'PUBLISHED' ? (
                  <div className="flex justify-between">
                    <span className="text-sub">Actual SMS Sent</span>
                    <span className="num-tabular text-main">
                      {announcement.actual_sms_sent} ({formatLrd(announcement.actual_sms_cost_lrd)})
                    </span>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              {announcement.status === 'DRAFT' || announcement.status === 'SCHEDULED' ? (
                <>
                  <Button
                    variant="secondary"
                    className="px-3 py-1.5 text-xs"
                    onClick={() => onEdit(announcement)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="primary"
                    className="px-3 py-1.5 text-xs"
                    onClick={() => onPublish(announcement)}
                  >
                    Publish & Dispatch
                  </Button>
                </>
              ) : null}
              {announcement.status !== 'ARCHIVED' ? (
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => onArchive(announcement)}
                >
                  Archive
                </Button>
              ) : null}
            </div>
          ) : null}

          {announcement.delivery_logs ? (
            <div className="space-y-2 border-t crm-border pt-3">
              <h3 className="text-xs font-semibold text-main">Delivery Logs</h3>
              {announcement.delivery_logs.length === 0 ? (
                <EmptyState>No delivery attempts logged yet.</EmptyState>
              ) : (
                <div className="space-y-1.5">
                  {announcement.delivery_logs.map((log) => (
                    <div
                      key={log.id}
                      className="crm-subtle flex items-center justify-between rounded px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-main">
                          {log.recipient || 'No recipient'}
                        </div>
                        <div className="text-[11px] uppercase text-sub">
                          {log.channel} {log.provider ? `· ${log.provider}` : ''}
                        </div>
                      </div>
                      <Badge tone={statusTone(log.status)}>{log.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  )
}
