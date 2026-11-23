import { Link } from 'react-router-dom'
import { EmptyState } from '../../components/ui'

export default function NotFound({ staff = false }) {
  return (
    <div className="container section">
      <EmptyState title="Page not found"
        action={<Link to={staff ? '/staff' : '/'} className="btn btn-primary">{staff ? 'Back to dashboard' : 'Go to home page'}</Link>}>
        The page you are looking for does not exist or has moved.
      </EmptyState>
    </div>
  )
}
