import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type AsyncSelectOption = {
  value: string
  label: string
  subtitle?: string
  disabled?: boolean
}

export type AsyncSelectResult = {
  options: AsyncSelectOption[]
  totalCount?: number
}

export function AsyncSelect({
  value,
  selectedLabel,
  onChange,
  loadOptions,
  ariaLabel,
  placeholder = 'Select...',
  searchPlaceholder = 'Type name or ID to search...',
  className = '',
  disabled = false,
  debounceMs = 250,
}: {
  value: string
  selectedLabel?: string
  onChange: (value: string, option: AsyncSelectOption | null) => void
  loadOptions: (query: string) => Promise<AsyncSelectResult>
  ariaLabel: string
  placeholder?: string
  searchPlaceholder?: string
  className?: string
  disabled?: boolean
  debounceMs?: number
}) {
  const listId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<AsyncSelectOption[]>([])
  const [totalCount, setTotalCount] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState(0)
  const [cachedLabel, setCachedLabel] = useState('')
  const [box, setBox] = useState({ left: 0, top: 0, width: 0 })
  const requestSeqRef = useRef(0)

  const displayLabel =
    selectedLabel ||
    options.find((opt) => opt.value === value)?.label ||
    (value ? cachedLabel : '') ||
    placeholder

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus()
    }, 20)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    const seq = requestSeqRef.current + 1
    requestSeqRef.current = seq
    let cancelled = false
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      void loadOptions(query.trim())
        .then((res) => {
          if (cancelled || requestSeqRef.current !== seq) return
          setOptions(res.options)
          setTotalCount(res.totalCount)
          setActive(0)
        })
        .catch(() => {
          if (cancelled || requestSeqRef.current !== seq) return
          setOptions([])
          setTotalCount(undefined)
          setError('Could not load options. Try again.')
        })
        .finally(() => {
          if (!cancelled && requestSeqRef.current === seq) {
            setLoading(false)
          }
        })
    }, query ? debounceMs : 0)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, query, debounceMs, loadOptions])

  useEffect(() => {
    if (!open) return
    function onPointer(event: MouseEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (triggerRef.current?.contains(target)) return
      if (target instanceof Element && target.closest('[data-async-select-portal="true"]')) return
      setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActive((index) => Math.min(Math.max(0, options.length - 1), index + 1))
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActive((index) => Math.max(0, index - 1))
      } else if (event.key === 'Enter' && options[active] && !options[active].disabled) {
        event.preventDefault()
        const chosen = options[active]
        setCachedLabel(chosen.label)
        onChange(chosen.value, chosen)
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [active, onChange, open, options])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`custom-select-trigger crm-input w-full px-2.5 py-1.5 ${open ? 'is-open' : ''} ${className}`.trim()}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => {
          const rect = triggerRef.current?.getBoundingClientRect()
          if (!rect) return
          const estimatedWidth = Math.max(rect.width, 240)
          setBox({
            left: Math.max(12, Math.min(rect.left, window.innerWidth - estimatedWidth - 12)),
            top: rect.bottom + 8,
            width: Math.min(estimatedWidth, window.innerWidth - 24),
          })
          setQuery('')
          setOpen((current) => !current)
        }}
      >
        <span className={`truncate ${value ? '' : 'text-sub'}`}>{displayLabel}</span>
        <svg className="custom-select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open
        ? createPortal(
            <div
              id={listId}
              role="listbox"
              data-async-select-portal="true"
              className="custom-select-portal"
              style={{ left: box.left, top: box.top, width: box.width }}
            >
              <div className="custom-select-search-wrap">
                <input
                  ref={searchInputRef}
                  className="crm-input w-full px-2.5 py-1.5 text-xs"
                  value={query}
                  placeholder={searchPlaceholder}
                  aria-label={`${ariaLabel} search`}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setActive(0)
                  }}
                />
              </div>
              {loading ? (
                <div className="custom-select-empty">Searching...</div>
              ) : error ? (
                <div className="custom-select-empty text-rose-600">{error}</div>
              ) : options.length === 0 ? (
                <div className="custom-select-empty">No matching records found</div>
              ) : (
                <>
                  {value ? (
                    <button
                      type="button"
                      className="custom-select-option text-sub"
                      onClick={() => {
                        setCachedLabel('')
                        onChange('', null)
                        setOpen(false)
                      }}
                    >
                      Clear selection
                    </button>
                  ) : null}
                  {options.map((option, index) => (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={option.value === value}
                      disabled={option.disabled}
                      className={`custom-select-option ${option.value === value ? 'is-selected' : ''} ${index === active ? 'is-active' : ''}`}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => {
                        if (option.disabled) return
                        setCachedLabel(option.label)
                        onChange(option.value, option)
                        setOpen(false)
                      }}
                    >
                      <div className="flex flex-col text-left">
                        <span className="truncate">{option.label}</span>
                        {option.subtitle ? (
                          <span className="truncate text-[10px] text-sub">{option.subtitle}</span>
                        ) : null}
                      </div>
                    </button>
                  ))}
                  {totalCount != null && totalCount > options.length ? (
                    <div className="border-t crm-border px-3 py-1.5 text-[10px] text-sub num-tabular">
                      Showing {options.length} of {totalCount} — type to narrow results
                    </div>
                  ) : null}
                </>
              )}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
