import { useEffect, useId, useRef } from 'react'

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" aria-hidden="true" />
      <span className="muted">{label}</span>
    </div>
  )
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden="true">◎</div>
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="alert alert-error" role="alert">
      <span>{error?.message || 'Something went wrong.'}</span>
      {onRetry && <button type="button" className="btn btn-sm" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export function Alert({ type = 'info', children }) {
  if (!children) return null
  return <div className={`alert alert-${type}`} role={type === 'error' ? 'alert' : 'status'}>{children}</div>
}

/** Labelled form control with inline error message (NFR-01, NFR-10). */
export function Field({ label, error, hint, required, children, className = '' }) {
  const id = useId()
  const child = typeof children === 'function'
    ? children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-err` : hint ? `${id}-hint` : undefined })
    : children
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      <label htmlFor={id}>{label}{required && <span className="req" aria-hidden="true"> *</span>}</label>
      {child}
      {hint && !error && <small id={`${id}-hint`} className="hint">{hint}</small>}
      {error && <small id={`${id}-err`} className="error-text">{error}</small>}
    </div>
  )
}

const BADGE_TONES = {
  AVAILABLE: 'green', RESERVED: 'amber', SOLD: 'blue', ARCHIVED: 'gray',
  NEW: 'blue', IN_PROGRESS: 'amber', CONTACTED: 'violet', CLOSED: 'gray',
  PENDING: 'amber', CONFIRMED: 'green', COMPLETED: 'blue', CANCELLED: 'gray',
}

export function StatusBadge({ value, label }) {
  return <span className={`badge badge-${BADGE_TONES[value] || 'gray'}`}>{label || value}</span>
}

export function Pagination({ page, count, pageSize = 12, onChange }) {
  const pages = Math.max(1, Math.ceil((count || 0) / pageSize))
  if (pages <= 1) return null
  return (
    <nav className="pagination" aria-label="Pagination">
      <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>← Previous</button>
      <span className="muted">Page {page} of {pages}</span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next →</button>
    </nav>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const prev = document.activeElement
    ref.current?.querySelector('input, select, textarea, button')?.focus()
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function CarImage({ image, alt, className = '' }) {
  if (!image?.url) {
    return (
      <div className={`car-placeholder ${className}`} role="img" aria-label={alt || 'No photo available'}>
        <svg viewBox="0 0 64 32" aria-hidden="true"><path d="M4 22l5-9c1-2 3-3 5-3h28c2 0 4 1 5 3l7 9v5H4z" fill="currentColor" opacity=".35"/><circle cx="16" cy="26" r="4" fill="currentColor"/><circle cx="48" cy="26" r="4" fill="currentColor"/></svg>
        <span>No photo yet</span>
      </div>
    )
  }
  return <img className={className} src={image.url} alt={image.alt_text || alt} loading="lazy" />
}

export function StatCard({ label, value, tone = 'default', hint }) {
  return (
    <div className={`stat stat-${tone}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  )
}
