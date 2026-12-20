import type { CSSProperties } from 'react'
import type { Seat } from '../types'

interface SeatMapProps {
  rows: number
  seatsPerRow: number
  seats: Seat[]
  selected: Set<string>
  seatSize: number
  stageLabel: string
  onToggle: (seat: Seat) => void
}

export function seatKey(seat: { row: number; number: number }): string {
  return `${seat.row}-${seat.number}`
}

export function SeatMap({
  rows,
  seatsPerRow,
  seats,
  selected,
  seatSize,
  stageLabel,
  onToggle,
}: SeatMapProps) {
  const byKey = new Map(seats.map((s) => [seatKey(s), s]))
  const aisleEvery = seatsPerRow >= 8 ? Math.ceil(seatsPerRow / 4) : 0
  const rowNumbers = Array.from({ length: rows }, (_, i) => i + 1)
  const style = { '--seat-size': `${seatSize}px` } as CSSProperties

  return (
    <div
      className="hall-scroll"
      role="region"
      aria-label="Схема зала, прокручивается по горизонтали"
      tabIndex={0}
    >
      <div className="hall" style={style}>
        <div className="hall__screen" aria-hidden="true">
          <span>{stageLabel}</span>
        </div>
        {rowNumbers.map((row) => (
          <div className="hall__row" key={row}>
            <span className="hall__row-label" aria-hidden="true">
              {row}
            </span>
            <div className="hall__seats">
              {Array.from({ length: seatsPerRow }, (_, i) => i + 1).map((number) => {
                const seat = byKey.get(`${row}-${number}`)
                const available = seat?.isAvailable ?? false
                const isSelected = selected.has(`${row}-${number}`)
                const isAisle =
                  aisleEvery > 0 && number > 1 && (number - 1) % aisleEvery === 0
                return (
                  <button
                    key={number}
                    type="button"
                    className={[
                      'seat',
                      available ? 'seat--free' : 'seat--taken',
                      isSelected ? 'seat--selected' : '',
                      isAisle ? 'seat--aisle' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    disabled={!available}
                    aria-pressed={available ? isSelected : undefined}
                    aria-label={`Ряд ${row}, место ${number} - ${
                      !available ? 'занято' : isSelected ? 'выбрано' : 'свободно'
                    }`}
                    onClick={() => onToggle({ row, number, isAvailable: available })}
                  >
                    {number}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}