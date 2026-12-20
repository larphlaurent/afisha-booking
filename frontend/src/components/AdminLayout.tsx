import { useEffect } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { clearToken, getToken } from '../api'

export default function AdminLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const token = getToken()

  useEffect(() => {
    const handler = () => navigate('/admin/login', { replace: true })
    window.addEventListener('afisha-unauthorized', handler)
    return () => window.removeEventListener('afisha-unauthorized', handler)
  }, [navigate])

  if (!token) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  }

  function handleLogout() {
    clearToken()
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="app">
      <header className="site-header site-header--admin">
        <div className="container site-header__inner">
          <Link to="/admin/events" className="brand" aria-label="Админ-панель афиши">
            <span className="brand__mark" aria-hidden="true">
              А
            </span>
            <span className="brand__text">Фиша</span>
            <span className="brand__tag">админ</span>
          </Link>
          <nav className="site-nav" aria-label="Навигация администратора">
            <NavLink to="/admin/events" className="site-nav__link">
              Мероприятия
            </NavLink>
            <NavLink to="/admin/bookings" className="site-nav__link">
              Бронирования
            </NavLink>
            <Link to="/" className="site-nav__link site-nav__link--muted">
              На сайт
            </Link>
            <button type="button" className="btn btn--small btn--ghost" onClick={handleLogout}>
              Выйти
            </button>
          </nav>
        </div>
      </header>

      <main className="container main-content main-content--admin">
        <Outlet />
      </main>
    </div>
  )
}