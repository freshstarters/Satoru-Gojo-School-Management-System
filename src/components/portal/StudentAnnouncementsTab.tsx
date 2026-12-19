import type { AnnouncementRecord } from '../../service/communications.ts'
import { formatMonroviaDateTime } from '../../utils/datetime.ts'
import { Badge } from '../Badge.tsx'
import { Card } from '../Card.tsx'
import { EmptyState } from '../EmptyState.tsx'

export function StudentAnnouncementsTab({
  announcements,
}: {
  announcements: AnnouncementRecord[]
}) {
  if (announcements.length === 0) {
    return (
      <EmptyState>No school announcements have been published for your group yet.</EmptyState>
    )
  }

  return (
    <div className="space-y-3">
      {announcements.map((item) => (
        <Card key={item.id} className="space-y-2 p-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-sm font-semibold text-main">{item.title}</h2>
            <Badge tone="info">{item.audience_label || item.audience_type}</Badge>
          </div>
          <p className="whitespace-pre-line leading-relaxed text-body">{item.body}</p>
          <div className="text-[11px] text-sub">
            Published {formatMonroviaDateTime(item.published_at || item.created_at)}
          </div>
        </Card>
      ))}
    </div>
  )
}
