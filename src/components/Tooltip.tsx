import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function Tooltip({ text, children }: { text: string; children: ReactNode }) {
  return <span data-tooltip={text}>{children}</span>
}

export function TooltipLayer() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null)

  useEffect(() => {
    function show(event: Event) {
      const target = event.target instanceof Element ? event.target.closest('[data-tooltip]') : null
      if (!(target instanceof HTMLElement)) {
        setTip(null)
        return
      }
      const text = target.getAttribute('data-tooltip') ?? ''
      if (!text) {
        setTip(null)
        return
      }
      const rect = target.getBoundingClientRect()
      const below = rect.top < 44
      setTip({
        text,
        x: Math.min(window.innerWidth - 16, Math.max(16, rect.left + rect.width / 2)),
        y: below ? rect.bottom + 8 : rect.top - 8,
        below,
      })
    }

    function hide(event: Event) {
      const target = event.target instanceof Element ? event.target.closest('[data-tooltip]') : null
      if (target) setTip(null)
    }

    document.addEventListener('mouseover', show)
    document.addEventListener('focusin', show)
    document.addEventListener('mouseout', hide)
    document.addEventListener('focusout', hide)
    return () => {
      document.removeEventListener('mouseover', show)
      document.removeEventListener('focusin', show)
      document.removeEventListener('mouseout', hide)
      document.removeEventListener('focusout', hide)
    }
  }, [])

  if (!tip) return null
  return createPortal(
    <div
      className="crm-tooltip is-on"
      style={{
        left: tip.x,
        top: tip.y,
        transform: tip.below ? 'translate(-50%, 0%)' : 'translate(-50%, -100%)',
      }}
    >
      {tip.text}
    </div>,
    document.body,
  )
}
