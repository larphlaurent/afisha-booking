import { Link, NavLink, Outlet } from 'react-router-dom'

const MARQUEE_ITEMS = [
  'Кино',
  'Театр',
  'Концерты',
  'Выбор мест на схеме зала',
  'Бронь без регистрации',
]

export default function Layout() {
  return (
    <div className="app">
      <header className="site-header">
        <div className="container site-header__inner">
          <Link to="/" className="brand" aria-label="Афиша - на главную">
            <span className="brand__mark" aria-hidden="true">
              А
            </span>
            <span className="brand__text">Фиша</span>
          </Link>
          <nav className="site-nav" aria-label="Основная навигация">
            <NavLink to="/" end className="site-nav__link">
              Афиша
            </NavLink>
            <NavLink to="/admin/events" className="site-nav__link site-nav__link--admin">
              Админ
            </NavLink>
          </nav>
        </div>
      </header>

      <div className="marquee" aria-hidden="true">
        <div className="marquee__track">
          {[0, 1].map((copy) => (
            <div className="marquee__group" key={copy}>
              {MARQUEE_ITEMS.map((item) => (
                <span className="marquee__item" key={item}>
                  {item}
                  <span className="marquee__sep">/</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <main className="container main-content">
        <Outlet />
      </main>
    </div>
  )
}