import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, api, errorMessage } from '../api'
import { EventPoster } from '../components/EventPoster'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../components/StateViews'
import {
  formatAge,
  formatDuration,
  formatSessionDayNumber,
  formatSessionMonth,
  formatTime,
  placesLabel,
  pluralize,
} from '../lib/format'
import type { EventDetails } from '../types'

export default function EventPage() {
  const { id } = useParams<{ id: string }>()
  const [event, setEvent] = useState<EventDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!id) {
      setNotFound(true)
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setNotFound(false)
    api<EventDetails>(`/events/${id}`, { signal: controller.signal })
      .then(setEvent)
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
  }, [id, reloadKey])

  if (loading) {
    return <LoadingBlock label="Загружаем мероприятие..." />
  }

  if (notFound || (!event && !error)) {
    return (
      <EmptyBlock title="Мероприятие не найдено">
        Возможно, оно удалено из афиши. <Link to="/">Вернуться к афише</Link>
      </EmptyBlock>
    )
  }

  if (error || !event) {
    return (
      <ErrorBlock
        message={error ?? 'Не удалось загрузить мероприятие.'}
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    )
  }

  return (
    <>
      <p className="breadcrumbs">
        <Link to="/">{'<-'} Вся афиша</Link>
      </p>

      <article className="event-detail">
        <div className="event-detail__poster">
          <EventPoster
            eventId={event.id}
            title={event.title}
            genre={event.genre}
            ageRating={event.ageRating}
            durationMinutes={event.durationMinutes}
            size="hero"
          />
        </div>
        <div className="event-detail__info">
          <p className="kicker">{event.genre}</p>
          <h1 className="display-title">{event.title}</h1>
          <ul className="meta-chips" aria-label="Параметры мероприятия">
            <li>{formatAge(event.ageRating)}</li>
            <li>{formatDuration(event.durationMinutes)}</li>
          </ul>
          <p className="event-detail__description">{event.description}</p>

          <section className="venue-block" aria-labelledby="venue-title">
            <h2 id="venue-title" className="venue-block__title">
              Площадка
            </h2>
            <p className="venue-block__name">{event.venue.name}</p>
            <p className="venue-block__address">{event.venue.address}</p>
            <p className="venue-block__hall">
              Зал: {event.venue.rows} {pluralize(event.venue.rows, ['ряд', 'ряда', 'рядов'])} *{' '}
              {event.venue.seatsPerRow} {pluralize(event.venue.seatsPerRow, ['место', 'места', 'мест'])}
            </p>
          </section>
        </div>
      </article>

      <section className="sessions" aria-labelledby="sessions-title">
        <div className="sessions__head">
          <h2 id="sessions-title" className="display-title display-title--section">
            Сеансы
          </h2>
          <span className="count-badge" aria-label={`Всего сеансов: ${event.sessions.length}`}>
            {event.sessions.length}
          </span>
        </div>

        {event.sessions.length === 0 ? (
          <EmptyBlock title="Предстоящих сеансов пока нет">
            Загляните позже - расписание обновляется.
          </EmptyBlock>
        ) : (
          <ul className="session-list" role="list">
            {event.sessions.map((session) => {
              const available = session.seatsAvailable > 0
              const rowContent = (
                <>
                  <div className="session-row__date">
                    <span className="session-row__day">{formatSessionDayNumber(session.startsAt)}</span>
                    <span className="session-row__month">{formatSessionMonth(session.startsAt)}</span>
                  </div>
                  <div className="session-row__when">
                    <span className="session-row__time">{formatTime(session.startsAt)}</span>
                  </div>
                  <div className="session-row__seats">
                    {available ? (
                      <>
                        <span className="session-row__free">
                          Свободно {placesLabel(session.seatsAvailable)}
                        </span>
                        <span className="session-row__total">из {session.seatsTotal}</span>
                      </>
                    ) : (
                      <span className="session-row__full">Все места заняты</span>
                    )}
                  </div>
                  <div className="session-row__action">
                    {available ? (
                      <span className="session-row__cta">
                        Выбрать места <span aria-hidden="true">{'->'}</span>
                      </span>
                    ) : (
                      <span className="session-row__cta session-row__cta--disabled" aria-disabled="true">
                        Мест нет
                      </span>
                    )}
                  </div>
                </>
              )

              return (
                <li key={session.id}>
                  {available ? (
                    <Link to={`/sessions/${session.id}`} className="session-row session-row--link">
                      {rowContent}
                    </Link>
                  ) : (
                    <div className="session-row session-row--full">{rowContent}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}