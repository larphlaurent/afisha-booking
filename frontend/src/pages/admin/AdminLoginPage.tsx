import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ApiError, api, errorMessage, getToken, setToken } from '../../api'
import type { LoginResponse } from '../../types'

export default function AdminLoginPage() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (getToken()) {
    return <Navigate to="/admin/events" replace />
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('Введите логин и пароль.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const response = await api<LoginResponse>('/admin/login', {
        method: 'POST',
        body: { username: username.trim(), password },
      })
      setToken(response.token)
      navigate('/admin/events', { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? 'Неверный логин или пароль.'
          : errorMessage(err),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-page__header">
        <Link to="/" className="brand" aria-label="Афиша - на главную">
          <span className="brand__mark" aria-hidden="true">
            А
          </span>
          <span className="brand__text">Фиша</span>
        </Link>
      </header>
      <main className="auth-card">
        <p className="kicker">Служебный вход</p>
        <h1 className="display-title display-title--section">Админ-панель</h1>
        <p className="muted auth-card__lede">Управление афишей, сеансами и бронированиями.</p>
        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="admin-username">Логин</label>
            <input
              id="admin-username"
              name="username"
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value)
                setError(null)
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-password">Пароль</label>
            <input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setError(null)
              }}
            />
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Входим...' : 'Войти'}
          </button>
        </form>
        <p className="auth-card__back">
          <Link to="/">{'<-'} Вернуться на сайт</Link>
        </p>
      </main>
    </div>
  )
}