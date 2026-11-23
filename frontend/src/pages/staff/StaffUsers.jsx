import { useState } from 'react'
import { api, ApiError } from '../../api/client'
import { Alert, ErrorState, Field, Modal, PageHeader, Spinner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatDateTime } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

export default function StaffUsers() {
  const { user: me } = useAuth()
  const toast = useToast()
  const staff = useFetch('/staff/', { page_size: 100 })
  const roles = useFetch('/roles/')
  const perms = useFetch('/permissions/')
  const [editing, setEditing] = useState(null) // null | {} (new) | user
  const [editingRole, setEditingRole] = useState(null)

  const toggleActive = async (u) => {
    const verb = u.is_active ? 'Deactivate' : 'Reactivate'
    if (!window.confirm(`${verb} ${u.full_name}? ${u.is_active ? 'They will be signed out and unable to log in.' : ''}`)) return
    try { await api.patch(`/staff/${u.id}/`, { is_active: !u.is_active }); toast.success(`${u.full_name} ${u.is_active ? 'deactivated' : 'reactivated'}.`); staff.reload() } catch (err) { toast.error(err.message) }
  }

  return (
    <>
      <PageHeader title="Staff & roles" subtitle="Create staff accounts, assign roles and control permissions."
        actions={<button type="button" className="btn btn-primary" onClick={() => setEditing({})}>+ New staff account</button>} />

      <section className="card no-pad">
        {staff.error && <ErrorState error={staff.error} onRetry={staff.reload} />}
        {!staff.data ? <Spinner /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Job title</th><th>Last login</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {staff.data.results.map((u) => (
                  <tr key={u.id} className={u.is_active ? '' : 'row-muted'}>
                    <td><b>{u.full_name}</b><small className="muted block">{u.email}</small></td>
                    <td>{u.username}</td>
                    <td>{u.role_name || '—'}</td>
                    <td>{u.job_title || '—'}</td>
                    <td>{formatDateTime(u.last_login)}</td>
                    <td>{u.is_active ? <span className="badge badge-green">Active</span> : <span className="badge badge-gray">Inactive</span>}</td>
                    <td className="actions">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(u)}>Edit</button>
                      {u.id !== me.id && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleActive(u)}>{u.is_active ? 'Deactivate' : 'Reactivate'}</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <h2 className="mt">Roles & permissions</h2>
      <div className="role-grid">
        {roles.data?.map((r) => (
          <section key={r.id} className="card stack">
            <div className="card-head">
              <h3>{r.name}</h3>
              {r.name !== 'Administrator' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingRole(r)}>Edit</button>}
            </div>
            <small className="muted">{r.user_count} user(s)</small>
            <ul className="perm-list">
              {perms.data?.map((p) => (
                <li key={p.code} className={r.permissions.includes(p.code) ? 'on' : 'off'}>
                  <span aria-hidden="true">{r.permissions.includes(p.code) ? '✓' : '—'}</span>{p.label}
                  <span className="sr-only">{r.permissions.includes(p.code) ? ' (granted)' : ' (not granted)'}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <button type="button" className="card add-card" onClick={() => setEditingRole({ name: '', permissions: [] })}>+ New role</button>
      </div>

      {editing && <StaffModal user={editing.id ? editing : null} roles={roles.data || []} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); staff.reload(); roles.reload() }} />}
      {editingRole && <RoleModal role={editingRole} perms={perms.data || []} onClose={() => setEditingRole(null)}
        onSaved={() => { setEditingRole(null); roles.reload() }} />}
    </>
  )
}

function StaffModal({ user, roles, onClose, onSaved }) {
  const toast = useToast()
  const defaultRole = roles.find((r) => r.name === 'Showroom Staff')?.id || roles[0]?.id || ''
  const [values, setValues] = useState({
    username: user?.username || '', first_name: user?.first_name || '', last_name: user?.last_name || '',
    email: user?.email || '', phone: user?.phone || '', job_title: user?.job_title || '',
    role: user?.role || defaultRole, password: '',
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => { setValues((v) => ({ ...v, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })) }

  const onSubmit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!values.username.trim()) errs.username = 'Username is required.'
    if (!values.first_name.trim()) errs.first_name = 'First name is required.'
    if (!values.email.trim()) errs.email = 'Email is required.'
    if (!user && values.password.length < 8) errs.password = 'Password must be at least 8 characters.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const payload = { ...values, role: Number(values.role) }
    if (!payload.password) delete payload.password
    setSaving(true)
    setFormError('')
    try {
      if (user) await api.patch(`/staff/${user.id}/`, payload)
      else await api.post('/staff/', payload)
      toast.success(user ? 'Staff account updated.' : 'Staff account created.')
      onSaved()
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors)
      setFormError(err.message)
    } finally { setSaving(false) }
  }

  return (
    <Modal title={user ? `Edit ${user.full_name}` : 'New staff account'} onClose={onClose}>
      <form className="stack" onSubmit={onSubmit} noValidate>
        <Alert type="error">{formError}</Alert>
        <div className="grid-2">
          <Field label="First name" required error={errors.first_name}>{(p) => <input {...p} value={values.first_name} onChange={set('first_name')} />}</Field>
          <Field label="Last name" error={errors.last_name}>{(p) => <input {...p} value={values.last_name} onChange={set('last_name')} />}</Field>
        </div>
        <div className="grid-2">
          <Field label="Username" required error={errors.username}>{(p) => <input {...p} autoComplete="off" value={values.username} onChange={set('username')} />}</Field>
          <Field label="Email" required error={errors.email}>{(p) => <input {...p} type="email" value={values.email} onChange={set('email')} />}</Field>
        </div>
        <div className="grid-2">
          <Field label="Job title" error={errors.job_title}>{(p) => <input {...p} value={values.job_title} onChange={set('job_title')} />}</Field>
          <Field label="Phone" error={errors.phone}>{(p) => <input {...p} type="tel" value={values.phone} onChange={set('phone')} />}</Field>
        </div>
        <Field label="Role" required error={errors.role}>
          {(p) => <select {...p} value={values.role} onChange={set('role')}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}
        </Field>
        <Field label={user ? 'Reset password' : 'Password'} required={!user} error={errors.password}
          hint={user ? 'Leave blank to keep the current password. Setting one signs the user out.' : 'At least 8 characters; avoid common or numeric-only passwords.'}>
          {(p) => <input {...p} type="password" autoComplete="new-password" value={values.password} onChange={set('password')} />}
        </Field>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}

function RoleModal({ role, perms, onClose, onSaved }) {
  const toast = useToast()
  const [name, setName] = useState(role.name)
  const [selected, setSelected] = useState(new Set(role.permissions))
  const [error, setError] = useState('')
  const toggle = (code) => setSelected((s) => { const n = new Set(s); n.has(code) ? n.delete(code) : n.add(code); return n })

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) { setError('Role name is required.'); return }
    try {
      const body = { name: name.trim(), permissions: [...selected] }
      if (role.id) await api.patch(`/roles/${role.id}/`, body)
      else await api.post('/roles/', body)
      toast.success('Role saved.')
      onSaved()
    } catch (err) { setError(err.fieldErrors?.name || err.message) }
  }
  const remove = async () => {
    if (!window.confirm(`Delete role "${role.name}"?`)) return
    try { await api.del(`/roles/${role.id}/`); toast.success('Role deleted.'); onSaved() } catch (err) { setError(err.message) }
  }

  return (
    <Modal title={role.id ? `Edit role: ${role.name}` : 'New role'} onClose={onClose}>
      <form className="stack" onSubmit={onSubmit}>
        <Alert type="error">{error}</Alert>
        <Field label="Role name" required>{(p) => <input {...p} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <fieldset className="stack-sm">
          <legend>Permissions</legend>
          {perms.map((p) => (
            <label key={p.code} className="checkbox"><input type="checkbox" checked={selected.has(p.code)} onChange={() => toggle(p.code)} />{p.label}</label>
          ))}
        </fieldset>
        <div className="form-actions">
          {role.id && <button type="button" className="btn btn-danger-outline" onClick={remove}>Delete role</button>}
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">Save role</button>
        </div>
      </form>
    </Modal>
  )
}
