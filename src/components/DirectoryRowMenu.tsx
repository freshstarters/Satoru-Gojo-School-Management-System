import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { pushToast } from '../hooks/useToasts.ts'
import { Button } from './Button.tsx'
import { Modal } from './Modal.tsx'

export type DirectoryRowMenuTarget = {
  type: 'student' | 'staff' | 'guardian'
  id: string
  label: string
  x: number
  y: number
}

export function DirectoryRowMenu({
  target,
  onClose,
  onOpen,
  onQuickNote,
}: {
  target: DirectoryRowMenuTarget | null
  onClose: () => void
  onOpen: (target: DirectoryRowMenuTarget) => void
  onQuickNote?: (target: DirectoryRowMenuTarget, note: string) => Promise<void> | void
}) {
  const [noteOpen, setNoteOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!target) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    function onClick() {
      onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('click', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('click', onClick)
    }
  }, [target, onClose])

  useEffect(() => {
    setNoteOpen(false)
    setNote('')
  }, [target])

  if (!target) return null

  const canNote = target.type === 'student' && onQuickNote

  return createPortal(
    <>
      <div
        className="crm-card fixed z-[90] min-w-[12rem] overflow-hidden py-1 shadow-xl"
        style={{ left: Math.min(target.x, window.innerWidth - 220), top: Math.min(target.y, window.innerHeight - 160) }}
        onClick={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.preventDefault()}
      >
        <button
          type="button"
          className="custom-context-item flex w-full items-center justify-between px-3 py-2 text-left text-xs"
          onClick={() => {
            onOpen(target)
            onClose()
          }}
        >
          <span className="font-medium">Open Inspector</span>
          <span className="badge badge-neutral py-0 text-[10px]">{target.label}</span>
        </button>
        <button
          type="button"
          className="custom-context-item w-full px-3 py-2 text-left text-xs font-medium"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(target.id)
              pushToast(`Copied ${target.id} to clipboard.`, 'success')
            } catch {
              pushToast('Could not copy the record id.', 'warn')
            }
            onClose()
          }}
        >
          Copy Record ID
        </button>
        {canNote ? (
          <button
            type="button"
            className="custom-context-item w-full px-3 py-2 text-left text-xs font-medium"
            onClick={() => setNoteOpen(true)}
          >
            Log Quick Note...
          </button>
        ) : null}
      </div>
      <Modal
        open={noteOpen}
        title="Log Quick Note"
        subtitle={target.label}
        onClose={() => {
          setNoteOpen(false)
          onClose()
        }}
        footer={
          <>
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => {
                setNoteOpen(false)
                onClose()
              }}
            >
              Cancel
            </Button>
            <Button
              className="px-3 py-1.5 text-xs"
              disabled={busy || !note.trim()}
              onClick={async () => {
                if (!onQuickNote) return
                setBusy(true)
                try {
                  await onQuickNote(target, note.trim())
                  pushToast(`Logged note on ${target.id}.`, 'success')
                  setNoteOpen(false)
                  onClose()
                } catch {
                  pushToast('Could not save the note.', 'warn')
                } finally {
                  setBusy(false)
                }
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-body">Note</span>
          <textarea
            className="crm-input min-h-24 w-full px-3 py-2 text-xs"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Spoke with guardian about Period 2 grades..."
          />
        </label>
      </Modal>
    </>,
    document.body,
  )
}
