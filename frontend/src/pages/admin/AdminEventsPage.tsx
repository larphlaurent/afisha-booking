import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../api'
import { ErrorBlock, LoadingBlock } from '../../components/StateViews'
import { formatAge, formatDuration } from '../../lib/format'
import type { AdminEventSummary, PagedResult } from '../../types'

export default function AdminEventsPage() {
  const [data, setData] = useState<PagedResult<AdminEventSummary> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    api<PagedResult<AdminEventSummary>>('/admin/events?pageSize=100', {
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
  }, [reloadKey])

  async function handleDelete(id: number) {
    setDeletingId(id)
    setActionError(null)
    try {
      await api<void>(`/admin/events/${id}`, { method: 'DELETE', auth: true })
      setPendingDeleteId(null)
      setReloadKey((k) => k + 1)
    } catch (err) {
      setActionError(errorMessage(err))
      setPendingDeleteId(null)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1 className="display-title display-title--section">Мероприятия</h1>
          {data && <p className="muted">Всего в афише: {data.totalCount}</p>}
        </div>
        <Link to="/admin/events/new" className="btn btn--primary">
          + Добавить мероприятие
        </Link>
      </div>

      {actionError && (
        <p className="notice notice--error" role="alert">
          {actionError}
        </p>
      )}

      {loading && !data ? (
        <LoadingBlock label="Загружаем мероприятия..." />
      ) : error && !data ? (
        <ErrorBlock message={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !data || data.items.length === 0 ? (
        <div className="state-block state-block--empty">
          <p className="state-block__title">Мероприятий пока нет</p>
          <p className="muted">Добавьте первое мероприятие и его сеансы, чтобы оно появилось в афише.</p>
        </div>
      ) : (
        <>
          {error && (
            <p className="notice notice--error" role="alert">
              {error}
            </p>
          )}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Мероприятие</th>
                  <th scope="col">Жанр</th>
                  <th scope="col">Площадка</th>
                  <th scope="col">Сеансы</th>
                  <th scope="col">Активные места</th>
                  <th scope="col">
                    <span className="sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <Link to={`/admin/events/${ev.id}`} className="data-table__title">
                        {ev.title}
                      </Link>
                      <div className="muted small">
                        {formatAge(ev.ageRating)} · {formatDuration(ev.durationMinutes)}
                      </div>
                    </td>
                    <td>{ev.genre}</td>
                    <td>{ev.venueName}</td>
                    <td>
                      {ev.sessionsCount}
                      <div className="muted small">ближайших: {ev.upcomingSessionsCount}</div>
                    </td>
                    <td>{ev.activeSeatsCount}</td>
                    <td className="data-table__actions">
                      <Link to={`/admin/events/${ev.id}`} className="btn btn--small btn--ghost">
                        Изменить
                      </Link>
                      {pendingDeleteId === ev.id ? (
                        <span className="confirm-inline">
                          <button
                            type="button"
                            className="btn btn--small btn--danger"
                            onClick={() => handleDelete(ev.id)}
                            disabled={deletingId === ev.id}
                          >
                            {deletingId === ev.id ? 'Удаляем...' : 'Точно удалить?'}
                          </button>
                          <button
                            type="button"
                            className="btn btn--small btn--ghost"
                            onClick={() => setPendingDeleteId(null)}
                          >
                            Отмена
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--small btn--ghost-danger"
                          onClick={() => {
                            setPendingDeleteId(ev.id)
                            setActionError(null)
                          }}
                        >
                          Удалить
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}