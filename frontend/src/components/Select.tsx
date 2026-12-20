import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { usePopoverPosition } from './usePopoverPosition'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface SelectProps {
  id?: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
  invalid?: boolean
  describedBy?: string
}

/**
 * Собственный выпадающий список в стиле сайта (замена нативного <select>).
 * Поддерживает клавиатуру, прокрутку длинных списков и шторку на мобильных.
 */
export function Select({
  id,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  ariaLabel,
  invalid,
  describedBy,
}: SelectProps) {
  const listId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<number | null>(null)

  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const estimatedHeight = Math.min(options.length * 43 + 14, 330)
  const position = usePopoverPosition(triggerRef, open, {
    width: 'trigger',
    estimatedHeight,
    minWidth: 200,
  })
  const placed = position !== null

  const selectedIndex = options.findIndex((option) => option.value === value)
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined

  const closePanel = useCallback((refocusTrigger: boolean) => {
    setOpen(false)
    if (refocusTrigger) {
      requestAnimationFrame(() => triggerRef.current?.focus())
    }
  }, [])

  function findEnabled(from: number, step: 1 | -1): number {
    if (options.length === 0) return -1
    for (let count = 0; count < options.length; count++) {
      const index = (((from + count * step) % options.length) + options.length) % options.length
      if (!options[index].disabled) return index
    }
    return -1
  }

  function openPanel(initial: 'selected' | 'first' | 'last' = 'selected') {
    if (disabled || options.length === 0) return
    let target = -1
    if (initial === 'selected' && selectedIndex >= 0 && !options[selectedIndex].disabled) {
      target = selectedIndex
    } else if (initial === 'last') {
      target = findEnabled(options.length - 1, -1)
    } else {
      target = findEnabled(0, 1)
    }
    if (target < 0) target = findEnabled(0, 1)
    if (target < 0) return
    setActiveIndex(target)
    pendingFocus.current = target
    setOpen(true)
  }

  useEffect(() => {
    if (disabled && open) {
      setOpen(false)
    }
  }, [disabled, open])

  useEffect(() => {
    if (!open) return
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      closePanel(false)
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closePanel(true)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, closePanel])

  useEffect(() => {
    if (!open || !placed) return
    const target = pendingFocus.current
    if (target === null) return
    pendingFocus.current = null
    const el = panelRef.current?.querySelector<HTMLButtonElement>(`button[data-index="${target}"]`)
    if (el) {
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: 'nearest' })
    }
  }, [open, placed])

  function focusOption(index: number) {
    if (index < 0) return
    setActiveIndex(index)
    const el = panelRef.current?.querySelector<HTMLButtonElement>(`button[data-index="${index}"]`)
    if (el) {
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: 'nearest' })
    }
  }

  function selectOption(option: SelectOption) {
    if (option.disabled) return
    onChange(option.value)
    closePanel(true)
  }

  function closeAndTab(backwards: boolean) {
    const trigger = triggerRef.current
    const panel = panelRef.current
    setOpen(false)
    if (!trigger) return
    const selector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    const items = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => (!panel || !panel.contains(el)) && el.offsetParent !== null,
    )
    const index = items.indexOf(trigger)
    const next = items[index + (backwards ? -1 : 1)]
    if (next) next.focus()
    else trigger.focus()
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (open) {
        focusOption(findEnabled(activeIndex + (event.key === 'ArrowDown' ? 1 : -1), event.key === 'ArrowDown' ? 1 : -1))
      } else {
        openPanel(event.key === 'ArrowDown' ? 'first' : 'last')
      }
    }
  }

  function handlePanelKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        focusOption(findEnabled(activeIndex + 1, 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        focusOption(findEnabled(activeIndex - 1, -1))
        break
      case 'Home':
        event.preventDefault()
        focusOption(findEnabled(0, 1))
        break
      case 'End':
        event.preventDefault()
        focusOption(findEnabled(options.length - 1, -1))
        break
      case 'Enter':
      case ' ': {
        event.preventDefault()
        const option = options[activeIndex]
        if (option && !option.disabled) selectOption(option)
        break
      }
      case 'Escape':
        event.preventDefault()
        closePanel(true)
        break
      case 'Tab':
        event.preventDefault()
        closeAndTab(event.shiftKey)
        break
      default:
        break
    }
  }

  const panel =
    open && position ? (
      <>
        {position.mode === 'sheet' && <div className="picker-backdrop" aria-hidden="true" />}
        <div
          ref={panelRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel ?? placeholder ?? 'Выбор значения'}
          className={`select-panel${position.mode === 'sheet' ? ' select-panel--sheet' : ''}`}
          style={
            position.mode === 'anchored'
              ? { left: position.left, top: position.top, bottom: position.bottom, width: position.width }
              : undefined
          }
          onKeyDown={handlePanelKeyDown}
        >
          {options.map((option, index) => {
            const selected = option.value === value
            return (
              <button
                key={option.value === '' ? '__empty' : option.value}
                type="button"
                role="option"
                data-index={index}
                aria-selected={selected}
                tabIndex={-1}
                disabled={option.disabled}
                className={`select-option${selected ? ' select-option--selected' : ''}${
                  index === activeIndex ? ' select-option--active' : ''
                }`}
                onClick={() => selectOption(option)}
              >
                <span>{option.label}</span>
                {selected && (
                  <svg
                    className="select-option__mark"
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 7.5 5.5 11 12 3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                  </svg>
                )}
              </button>
            )
          })}
        </div>
      </>
    ) : null

  return (
    <>
      <button
        type="button"
        id={id}
        ref={triggerRef}
        disabled={disabled}
        className={`select-trigger${open ? ' select-trigger--open' : ''}${
          selectedOption ? '' : ' select-trigger--placeholder'
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? closePanel(false) : openPanel('selected'))}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="select-trigger__value">{selectedOption?.label ?? placeholder ?? 'Выберите...'}</span>
        <svg
          className="select-trigger__chevron"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          aria-hidden="true"
        >
          <path d="M2 4.5 7 9.5 12 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {panel && createPortal(panel, document.body)}
    </>
  )
}