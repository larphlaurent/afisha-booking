import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="state-block state-block--empty">
      <p className="state-block__title">Страница не найдена</p>
      <p className="muted">
        Такой страницы нет в афише. <Link to="/">Перейти к афише</Link>
      </p>
    </div>
  )
}