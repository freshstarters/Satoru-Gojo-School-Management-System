import { Button } from '../Button.tsx'
import { useSyncState } from '../../hooks/useSyncState.ts'
import { openSyncDrawer } from './syncDrawerBus.ts'

export function ConflictBanner() {
  const { conflictCount, failedCount } = useSyncState()
  if (conflictCount === 0 && failedCount === 0) return null

  const isConflict = conflictCount > 0
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-main"
    >
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
        <span className="font-medium">
          {isConflict
            ? `${conflictCount} offline sync ${conflictCount === 1 ? 'conflict needs' : 'conflicts need'} review.`
            : `${failedCount} queued offline ${failedCount === 1 ? 'change failed' : 'changes failed'} to sync.`}
        </span>
      </div>
      <Button
        variant="secondary"
        className="px-2.5 py-1 text-[11px]"
        onClick={() => openSyncDrawer()}
      >
        {isConflict ? 'Review conflicts' : 'Inspect queue'}
      </Button>
    </div>
  )
}
