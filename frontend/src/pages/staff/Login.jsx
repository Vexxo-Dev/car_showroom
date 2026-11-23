import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Logo } from '../../components/PublicLayout'
import { Alert, Field } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={location.state?.from || '/staff'} replace />

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!form.username || !form.password) {
      setError('Enter your username and password.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await login(form.username.trim(), form.password)
      navigate(location.state?.from || '/staff', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <Logo />
        <h1>Staff sign in</h1>
        <p className="muted">Showroom staff and administrators only.</p>
        <form onSubmit={onSubmit} noValidate className="stack">
          <Alert type="error">{error}</Alert>
          <Field label="Username" required>
            {(p) => <input {...p} autoComplete="username" autoFocus value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })} />}
          </Field>
          <Field label="Password" required>
            {(p) => <input {...p} type="password" autoComplete="current-password" value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })} />}
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <Link to="/" className="back-link">← Back to the public website</Link>
      </div>
    </div>
  )
}
