import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../api'
import { DatePicker } from '../components/DatePicker'
import { EventPoster } from '../components/EventPoster'
import { Pagination } from '../components/Pagination'
import { Select } from '../components/Select'
import type { SelectOption } from '../components/Select'
import { EmptyBlock, ErrorBlock, SkeletonCards } from '../components/StateViews'
import {
  formatSessionDateCompact,
  formatTime,
  pluralize,
} from '../lib/format'
import type { EventListItem, Filters, PagedResult } from '../types'

const PAGE_SIZE = 12

export default function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [filters, setFilters] = useState<Filters | null>(null)
  const [data, setData] = useState<PagedResult<EventListItem> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const dateFrom = searchParams.get('dateFrom') ?? ''
  const dateTo = searchParams.get('dateTo') ?? ''
  const genre = searchParams.get('genre') ?? ''
  const ageRating = searchParams.get('ageRating') ?? ''
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1)

  useEffect(() => {
    let cancelled = false
    api<Filters>('/events/filters')
      .then((result) => {
        if (!cancelled) setFilters(result)
      })
      .catch(() => {
        // Справочник фильтров не критичен: список всё равно загрузится.
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    const qs = new URLSearchParams()
    if (dateFrom) qs.set('dateFrom', dateFrom)
    if (dateTo) qs.set('dateTo', dateTo)
    if (genre) qs.set('genre', genre)
    if (ageRating) qs.set('ageRating', ageRating)
    qs.set('page', String(page))
    qs.set('pageSize', String(PAGE_SIZE))

    api<PagedResult<EventListItem>>(`/events?${qs.toString()}`, { signal: controller.signal })
      .then(setData)
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [dateFrom, dateTo, genre, ageRating, page, reloadKey])

  const hasFilters = Boolean(dateFrom || dateTo || genre || ageRating)

  const genreOptions: SelectOption[] = [
    { value: '', label: 'Все жанры' },
    ...(filters?.genres ?? []).map((item) => ({ value: item, label: item })),
  ]
  const ageOptions: SelectOption[] = [
    { value: '', label: 'Любой' },
    ...(filters?.ageRatings ?? [0, 6, 12, 16, 18]).map((age) => ({
      value: String(age),
      label: `${age}+`,
    })),
  ]

  function updateFilter(name: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) {
      next.set(name, value)
    } else {
      next.delete(name)
    }
    const nextFrom = next.get('dateFrom') ?? ''
    const nextTo = next.get('dateTo') ?? ''
    if (nextFrom && nextTo && nextFrom > nextTo) {
      if (name === 'dateFrom') next.delete('dateTo')
      else next.delete('dateFrom')
    }
    next.delete('page')
    setSearchParams(next)
  }

  function resetFilters() {
    setSearchParams(new URLSearchParams())
  }

  function changePage(nextPage: number) {
    const next = new URLSearchParams(searchParams)
    if (nextPage <= 1) {
      next.delete('page')
    } else {
      next.set('page', String(nextPage))
    }
    setSearchParams(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <section className="page-head">
        <div className="page-head__main">
          <h1 className="display-title">
            Афиша<span className="display-title__mark" aria-hidden="true">*</span>
          </h1>
          <p className="lede">
            Кино, театр и концерты. Выбирайте сеанс, отмечайте места на схеме зала и бронируйте их
            без регистрации.
          </p>
        </div>
        <div className="page-head__meta" aria-live="polite">
          {data && !loading && !error ? (
            <>
              <span className="page-head__num">{data.totalCount}</span>
              <span className="page-head__label">
                {pluralize(data.totalCount, ['мероприятие', 'мероприятия', 'мероприятий'])}
                <br />
                {hasFilters ? 'по выбранным фильтрам' : 'в афише'}
              </span>
            </>
          ) : null}
        </div>
      </section>

      <form className="filters" aria-label="Фильтры афиши" onSubmit={(e) => e.preventDefault()}>
        <div className="field">
          <label htmlFor="filter-date-from">Дата с</label>
          <DatePicker
            id="filter-date-from"
            value={dateFrom}
            onChange={(value) => updateFilter('dateFrom', value)}
          />
        </div>
        <div className="field">
          <label htmlFor="filter-date-to">Дата по</label>
          <DatePicker
            id="filter-date-to"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(value) => updateFilter('dateTo', value)}
          />
        </div>
        <div className="field">
          <label htmlFor="filter-genre">Жанр</label>
          <Select
            id="filter-genre"
            value={genre}
            options={genreOptions}
            placeholder="Все жанры"
            onChange={(value) => updateFilter('genre', value)}
          />
        </div>
        <div className="field">
          <label htmlFor="filter-age">Возраст</label>
          <Select
            id="filter-age"
            value={ageRating}
            options={ageOptions}
            placeholder="Любой"
            onChange={(value) => updateFilter('ageRating', value)}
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

      {loading ? (
        <SkeletonCards count={6} />
      ) : error ? (
        <ErrorBlock message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !data || data.items.length === 0 ? (
        <EmptyBlock title="По этим условиям ничего не найдено">
          {hasFilters
            ? 'Попробуйте изменить даты или снять фильтры.'
            : 'В афише пока нет предстоящих мероприятий.'}
          {hasFilters && (
            <span className="empty-action">
              <button type="button" className="btn btn--primary" onClick={resetFilters}>
                Сбросить фильтры
              </button>
            </span>
          )}
        </EmptyBlock>
      ) : (
        <>
          <ul className="event-grid" role="list">
            {data.items.map((ev) => (
              <li key={ev.id}>
                <Link to={`/events/${ev.id}`} className="event-card">
                  <EventPoster
                    eventId={ev.id}
                    title={ev.title}
                    genre={ev.genre}
                    ageRating={ev.ageRating}
                    durationMinutes={ev.durationMinutes}
                  />
                  <div className="event-card__body">
                    {ev.nextSessionAt ? (
                      <div className="event-card__when">
                        <span className="event-card__time">{formatTime(ev.nextSessionAt)}</span>
                        <span className="event-card__date">
                          {formatSessionDateCompact(ev.nextSessionAt)}
                        </span>
                      </div>
                    ) : (
                      <div className="event-card__when">
                        <span className="event-card__date">Сеансы скоро</span>
                      </div>
                    )}
                    <p className="event-card__venue">
                      {ev.venueName} · {ev.venueAddress}
                    </p>
                    <div className="event-card__bottom">
                      <span>
                        {ev.upcomingSessionsCount}{' '}
                        {pluralize(ev.upcomingSessionsCount, ['сеанс', 'сеанса', 'сеансов'])}
                      </span>
                      <span className="event-card__arrow" aria-hidden="true">
                        {'->'}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={changePage} />
        </>
      )}
    </>
  )
}