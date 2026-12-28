import { useLayoutEffect, useRef, useState } from 'react'

export function Subtabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string; badgeCount?: number }[]
  value: string
  onChange: (id: string) => void
}) {
  const barRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 0, height: 0, x: 0, y: 0 })

  const badgeSignature = tabs.map((tab) => `${tab.id}:${tab.badgeCount ?? 0}`).join('|')

  useLayoutEffect(() => {
    const bar = barRef.current
    const active = bar?.querySelector<HTMLElement>('[data-active="true"]')
    if (!bar || !active) return
    setBox({
      width: active.offsetWidth,
      height: active.offsetHeight,
      x: active.offsetLeft,
      y: active.offsetTop,
    })
  }, [value, tabs, badgeSignature])

  return (
    <div ref={barRef} className="subtab-bar" role="tablist">
      <span
        className="tab-glide"
        style={{ width: box.width, height: box.height, transform: `translate(${box.x}px, ${box.y}px)` }}
      />
      {tabs.map((tab) => {
        const selected = tab.id === value
        const badgeCount = tab.badgeCount ?? 0
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            data-active={selected ? 'true' : 'false'}
            className={`subtab ${selected ? 'is-active' : ''}`}
            onClick={() => onChange(tab.id)}
          >
            <span className="inline-flex items-center gap-1.5">
              <span>{tab.label}</span>
              {badgeCount > 0 ? (
                <span className="badge-info num-tabular inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none">
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              ) : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}
