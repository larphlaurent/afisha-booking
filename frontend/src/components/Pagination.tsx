interface PaginationProps {
  page: number
  totalPages: number
  onChange: (page: number) => void
}

export function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) {
    return null
  }
  return (
    <nav className="pagination" aria-label="Страницы">
      <button
        type="button"
        className="btn btn--ghost"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
      >
        {'<-'} Назад
      </button>
      <span className="pagination__info" aria-current="page">
        Страница {page} из {totalPages}
      </span>
      <button
        type="button"
        className="btn btn--ghost"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
      >
        Вперёд {'->'}
      </button>
    </nav>
  )
}