import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../api'
import { DatePicker } from '../../components/DatePicker'
import { Pagination } from '../../components/Pagination'
import { Select } from '../../components/Select'
import type { SelectOption } from '../../components/Select'
import { ErrorBlock, LoadingBlock } from '../../components/StateViews'
import {
  formatSeats,
  formatSessionDateLong,
  formatTime,
  formatUtcDateTime,
  placesLabel,
  pluralize,
} from '../../lib/format'
import type {
  AdminBooking,
  AdminEventDetails,
  AdminEventSummary,
  PagedResult,
} from '../../types'

const PAGE_SIZE = 20

export default function AdminBookingsPage() {
  const [events, setEvents] = useState<AdminEventSummary[]>([])
  const [sessions, setSessions] = useState<AdminEventDetails['sessions']>([])

  const [eventId, setEventId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [date, setDate] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const [data, setData] = useState<PagedResult<AdminBooking> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [confirmingId, setConfirmingId] = useState<number | null>(null)
  const [cancellingId, setCancellingId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    api<PagedResult<AdminEventSummary>>('/admin/events?pageSize=100', {
      auth: true,
      signal: controller.signal,
    })
      .then((result) => setEvents(result.items))
      .catch(() => {
        // Список событий для фильтра не критичен для таблицы броней.
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    if (!eventId) {
      setSessions([])
      return () => controller.abort()
    }
    api<AdminEventDetails>(`/admin/events/${eventId}`, { auth: true, signal: controller.signal })
      .then((event) => setSessions(event.sessions))
      .catch(() => setSessions([]))
    return () => controller.abort()
  }, [eventId])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    const qs = new URLSearchParams()
    if (eventId) qs.set('eventId', eventId)
    if (sessionId) qs.set('sessionId', sessionId)
    if (date) qs.set('date', date)
    if (status) qs.set('status', status)
    qs.set('page', String(page))
    qs.set('pageSize', String(PAGE_SIZE))

    api<PagedResult<AdminBooking>>(`/admin/bookings?${qs.toString()}`, {
      auth: true,
      signal: controller.signal,
    })
      .then(setData)
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [eventId, sessionId, date, status, page, reloadKey])

  const hasFilters = Boolean(eventId || sessionId || date || status)

  const eventOptions: SelectOption[] = [
    { value: '', label: 'Все мероприятия' },
    ...events.map((ev) => ({ value: String(ev.id), label: ev.title })),
  ]
  const sessionOptions: SelectOption[] = eventId
    ? [
        { value: '', label: 'Все сеансы' },
        ...sessions.map((session) => ({
          value: String(session.id),
          label: `${formatSessionDateLong(session.startsAt)}, ${formatTime(session.startsAt)}`,
        })),
      ]
    : []
  const statusOptions: SelectOption[] = [
    { value: '', label: 'Все статусы' },
    { value: 'active', label: 'Активные' },
    { value: 'cancelled', label: 'Отменённые' },
  ]

  function resetFilters() {
    setEventId('')
    setSessionId('')
    setDate('')
    setStatus('')
    setPage(1)
  }

  async function handleCancel(id: number) {
    setCancellingId(id)
    setActionError(null)
    try {
      await api<AdminBooking>(`/admin/bookings/${id}/cancel`, { method: 'POST', auth: true })
      setConfirmingId(null)
      setReloadKey((k) => k + 1)
    } catch (err) {
      setActionError(errorMessage(err))
      setConfirmingId(null)
      setReloadKey((k) => k + 1)
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1 className="display-title display-title--section">Бронирования</h1>
          {data && (
            <p className="muted">
              Найдено: {data.totalCount}{' '}
              {pluralize(data.totalCount, ['бронирование', 'бронирования', 'бронирований'])}
            </p>
          )}
        </div>
      </div>

      <form className="filters filters--admin" aria-label="Фильтры бронирований" onSubmit={(e) => e.preventDefault()}>
        <div className="field">
          <label htmlFor="bookings-event">Мероприятие</label>
          <Select
            id="bookings-event"
            value={eventId}
            options={eventOptions}
            onChange={(value) => {
              setEventId(value)
              setSessionId('')
              setPage(1)
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="bookings-session">Сеанс</label>
          <Select
            id="bookings-session"
            value={sessionId}
            options={sessionOptions}
            disabled={!eventId}
            placeholder="Выберите мероприятие"
            onChange={(value) => {
              setSessionId(value)
              setPage(1)
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="bookings-date">Дата сеанса</label>
          <DatePicker
            id="bookings-date"
            value={date}
            onChange={(value) => {
              setDate(value)
              setPage(1)
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="bookings-status">Статус</label>
          <Select
            id="bookings-status"
            value={status}
            options={statusOptions}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
        </div>
        <div className="filters__reset-wrap">
          <button
            type="button"
            className="btn btn--ghost filters__reset"
            onClick={resetFilters}
            disabled={!hasFilters}
          >
            Сбросить
          </button>
        </div>
      </form>

      {actionError && (
        <p className="notice notice--error" role="alert">
          {actionError}
        </p>
      )}

      {loading && !data ? (
        <LoadingBlock label="Загружаем бронирования..." />
      ) : error && !data ? (
        <ErrorBlock message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !data || data.items.length === 0 ? (
        <div className="state-block state-block--empty">
          <p className="state-block__title">Бронирований не найдено</p>
          <p className="muted">
            {hasFilters ? 'Попробуйте изменить условия фильтрации.' : 'Как только пользователи забронируют места, они появятся здесь.'}
          </p>
        </div>
      ) : (
        <>
          {error && (
            <p className="notice notice--error" role="alert">
              {error}
            </p>
          )}
          <div className="table-wrap">
            <table className="data-table data-table--bookings">
              <thead>
                <tr>
                  <th scope="col">Код</th>
                  <th scope="col">Мероприятие и сеанс</th>
                  <th scope="col">Места</th>
                  <th scope="col">Покупатель</th>
                  <th scope="col">Создана</th>
                  <th scope="col">Статус</th>
                  <th scope="col">
                    <span className="sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((booking) => {
                  const active = booking.status === 'Active'
                  return (
                    <tr key={booking.id} className={active ? undefined : 'row-cancelled'}>
                      <td>
                        <span className="mono">{booking.code}</span>
                      </td>
                      <td>
                        <span className="data-table__title">{booking.eventTitle}</span>
                        <div className="muted small">
                          {formatSessionDateLong(booking.sessionStartsAt)}, {formatTime(booking.sessionStartsAt)} ·{' '}
                          {booking.venueName}
                        </div>
                      </td>
                      <td>
                        {placesLabel(booking.seatsCount)}
                        <div className="muted small">{formatSeats(booking.seats)}</div>
                      </td>
                      <td>
                        {booking.customerName}
                        <div className="muted small">
                          {booking.phone}
                          <br />
                          {booking.email}
                        </div>
                      </td>
                      <td className="nowrap">
                        {formatUtcDateTime(booking.createdAt)}
                        {booking.cancelledAt && (
                          <div className="muted small">отменена {formatUtcDateTime(booking.cancelledAt)}</div>
                        )}
                      </td>
                      <td>
                        <span className={active ? 'badge badge--ok' : 'badge badge--muted'}>
                          {active ? 'Активна' : 'Отменена'}
                        </span>
                      </td>
                      <td className="data-table__actions">
                        {active ? (
                          confirmingId === booking.id ? (
                            <span className="confirm-inline">
                              <button
                                type="button"
                                className="btn btn--small btn--danger"
                                onClick={() => handleCancel(booking.id)}
                                disabled={cancellingId === booking.id}
                              >
                                {cancellingId === booking.id ? 'Отменяем...' : 'Точно отменить?'}
                              </button>
                              <button
                                type="button"
                                className="btn btn--small btn--ghost"
                                onClick={() => setConfirmingId(null)}
                              >
                                Назад
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn--small btn--ghost-danger"
                              onClick={() => {
                                setConfirmingId(booking.id)
                                setActionError(null)
                              }}
                            >
                              Отменить
                            </button>
                          )
                        ) : (
                          <span className="muted small">-</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            onChange={(next) => {
              setPage(next)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        </>
      )}
    </>
  )
}