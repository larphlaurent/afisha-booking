import { useEffect, useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, errorMessage } from '../../api'
import { DateTimePicker } from '../../components/DatePicker'
import { Select } from '../../components/Select'
import type { SelectOption } from '../../components/Select'
import { ErrorBlock, LoadingBlock } from '../../components/StateViews'
import {
  formatSessionDateLong,
  formatTime,
  fromDatetimeLocal,
  isPastSession,
  toDatetimeLocal,
} from '../../lib/format'
import type {
  AdminEventDetails,
  AdminSession,
  EventUpsertPayload,
  Filters,
  Venue,
} from '../../types'

const AGE_RATINGS = [0, 6, 12, 16, 18]
const LOCAL_GENRES = ['Фантастика', 'Драма', 'Комедия', 'Триллер', 'Спектакль', 'Концерт', 'Мультфильм', 'Приключения']

interface FormState {
  title: string
  genre: string
  description: string
  durationMinutes: string
  ageRating: string
  venueId: string
}

const EMPTY_FORM: FormState = {
  title: '',
  genre: '',
  description: '',
  durationMinutes: '90',
  ageRating: '12',
  venueId: '',
}

function sortSessions(list: AdminSession[]): AdminSession[] {
  return [...list].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
}

function SessionRow({
  session,
  onUpdated,
  onDeleted,
}: {
  session: AdminSession
  onUpdated: (dto: AdminSession) => void
  onDeleted: (id: number) => void
}) {
  const [value, setValue] = useState(toDatetimeLocal(session.startsAt))
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const past = isPastSession(session.startsAt)
  const dirty = value !== toDatetimeLocal(session.startsAt)

  async function handleSave() {
    if (!value || !dirty) return
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const updated = await api<AdminSession>(`/admin/sessions/${session.id}`, {
        method: 'PUT',
        auth: true,
        body: { startsAt: fromDatetimeLocal(value) },
      })
      onUpdated(updated)
      setValue(toDatetimeLocal(updated.startsAt))
      setSaved(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.errors.startsAt?.[0] ?? errorMessage(err) : 'Не удалось сохранить время сеанса.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    try {
      await api<void>(`/admin/sessions/${session.id}`, { method: 'DELETE', auth: true })
      onDeleted(session.id)
    } catch (err) {
      setError(errorMessage(err))
      setConfirming(false)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <li className={past ? 'session-admin-row session-admin-row--past' : 'session-admin-row'}>
      <div className="session-admin-row__main">
        <div className="session-admin-row__when">
          <span className="session-admin-row__label">
            {formatSessionDateLong(session.startsAt)}, {formatTime(session.startsAt)}
          </span>
          {past && <span className="badge badge--muted">прошёл</span>}
        </div>
        <DateTimePicker
          value={value}
          ariaLabel={`Время сеанса ${formatSessionDateLong(session.startsAt)} ${formatTime(session.startsAt)}`}
          onChange={(next) => {
            setValue(next)
            setSaved(false)
            setError(null)
          }}
        />
        <span className="muted small">
          Занято {session.seatsBooked} из {session.seatsTotal} мест
        </span>
      </div>
      <div className="session-admin-row__actions">
        <button
          type="button"
          className="btn btn--small btn--primary"
          onClick={handleSave}
          disabled={saving || !dirty || !value}
        >
          {saving ? 'Сохраняем...' : 'Сохранить'}
        </button>
        {confirming ? (
          <>
            <button
              type="button"
              className="btn btn--small btn--danger"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? 'Удаляем...' : 'Точно удалить?'}
            </button>
            <button
              type="button"
              className="btn btn--small btn--ghost"
              onClick={() => setConfirming(false)}
            >
              Отмена
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn--small btn--ghost-danger"
            onClick={() => setConfirming(true)}
          >
            Удалить
          </button>
        )}
      </div>
      {error && (
        <p className="form-error session-admin-row__message" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="form-success session-admin-row__message" role="status">
          Время сеанса сохранено.
        </p>
      )}
    </li>
  )
}

export default function AdminEventEditPage() {
  const { id } = useParams<{ id: string }>()
  const isNew = !id
  const navigate = useNavigate()
  const location = useLocation()
  const createdFromList = Boolean((location.state as { created?: boolean } | null)?.created)

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [venues, setVenues] = useState<Venue[]>([])
  const [genres, setGenres] = useState<string[]>(LOCAL_GENRES)
  const [sessions, setSessions] = useState<AdminSession[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (createdFromList) {
      setSavedMessage('Мероприятие создано. Теперь добавьте сеансы.')
    }
  }, [createdFromList, id])

  const [newSessionAt, setNewSessionAt] = useState('')
  const [addingSession, setAddingSession] = useState(false)
  const [sessionsError, setSessionsError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadError(null)

    const venuesPromise = api<Venue[]>('/venues', { signal: controller.signal })
    const filtersPromise = api<Filters>('/events/filters', { signal: controller.signal }).catch(() => null)
    const eventPromise = id
      ? api<AdminEventDetails>(`/admin/events/${id}`, { auth: true, signal: controller.signal })
      : Promise.resolve(null)

    Promise.all([venuesPromise, filtersPromise, eventPromise])
      .then(([venueList, filters, event]) => {
        setVenues(venueList)
        if (filters && filters.genres.length > 0) {
          setGenres([...new Set([...LOCAL_GENRES, ...filters.genres])])
        }
        if (event) {
          setForm({
            title: event.title,
            genre: event.genre,
            description: event.description,
            durationMinutes: String(event.durationMinutes),
            ageRating: String(event.ageRating),
            venueId: String(event.venue.id),
          })
          setSessions(sortSessions(event.sessions))
        } else {
          setForm((prev) => ({
            ...prev,
            venueId: prev.venueId || String(venueList[0]?.id ?? ''),
          }))
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [id])

  function updateField(field: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
    setSavedMessage(null)
    setFieldErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setSaveError(null)
    setSavedMessage(null)
    setFieldErrors({})

    const payload: EventUpsertPayload = {
      title: form.title.trim(),
      genre: form.genre.trim(),
      description: form.description.trim(),
      durationMinutes: Number(form.durationMinutes) || 0,
      ageRating: Number(form.ageRating),
      venueId: Number(form.venueId),
    }

    try {
      if (isNew) {
        const created = await api<AdminEventDetails>('/admin/events', {
          method: 'POST',
          auth: true,
          body: payload,
        })
        navigate(`/admin/events/${created.id}`, { replace: true, state: { created: true } })
        return
      }
      const updated = await api<AdminEventDetails>(`/admin/events/${id}`, {
        method: 'PUT',
        auth: true,
        body: payload,
      })
      setForm({
        title: updated.title,
        genre: updated.genre,
        description: updated.description,
        durationMinutes: String(updated.durationMinutes),
        ageRating: String(updated.ageRating),
        venueId: String(updated.venue.id),
      })
      setSessions(sortSessions(updated.sessions))
      setSavedMessage('Изменения сохранены.')
    } catch (err) {
      if (err instanceof ApiError) {
        const errors: Record<string, string> = {}
        for (const [field, messages] of Object.entries(err.errors)) {
          if (messages.length > 0) errors[field] = messages[0]
        }
        setFieldErrors(errors)
        setSaveError(err.detail ?? err.title)
      } else {
        setSaveError('Не удалось сохранить мероприятие. Попробуйте ещё раз.')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleAddSession(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!id || !newSessionAt) return
    setAddingSession(true)
    setSessionsError(null)
    try {
      const created = await api<AdminSession>(`/admin/events/${id}/sessions`, {
        method: 'POST',
        auth: true,
        body: { startsAt: fromDatetimeLocal(newSessionAt) },
      })
      setSessions((prev) => sortSessions([...prev, created]))
      setNewSessionAt('')
    } catch (err) {
      if (err instanceof ApiError) {
        setSessionsError(err.errors.startsAt?.[0] ?? err.detail ?? err.title)
      } else {
        setSessionsError('Не удалось добавить сеанс.')
      }
    } finally {
      setAddingSession(false)
    }
  }

  if (loading) {
    return <LoadingBlock label={isNew ? 'Подготовка формы...' : 'Загружаем мероприятие...'} />
  }

  if (loadError) {
    return <ErrorBlock message={loadError} onRetry={() => navigate(0)} />
  }

  const errorId = (field: string) => (fieldErrors[field] ? `event-${field}-error` : undefined)

  const ageOptions: SelectOption[] = AGE_RATINGS.map((age) => ({
    value: String(age),
    label: `${age}+`,
  }))
  const venueOptions: SelectOption[] = venues.map((venue) => ({
    value: String(venue.id),
    label: `${venue.name} - ${venue.rows}*${venue.seatsPerRow}`,
  }))

  return (
    <>
      <p className="breadcrumbs">
        <Link to="/admin/events">{'<-'} К списку мероприятий</Link>
      </p>
      <div className="admin-page-head">
        <div>
          <h1 className="display-title display-title--section">
            {isNew ? 'Новое мероприятие' : 'Редактирование мероприятия'}
          </h1>
          {!isNew && <p className="muted">Изменения сразу попадают в публичную афишу.</p>}
        </div>
      </div>

      <form className="form-card" onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <div className="field field--wide">
            <label htmlFor="event-title">Название</label>
            <input
              id="event-title"
              value={form.title}
              maxLength={150}
              onChange={(e) => updateField('title', e.target.value)}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={errorId('title')}
            />
            {fieldErrors.title && (
              <p className="field-error" id="event-title-error">
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="event-genre">Жанр</label>
            <input
              id="event-genre"
              list="event-genre-options"
              value={form.genre}
              maxLength={60}
              onChange={(e) => updateField('genre', e.target.value)}
              aria-invalid={Boolean(fieldErrors.genre)}
              aria-describedby={errorId('genre')}
            />
            <datalist id="event-genre-options">
              {genres.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
            {fieldErrors.genre && (
              <p className="field-error" id="event-genre-error">
                {fieldErrors.genre}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="event-duration">Продолжительность, минут</label>
            <input
              id="event-duration"
              type="number"
              inputMode="numeric"
              min={10}
              max={600}
              value={form.durationMinutes}
              onChange={(e) => updateField('durationMinutes', e.target.value)}
              aria-invalid={Boolean(fieldErrors.durationMinutes)}
              aria-describedby={errorId('durationMinutes')}
            />
            {fieldErrors.durationMinutes && (
              <p className="field-error" id="event-durationMinutes-error">
                {fieldErrors.durationMinutes}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="event-age">Возрастной рейтинг</label>
            <Select
              id="event-age"
              value={form.ageRating}
              options={ageOptions}
              onChange={(value) => updateField('ageRating', value)}
              invalid={Boolean(fieldErrors.ageRating)}
              describedBy={errorId('ageRating')}
            />
            {fieldErrors.ageRating && (
              <p className="field-error" id="event-ageRating-error">
                {fieldErrors.ageRating}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="event-venue">Площадка</label>
            <Select
              id="event-venue"
              value={form.venueId}
              options={venueOptions}
              onChange={(value) => updateField('venueId', value)}
              invalid={Boolean(fieldErrors.venueId)}
              describedBy={errorId('venueId')}
            />
            {fieldErrors.venueId && (
              <p className="field-error" id="event-venueId-error">
                {fieldErrors.venueId}
              </p>
            )}
          </div>

          <div className="field field--wide">
            <label htmlFor="event-description">Описание</label>
            <textarea
              id="event-description"
              rows={5}
              maxLength={2000}
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={errorId('description')}
            />
            {fieldErrors.description && (
              <p className="field-error" id="event-description-error">
                {fieldErrors.description}
              </p>
            )}
          </div>
        </div>

        {saveError && (
          <p className="form-error" role="alert">
            {saveError}
          </p>
        )}
        {savedMessage && (
          <p className="form-success" role="status">
            {savedMessage}
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Сохраняем...' : isNew ? 'Создать мероприятие' : 'Сохранить изменения'}
          </button>
          <Link to="/admin/events" className="btn btn--ghost">
            К списку
          </Link>
        </div>
      </form>

      {!isNew && (
        <section className="admin-section" aria-labelledby="admin-sessions-title">
          <h2 id="admin-sessions-title" className="display-title display-title--section">
            Сеансы
          </h2>
          <p className="muted admin-section__hint">Время указывается по местному времени площадки.</p>

          <form className="session-add" onSubmit={handleAddSession}>
            <div className="field">
              <label htmlFor="new-session-at">Новый сеанс</label>
              <DateTimePicker
                id="new-session-at"
                value={newSessionAt}
                onChange={(next) => {
                  setNewSessionAt(next)
                  setSessionsError(null)
                }}
              />
            </div>
            <button type="submit" className="btn btn--primary" disabled={addingSession || !newSessionAt}>
              {addingSession ? 'Добавляем...' : 'Добавить сеанс'}
            </button>
          </form>

          {sessionsError && (
            <p className="form-error" role="alert">
              {sessionsError}
            </p>
          )}

          {sessions.length === 0 ? (
            <p className="muted">
              Сеансов пока нет - добавьте первый, чтобы мероприятие появилось в афише.
            </p>
          ) : (
            <ul className="session-admin-list" role="list">
              {sessions.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  onUpdated={(dto) =>
                    setSessions((prev) => sortSessions(prev.map((s) => (s.id === dto.id ? dto : s))))
                  }
                  onDeleted={(deletedId) => setSessions((prev) => prev.filter((s) => s.id !== deletedId))}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}