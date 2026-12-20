import { useEffect, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, errorMessage } from '../api'
import { SeatMap, seatKey } from '../components/SeatMap'
import { ErrorBlock, LoadingBlock } from '../components/StateViews'
import {
  formatAge,
  formatSessionDateLong,
  formatTime,
  placesLabel,
} from '../lib/format'
import type { Booking, Seat, SeatRef, SessionSeats } from '../types'

const MAX_SEATS = 5
const MIN_SEAT_SIZE = 22
const MAX_SEAT_SIZE = 42
const SEAT_SIZE_STEP = 4

export default function SeatsPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [data, setData] = useState<SessionSeats | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [seatSize, setSeatSize] = useState(32)

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [limitNotice, setLimitNotice] = useState<string | null>(null)

  const [customerName, setCustomerName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!id) {
      setLoadError('Сеанс не найден.')
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setLoadError(null)
    api<SessionSeats>(`/sessions/${id}/seats`, { signal: controller.signal })
      .then((fresh) => {
        setData(fresh)
        setSelected((prev) => {
          if (prev.size === 0) return prev
          const available = new Set(fresh.seats.filter((s) => s.isAvailable).map(seatKey))
          const next = new Set([...prev].filter((key) => available.has(key)))
          return next.size === prev.size ? prev : next
        })
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [id, reloadKey])

  if (loading && !data) {
    return <LoadingBlock label="Загружаем схему зала..." />
  }

  if (loadError && !data) {
    return <ErrorBlock message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />
  }

  if (!data) {
    return null
  }

  const selectedSeats: SeatRef[] = [...selected]
    .map((key) => {
      const [row, number] = key.split('-').map(Number)
      return { row, number }
    })
    .sort((a, b) => a.row - b.row || a.number - b.number)

  const stageLabel = data.genre === 'Спектакль' || data.genre === 'Концерт' ? 'СЦЕНА' : 'ЭКРАН'

  function toggleSeat(seat: Seat) {
    if (!seat.isAvailable) return
    const key = seatKey(seat)
    setLimitNotice(null)
    if (selected.has(key)) {
      const next = new Set(selected)
      next.delete(key)
      setSelected(next)
      return
    }
    if (selected.size >= MAX_SEATS) {
      setLimitNotice(`За одно бронирование можно выбрать не более ${MAX_SEATS} мест.`)
      return
    }
    const next = new Set(selected)
    next.add(key)
    setSelected(next)
  }

  function clearFieldError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {}
    if (customerName.trim().length < 2) {
      errs.customerName = 'Укажите имя (минимум 2 символа).'
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      errs.email = 'Укажите корректный email, например name@example.com.'
    }
    const phoneValue = phone.trim()
    const digits = phoneValue.replace(/\D/g, '').length
    if (!/^[+\d\s()-]+$/.test(phoneValue) || digits < 10 || digits > 15) {
      errs.phone = 'Укажите телефон: от 10 до 15 цифр, можно с +7, пробелами и дефисами.'
    }
    if (selectedSeats.length === 0) {
      errs.seats = 'Выберите хотя бы одно место на схеме зала.'
    }
    return errs
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const errs = validate()
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) {
      setSubmitError(null)
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const booking = await api<Booking>('/bookings', {
        method: 'POST',
        body: {
          sessionId: data!.sessionId,
          seats: selectedSeats,
          customerName: customerName.trim(),
          email: email.trim(),
          phone: phone.trim(),
        },
      })
      navigate(`/booking/${booking.code}`)
    } catch (err) {
      if (err instanceof ApiError) {
        const apiErrors: Record<string, string> = {}
        for (const [field, messages] of Object.entries(err.errors)) {
          if (messages.length > 0) apiErrors[field] = messages[0]
        }
        setFieldErrors(apiErrors)
        if (err.status === 409) {
          setSubmitError(err.detail ?? err.title)
          setReloadKey((k) => k + 1)
        } else if (err.status === 404) {
          setSubmitError('Сеанс не найден. Возможно, он был удалён.')
        } else {
          setSubmitError(err.detail ?? err.title)
        }
      } else {
        setSubmitError('Не удалось оформить бронирование. Попробуйте ещё раз.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <p className="breadcrumbs">
        <Link to={`/events/${data.eventId}`}>{'<-'} {data.eventTitle}</Link>
      </p>

      <header className="seats-head">
        <p className="kicker">
          {formatSessionDateLong(data.startsAt)} · {formatTime(data.startsAt)}
        </p>
        <h1 className="display-title">{data.eventTitle}</h1>
        <p className="seats-head__venue">
          {data.venue.name} · {data.venue.address} · {formatAge(data.ageRating)} ·{' '}
          {data.venue.rows}*{data.venue.seatsPerRow}
        </p>
      </header>

      <div className="seat-layout">
        <section className="hall-panel" aria-labelledby="hall-title" aria-busy={loading}>
          <div className="hall-panel__top">
            <h2 id="hall-title" className="panel-title">
              Схема зала
            </h2>
            <div className="hall-zoom" role="group" aria-label="Масштаб схемы">
              <button
                type="button"
                className="btn btn--small btn--ghost"
                aria-label="Уменьшить масштаб схемы"
                onClick={() => setSeatSize((s) => Math.max(MIN_SEAT_SIZE, s - SEAT_SIZE_STEP))}
                disabled={seatSize <= MIN_SEAT_SIZE}
              >
                -
              </button>
              <button
                type="button"
                className="btn btn--small btn--ghost"
                aria-label="Увеличить масштаб схемы"
                onClick={() => setSeatSize((s) => Math.min(MAX_SEAT_SIZE, s + SEAT_SIZE_STEP))}
                disabled={seatSize >= MAX_SEAT_SIZE}
              >
                +
              </button>
            </div>
          </div>

          <SeatMap
            rows={data.venue.rows}
            seatsPerRow={data.venue.seatsPerRow}
            seats={data.seats}
            selected={selected}
            seatSize={seatSize}
            stageLabel={stageLabel}
            onToggle={toggleSeat}
          />

          <ul className="seat-legend" aria-label="Обозначения на схеме">
            <li>
              <span className="seat-legend__swatch seat-legend__swatch--free" aria-hidden="true" />
              свободно
            </li>
            <li>
              <span className="seat-legend__swatch seat-legend__swatch--selected" aria-hidden="true" />
              выбрано
            </li>
            <li>
              <span className="seat-legend__swatch seat-legend__swatch--taken" aria-hidden="true" />
              занято
            </li>
          </ul>

          {limitNotice && (
            <p className="form-error" role="alert">
              {limitNotice}
            </p>
          )}
        </section>

        <aside className="booking-panel" id="booking-form" aria-labelledby="booking-title">
          <h2 id="booking-title" className="panel-title">
            Бронирование
          </h2>

          <div className="booking-panel__selected">
            {selectedSeats.length === 0 ? (
              <p className="muted">Места не выбраны - отметьте их на схеме зала.</p>
            ) : (
              <>
                <p className="selected-count">{placesLabel(selectedSeats.length)}</p>
                <ul className="selected-chips" aria-label="Выбранные места">
                  {selectedSeats.map((seat) => (
                    <li key={`${seat.row}-${seat.number}`} className="selected-chip">
                      Ряд {seat.row}, место {seat.number}
                      <button
                        type="button"
                        className="selected-chip__remove"
                        aria-label={`Убрать место: ряд ${seat.row}, место ${seat.number}`}
                        onClick={() => toggleSeat({ ...seat, isAvailable: true })}
                      >
                        *
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {fieldErrors.seats && (
            <p className="field-error" role="alert">
              {fieldErrors.seats}
            </p>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="booking-name">Имя и фамилия</label>
              <input
                id="booking-name"
                name="name"
                autoComplete="name"
                placeholder="Например, Анна Смирнова"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value)
                  clearFieldError('customerName')
                }}
                aria-invalid={Boolean(fieldErrors.customerName)}
                aria-describedby={fieldErrors.customerName ? 'booking-name-error' : undefined}
              />
              {fieldErrors.customerName && (
                <p className="field-error" id="booking-name-error">
                  {fieldErrors.customerName}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="booking-email">Email</label>
              <input
                id="booking-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  clearFieldError('email')
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'booking-email-error' : undefined}
              />
              {fieldErrors.email && (
                <p className="field-error" id="booking-email-error">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="booking-phone">Телефон</label>
              <input
                id="booking-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+7 900 000-00-00"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value)
                  clearFieldError('phone')
                }}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? 'booking-phone-error' : undefined}
              />
              {fieldErrors.phone && (
                <p className="field-error" id="booking-phone-error">
                  {fieldErrors.phone}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--block"
              disabled={submitting || selectedSeats.length === 0}
            >
              {submitting
                ? 'Бронируем...'
                : selectedSeats.length === 0
                  ? 'Выберите места на схеме'
                  : `Забронировать ${placesLabel(selectedSeats.length)}`}
            </button>

            {submitError && (
              <p className="form-error" role="alert">
                {submitError}
              </p>
            )}

            <p className="form-hint">
              Не более {MAX_SEATS} мест за одну бронь. Регистрация и оплата на сайте не нужны.
            </p>
          </form>
        </aside>
      </div>

      {selectedSeats.length > 0 && (
        <div className="mobile-bar">
          <span>
            {placesLabel(selectedSeats.length)} · {formatTime(data.startsAt)}
          </span>
          <a href="#booking-form" className="btn btn--primary">
            Оформить
          </a>
        </div>
      )}
    </>
  )
}