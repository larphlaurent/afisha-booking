import type { ReactNode } from 'react'

export function LoadingBlock({ label = 'Загрузка...' }: { label?: string }) {
  return (
    <div className="state-block" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  )
}

export function ErrorBlock({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="state-block state-block--error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          Попробовать снова
        </button>
      )}
    </div>
  )
}

export function EmptyBlock({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <div className="state-block state-block--empty">
      <p className="state-block__title">{title}</p>
      {children && <p className="muted">{children}</p>}
    </div>
  )
}

export function SkeletonCards({ count = 6 }: { count?: number }) {
  return (
    <div className="event-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="event-card event-card--skeleton">
          <div className="skeleton skeleton--poster" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line skeleton--short" />
          <div className="skeleton skeleton--line skeleton--tiny" />
        </div>
      ))}
    </div>
  )
}