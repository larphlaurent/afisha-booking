import type { CSSProperties } from 'react'
import { formatAge, formatDuration } from '../lib/format'

interface EventPosterProps {
  eventId: number
  title: string
  genre: string
  ageRating: number
  durationMinutes: number
  size?: 'card' | 'hero'
}

interface Palette {
  bg: string
  fg: string
  accent: string
  border: string
}

const PALETTES: Palette[] = [
  { bg: '#d7ff3c', fg: '#101010', accent: '#ff5a36', border: 'transparent' },
  { bg: '#ff5a36', fg: '#101010', accent: '#f3f0e6', border: 'transparent' },
  { bg: '#f3f0e6', fg: '#101010', accent: '#d7ff3c', border: 'transparent' },
  { bg: '#2743ff', fg: '#f3f0e6', accent: '#d7ff3c', border: 'transparent' },
  { bg: '#101010', fg: '#f3f0e6', accent: '#d7ff3c', border: '#4a4a42' },
  { bg: '#ff8fd8', fg: '#101010', accent: '#2743ff', border: 'transparent' },
]

/**
 * Плакатная "обложка" мероприятия: крупный наборный заголовок, индекс,
 * возрастная марка и геометрический акцент. Цвет и форма зависят от id,
 * поэтому афиша выглядит как набор разных печатных плакатов.
 */
export function EventPoster({
  eventId,
  title,
  genre,
  ageRating,
  durationMinutes,
  size = 'card',
}: EventPosterProps) {
  const palette = PALETTES[(eventId - 1 + PALETTES.length) % PALETTES.length]
  const shape = (eventId - 1) % 3
  const style = {
    '--p-bg': palette.bg,
    '--p-fg': palette.fg,
    '--p-accent': palette.accent,
    '--p-border': palette.border,
  } as CSSProperties

  return (
    <div className={`poster poster--${size} poster--shape-${shape}`} style={style}>
      <span className="poster__shape" aria-hidden="true" />
      <div className="poster__top">
        <span className="poster__index" aria-hidden="true">
          {String(eventId).padStart(2, '0')}
        </span>
        <span className="poster__genre">{genre}</span>
      </div>
      <div className="poster__title">{title}</div>
      <div className="poster__bottom">
        <span className="poster__age">{formatAge(ageRating)}</span>
        <span className="poster__duration">{formatDuration(durationMinutes)}</span>
      </div>
    </div>
  )
}