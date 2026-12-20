import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { toIsoDate } from '../lib/format'
import { usePopoverPosition } from './usePopoverPosition'

const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
]

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const PANEL_WIDTH = 324
const PANEL_HEIGHT = 520

interface DayCell {
  date: Date
  iso: string
  inMonth: boolean
}

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7))
}

function buildGrid(year: number, month: number): DayCell[] {
  const start = startOfWeek(new Date(year, month, 1))
  return Array.from({ length: 42 }, (_, index) => {
    const date = addDays(start, index)
    return { date, iso: toIsoDate(date), inMonth: date.getMonth() === month }
  })
}

function displayDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : ''
}

function displayDateTime(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  return match ? `${match[3]}.${match[2]}.${match[1]}, ${match[4]}:${match[5]}` : ''
}

function normalizeUnit(raw: string, max: number): string {
  const digits = raw.replace(/\D/g, '').slice(0, 2)
  const value = digits === '' ? 0 : Number(digits)
  return String(Math.min(max, Math.max(0, value))).padStart(2, '0')
}

function parseTime(value: string, fallback: string): { hour: string; minute: string } {
  const match = /T(\d{2}):(\d{2})/.exec(value)
  const source = match ? `${match[1]}:${match[2]}` : fallback
  const [hours, minutes] = source.split(':')
  return {
    hour: normalizeUnit(hours ?? '19', 23),
    minute: normalizeUnit(minutes ?? '00', 59),
  }
}

interface PickerBaseProps {
  mode: 'date' | 'datetime'
  id?: string
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  placeholder?: string
  defaultTime?: string
  ariaLabel?: string
}

function PickerBase({
  mode,
  id,
  value,
  onChange,
  min,
  max,
  placeholder,
  defaultTime = '19:00',
  ariaLabel,
}: PickerBaseProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<string | null>(null)

  const [open, setOpen] = useState(false)
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear())
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth())
  const [focusDate, setFocusDate] = useState(() => toIsoDate(new Date()))
  const [draftDate, setDraftDate] = useState<string | null>(null)
  const [hour, setHour] = useState('19')
  const [minute, setMinute] = useState('00')

  const position = usePopoverPosition(triggerRef, open, {
    width: PANEL_WIDTH,
    estimatedHeight: PANEL_HEIGHT,
  })
  const placed = position !== null
  const todayIso = toIsoDate(new Date())

  const closePanel = useCallback((refocusTrigger: boolean) => {
    setOpen(false)
    if (refocusTrigger) {
      requestAnimationFrame(() => triggerRef.current?.focus())
    }
  }, [])

  function openPanel() {
    const parsedValue = parseIsoDate(value)
    const baseDate = parsedValue ?? parseIsoDate(min ?? '') ?? new Date()
    const iso = toIsoDate(baseDate)
    setViewYear(baseDate.getFullYear())
    setViewMonth(baseDate.getMonth())
    setFocusDate(iso)
    if (mode === 'datetime') {
      setDraftDate(parsedValue ? toIsoDate(parsedValue) : null)
      const time = parseTime(value, defaultTime)
      setHour(time.hour)
      setMinute(time.minute)
    }
    pendingFocus.current = iso
    setOpen(true)
  }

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
    if (!target) return
    pendingFocus.current = null
    const el = panelRef.current?.querySelector<HTMLButtonElement>(`button[data-date="${target}"]`)
    el?.focus({ preventScroll: true })
  }, [open, placed, focusDate, viewYear, viewMonth])

  function isRangeDisabled(iso: string): boolean {
    return Boolean((min && iso < min) || (max && iso > max))
  }

  function focusDay(date: Date) {
    const iso = toIsoDate(date)
    pendingFocus.current = iso
    setFocusDate(iso)
    if (date.getMonth() !== viewMonth || date.getFullYear() !== viewYear) {
      setViewMonth(date.getMonth())
      setViewYear(date.getFullYear())
    }
  }

  function changeMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1)
    const currentDay = parseIsoDate(focusDate)?.getDate() ?? 1
    const day = Math.min(currentDay, daysInMonth(next.getFullYear(), next.getMonth()))
    const target = new Date(next.getFullYear(), next.getMonth(), day)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
    setFocusDate(toIsoDate(target))
  }

  function handleDayKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, iso: string) {
    const date = parseIsoDate(iso)
    if (!date) return
    let target: Date
    switch (event.key) {
      case 'ArrowLeft':
        target = addDays(date, -1)
        break
      case 'ArrowRight':
        target = addDays(date, 1)
        break
      case 'ArrowUp':
        target = addDays(date, -7)
        break
      case 'ArrowDown':
        target = addDays(date, 7)
        break
      case 'Home':
        target = startOfWeek(date)
        break
      case 'End':
        target = addDays(startOfWeek(date), 6)
        break
      case 'PageUp': {
        const month = new Date(date.getFullYear(), date.getMonth() - 1, 1)
        target = new Date(
          month.getFullYear(),
          month.getMonth(),
          Math.min(date.getDate(), daysInMonth(month.getFullYear(), month.getMonth())),
        )
        break
      }
      case 'PageDown': {
        const month = new Date(date.getFullYear(), date.getMonth() + 1, 1)
        target = new Date(
          month.getFullYear(),
          month.getMonth(),
          Math.min(date.getDate(), daysInMonth(month.getFullYear(), month.getMonth())),
        )
        break
      }
      default:
        return
    }
    event.preventDefault()
    focusDay(target)
  }

  function handleSelectDay(iso: string) {
    if (mode === 'date') {
      onChange(iso)
      closePanel(true)
      return
    }
    setDraftDate(iso)
    setFocusDate(iso)
  }

  function selectToday() {
    const today = new Date()
    const iso = toIsoDate(today)
    if (isRangeDisabled(iso)) return
    if (mode === 'date') {
      onChange(iso)
      closePanel(true)
      return
    }
    setViewYear(today.getFullYear())
    setViewMonth(today.getMonth())
    setFocusDate(iso)
    setDraftDate(iso)
  }

  function stepHour(delta: number) {
    const current = Number(hour.replace(/\D/g, ''))
    const next = (((Number.isNaN(current) ? 0 : current) + delta) % 24 + 24) % 24
    setHour(String(next).padStart(2, '0'))
  }

  function stepMinute(delta: number) {
    const current = Number(minute.replace(/\D/g, ''))
    const next = (((Number.isNaN(current) ? 0 : current) + delta) % 60 + 60) % 60
    setMinute(String(next).padStart(2, '0'))
  }

  function commitDateTime() {
    if (!draftDate) return
    const h = normalizeUnit(hour, 23)
    const m = normalizeUnit(minute, 59)
    onChange(`${draftDate}T${h}:${m}`)
    closePanel(true)
  }

  function handlePanelKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab') return
    const panel = panelRef.current
    if (!panel) return
    const items = Array.from(
      panel.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'),
    )
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const displayValue = value
    ? mode === 'date'
      ? displayDate(value)
      : displayDateTime(value)
    : ''
  const resolvedPlaceholder =
    placeholder ?? (mode === 'date' ? 'дд.мм.гггг' : 'дд.мм.гггг, чч:мм')
  const selectedDate = mode === 'date' ? (value ? value.slice(0, 10) : null) : draftDate
  const gridDays = buildGrid(viewYear, viewMonth)
  const todayDisabled = isRangeDisabled(todayIso)

  const panel =
    open && position ? (
      <>
        {position.mode === 'sheet' && <div className="picker-backdrop" aria-hidden="true" />}
        <div
          ref={panelRef}
          role="dialog"
          aria-modal={position.mode === 'sheet' ? true : undefined}
          aria-label={mode === 'date' ? 'Выбор даты' : 'Выбор даты и времени'}
          className={`picker${position.mode === 'sheet' ? ' picker--sheet' : ''}`}
          onKeyDown={handlePanelKeyDown}
          style={
            position.mode === 'anchored'
              ? { left: position.left, top: position.top, bottom: position.bottom, width: position.width }
              : undefined
          }
        >
          <div className="picker__head">
            <strong className="picker__title">
              {MONTHS[viewMonth]} {viewYear}
            </strong>
            <div className="picker__nav">
              <button
                type="button"
                className="picker__nav-btn"
                aria-label="Предыдущий месяц"
                onClick={() => changeMonth(-1)}
              >
                {'<-'}
              </button>
              <button
                type="button"
                className="picker__nav-btn"
                aria-label="Следующий месяц"
                onClick={() => changeMonth(1)}
              >
                {'->'}
              </button>
            </div>
          </div>

          <div className="picker__weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="picker__days">
            {gridDays.map((cell) => {
              const disabled = isRangeDisabled(cell.iso)
              const isSelected = cell.iso === selectedDate
              const isToday = cell.iso === todayIso
              const classes = [
                'picker-day',
                cell.inMonth ? '' : 'picker-day--outside',
                isToday ? 'picker-day--today' : '',
                isSelected ? 'picker-day--selected' : '',
              ]
                .filter(Boolean)
                .join(' ')
              return (
                <button
                  key={cell.iso}
                  type="button"
                  data-date={cell.iso}
                  className={classes}
                  tabIndex={cell.iso === focusDate ? 0 : -1}
                  disabled={disabled}
                  aria-pressed={isSelected ? true : undefined}
                  aria-current={isToday ? 'date' : undefined}
                  aria-label={`${cell.date.getDate()} ${MONTHS_GENITIVE[cell.date.getMonth()]} ${cell.date.getFullYear()}`}
                  onClick={() => handleSelectDay(cell.iso)}
                  onKeyDown={(event) => handleDayKeyDown(event, cell.iso)}
                >
                  {cell.date.getDate()}
                </button>
              )
            })}
          </div>

          {mode === 'datetime' && (
            <div className="picker__time">
              <span className="picker__time-label">Время сеанса</span>
              <div className="time-picker" role="group" aria-label="Время сеанса">
                <div className="time-unit">
                  <button
                    type="button"
                    className="time-step"
                    aria-label="Уменьшить часы"
                    onClick={() => stepHour(-1)}
                  >
                    -
                  </button>
                  <input
                    className="time-input"
                    aria-label="Часы"
                    inputMode="numeric"
                    autoComplete="off"
                    value={hour}
                    onChange={(e) => setHour(e.target.value.replace(/\D/g, '').slice(0, 2))}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => setHour((current) => normalizeUnit(current, 23))}
                  />
                  <button
                    type="button"
                    className="time-step"
                    aria-label="Увеличить часы"
                    onClick={() => stepHour(1)}
                  >
                    +
                  </button>
                </div>
                <span className="time-sep" aria-hidden="true">
                  :
                </span>
                <div className="time-unit">
                  <button
                    type="button"
                    className="time-step"
                    aria-label="Уменьшить минуты"
                    onClick={() => stepMinute(-5)}
                  >
                    -
                  </button>
                  <input
                    className="time-input"
                    aria-label="Минуты"
                    inputMode="numeric"
                    autoComplete="off"
                    value={minute}
                    onChange={(e) => setMinute(e.target.value.replace(/\D/g, '').slice(0, 2))}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => setMinute((current) => normalizeUnit(current, 59))}
                  />
                  <button
                    type="button"
                    className="time-step"
                    aria-label="Увеличить минуты"
                    onClick={() => stepMinute(5)}
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="picker__foot">
            <button
              type="button"
              className="btn btn--small btn--ghost"
              onClick={selectToday}
              disabled={todayDisabled}
            >
              Сегодня
            </button>
            {mode === 'date' ? (
              <button
                type="button"
                className="btn btn--small btn--ghost"
                onClick={() => {
                  onChange('')
                  closePanel(true)
                }}
                disabled={!value}
              >
                Очистить
              </button>
            ) : (
              <div className="picker__foot-actions">
                <button
                  type="button"
                  className="btn btn--small btn--ghost"
                  onClick={() => closePanel(true)}
                >
                  Отмена
                </button>
                <button
                  type="button"
                  className="btn btn--small btn--primary"
                  onClick={commitDateTime}
                  disabled={!draftDate}
                >
                  Готово
                </button>
              </div>
            )}
          </div>
        </div>
      </>
    ) : null

  return (
    <>
      <button
        type="button"
        id={id}
        ref={triggerRef}
        className={`picker-trigger${open ? ' picker-trigger--open' : ''}${
          displayValue ? '' : ' picker-trigger--empty'
        }`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : openPanel())}
      >
        <span className="picker-trigger__value">{displayValue || resolvedPlaceholder}</span>
        <svg
          className="picker-trigger__icon"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <rect x="1.5" y="3" width="13" height="11.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M1.5 6.5h13M5 1.5v3M11 1.5v3" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
      {panel && createPortal(panel, document.body)}
    </>
  )
}

interface DatePickerProps {
  id?: string
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  placeholder?: string
  ariaLabel?: string
}

export function DatePicker(props: DatePickerProps) {
  return <PickerBase mode="date" {...props} />
}

interface DateTimePickerProps {
  id?: string
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  placeholder?: string
  defaultTime?: string
  ariaLabel?: string
}

export function DateTimePicker(props: DateTimePickerProps) {
  return <PickerBase mode="datetime" {...props} />
}