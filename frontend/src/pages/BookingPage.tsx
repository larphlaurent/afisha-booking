import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { ApiError, api, errorMessage } from '../api'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../components/StateViews'
import {
  formatSeats,
  formatSessionDateLong,
  formatTime,
  formatUtcDateTime,
} from '../lib/format'
import type { Booking } from '../types'

export default function BookingPage() {
  const { code = '' } = useParams<{ code: string }>()
  const [booking, setBooking] = useState<Booking | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setNotFound(false)
    api<Booking>(`/bookings/${encodeURIComponent(code)}`, { signal: controller.signal })
      .then(setBooking)
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true)
        } else {
          setError(errorMessage(err))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [code, reloadKey])

  if (loading) {
    return <LoadingBlock label="Загружаем бронирование..." />
  }

  if (notFound) {
    return (
      <EmptyBlock title="Бронирование не найдено">
        Проверьте код брони или вернитесь <Link to="/">к афише</Link>.
      </EmptyBlock>
    )
  }

  if (error || !booking) {
    return <ErrorBlock message={error ?? 'Не удалось загрузить бронирование.'} onRetry={() => setReloadKey((k) => k + 1)} />
  }

  const active = booking.status === 'Active'

  return (
    <>
      <p className="breadcrumbs">
        <Link to="/">{'<-'} К афише</Link>
      </p>

      <section className="ticket" aria-labelledby="ticket-title">
        <div className="ticket__main">
          <p className={active ? 'kicker' : 'kicker kicker--cancelled'}>
            {active ? 'Бронирование подтверждено' : 'Бронирование отменено'}
          </p>
          <h1 id="ticket-title" className="display-title">
            {booking.session.eventTitle}
          </h1>

          <dl className="ticket__grid">
            <div>
              <dt>Сеанс</dt>
              <dd>
                {formatSessionDateLong(booking.session.startsAt)}, {formatTime(booking.session.startsAt)}
              </dd>
            </div>
            <div>
              <dt>Площадка</dt>
              <dd>
                {booking.session.venueName}
                <br />
                <span className="muted">{booking.session.venueAddress}</span>
              </dd>
            </div>
            <div>
              <dt>Места</dt>
              <dd>{formatSeats(booking.seats)}</dd>
            </div>
            <div>
              <dt>Оформлено на</dt>
              <dd>
                {booking.customerName}
                <br />
                <span className="muted">
                  {booking.phone} · {booking.email}
                </span>
              </dd>
            </div>
            <div>
              <dt>Создано</dt>
              <dd>{formatUtcDateTime(booking.createdAt)}</dd>
            </div>
            {booking.cancelledAt && (
              <div>
                <dt>Отменено</dt>
                <dd>{formatUtcDateTime(booking.cancelledAt)}</dd>
              </div>
            )}
          </dl>

          <p className={active ? 'ticket__note' : 'ticket__note ticket__note--cancelled'}>
            {active
              ? 'Сохраните код брони или сделайте снимок экрана. Назовите код на входе - оплата на месте.'
              : 'Бронирование отменено администратором. Места снова доступны для выбора.'}
          </p>
        </div>

        <div className={active ? 'ticket__stub' : 'ticket__stub ticket__stub--cancelled'}>
          <p className="section-label">Код брони</p>
          <p className="ticket__code">{booking.code}</p>
          <div className="ticket__qr">
            <QRCodeSVG
              value={booking.code}
              size={148}
              bgColor="#ffffff"
              fgColor="#1c1a16"
              level="M"
              title={`QR-код брони ${booking.code}`}
            />
          </div>
          <p className={active ? 'ticket__status' : 'ticket__status ticket__status--cancelled'}>
            {active ? 'Бронь активна' : 'Бронь отменена'}
          </p>
        </div>
      </section>

      <div className="ticket-actions">
        <Link to="/" className="btn btn--primary">
          К афише
        </Link>
      </div>
    </>
  )
}