import { useState } from 'react'
import { api, ApiError } from '../../api/client'
import { Alert, Field, PageHeader } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatDateTime } from '../../utils/format'

export default function Profile() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [details, setDetails] = useState({ first_name: user.first_name, last_name: user.last_name, email: user.email, phone: user.phone })
  const [pw, setPw] = useState({ old_password: '', new_password: '', confirm: '' })
  const [pwErrors, setPwErrors] = useState({})
  const [detailErrors, setDetailErrors] = useState({})

  const saveDetails = async (e) => {
    e.preventDefault()
    try { setUser(await api.patch('/auth/me/', details)); setDetailErrors({}); toast.success('Profile updated.') } catch (err) {
      if (err instanceof ApiError) setDetailErrors(err.fieldErrors)
      toast.error(err.message)
    }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    if (pw.new_password !== pw.confirm) { setPwErrors({ confirm: 'Passwords do not match.' }); return }
    try {
      await api.post('/auth/change-password/', { old_password: pw.old_password, new_password: pw.new_password })
      setPw({ old_password: '', new_password: '', confirm: '' })
      setPwErrors({})
      toast.success('Password changed. Other sessions have been signed out.')
    } catch (err) {
      if (err instanceof ApiError) setPwErrors(err.fieldErrors)
    }
  }

  return (
    <>
      <PageHeader title="My profile" subtitle={`${user.role || 'No role'} • last login ${formatDateTime(user.last_login)}`} />
      <div className="detail-grid">
        <form className="card stack" onSubmit={saveDetails}>
          <h2>Contact details</h2>
          <div className="grid-2">
            <Field label="First name" error={detailErrors.first_name}>{(p) => <input {...p} value={details.first_name} onChange={(e) => setDetails({ ...details, first_name: e.target.value })} />}</Field>
            <Field label="Last name" error={detailErrors.last_name}>{(p) => <input {...p} value={details.last_name} onChange={(e) => setDetails({ ...details, last_name: e.target.value })} />}</Field>
          </div>
          <Field label="Email" error={detailErrors.email}>{(p) => <input {...p} type="email" value={details.email} onChange={(e) => setDetails({ ...details, email: e.target.value })} />}</Field>
          <Field label="Phone" error={detailErrors.phone}>{(p) => <input {...p} type="tel" value={details.phone} onChange={(e) => setDetails({ ...details, phone: e.target.value })} />}</Field>
          <div className="form-actions"><button className="btn btn-primary">Save</button></div>
        </form>
        <form className="card stack" onSubmit={changePassword} noValidate>
          <h2>Change password</h2>
          <Alert type="error">{pwErrors.detail}</Alert>
          <Field label="Current password" error={pwErrors.old_password}>{(p) => <input {...p} type="password" autoComplete="current-password" value={pw.old_password} onChange={(e) => setPw({ ...pw, old_password: e.target.value })} />}</Field>
          <Field label="New password" error={pwErrors.new_password}>{(p) => <input {...p} type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} />}</Field>
          <Field label="Confirm new password" error={pwErrors.confirm}>{(p) => <input {...p} type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />}</Field>
          <div className="form-actions"><button className="btn btn-primary">Change password</button></div>
        </form>
      </div>
    </>
  )
}
