import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { EmptyState, Spinner } from './ui'

/** Client-side guard. The API enforces the same rules server-side (NFR-03). */
export default function RequireAuth({ perm, children }) {
  const { user, loading, can } = useAuth()
  const location = useLocation()
  if (loading) return <div className="center-page"><Spinner /></div>
  if (!user) return <Navigate to="/staff/login" replace state={{ from: location.pathname + location.search }} />
  if (perm && !can(perm)) {
    return <EmptyState title="Access denied">Your role does not include permission to open this page.</EmptyState>
  }
  return children
}
