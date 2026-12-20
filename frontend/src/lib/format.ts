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

const WEEKDAYS_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']

/** Разбирает местное время площадки вида "2026-12-21T19:00:00" без сдвига часового пояса. */
export function parseNaiveDateTime(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value)
  if (!match) {
    return new Date(value)
  }
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6] ?? 0),
  )
}

export function formatSessionDate(value: string): string {
  const d = parseNaiveDateTime(value)
  return `${d.getDate()} ${MONTHS_GENITIVE[d.getMonth()]}, ${WEEKDAYS_SHORT[d.getDay()]}`
}

export function formatSessionDateCompact(value: string): string {
  const d = parseNaiveDateTime(value)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}.${mm}, ${WEEKDAYS_SHORT[d.getDay()]}`
}

export function formatSessionDateLong(value: string): string {
  const d = parseNaiveDateTime(value)
  return `${WEEKDAYS_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS_GENITIVE[d.getMonth()]}`
}

export function formatSessionDayNumber(value: string): string {
  return String(parseNaiveDateTime(value).getDate())
}

export function formatSessionMonth(value: string): string {
  const d = parseNaiveDateTime(value)
  return `${WEEKDAYS_SHORT[d.getDay()]}, ${MONTHS_GENITIVE[d.getMonth()]}`
}

export function formatTime(value: string): string {
  const d = parseNaiveDateTime(value)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function formatAge(age: number): string {
  return `${age}+`
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) {
    return `${rest} мин`
  }
  return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`
}

export function pluralize(n: number, forms: [one: string, few: string, many: string]): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) {
    return forms[0]
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return forms[1]
  }
  return forms[2]
}

export function placesLabel(n: number): string {
  return `${n} ${pluralize(n, ['место', 'места', 'мест'])}`
}

export function formatSeats(seats: { row: number; number: number }[]): string {
  const byRow = new Map<number, number[]>()
  for (const seat of seats) {
    const list = byRow.get(seat.row) ?? []
    list.push(seat.number)
    byRow.set(seat.row, list)
  }
  return [...byRow.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([row, numbers]) => {
      const sorted = [...numbers].sort((a, b) => a - b)
      return `ряд ${row}, ${pluralize(sorted.length, ['место', 'места', 'мест'])} ${sorted.join(', ')}`
    })
    .join('; ')
}

/** Форматирует UTC-метку (создание брони) в локальное время пользователя. */
export function formatUtcDateTime(value: string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) {
    return value
  }
  return d.toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Значение вида "2026-12-21T19:00" для DateTimePicker из строки "2026-12-21T19:00:00". */
export function toDatetimeLocal(value: string): string {
  return value.slice(0, 16)
}

/** Значение из DateTimePicker для отправки на сервер (добавляет секунды). */
export function fromDatetimeLocal(value: string): string {
  return value.length === 16 ? `${value}:00` : value
}

/** Локальная дата в формате ГГГГ-ММ-ДД (не через toISOString, чтобы не сдвигать день). */
export function toIsoDate(date: Date): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function isPastSession(startsAt: string): boolean {
  return parseNaiveDateTime(startsAt).getTime() < Date.now()
}