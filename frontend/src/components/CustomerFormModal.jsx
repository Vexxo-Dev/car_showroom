import { useState } from 'react'
import { api, ApiError } from '../api/client'
import { useToast } from '../context/ToastContext'
import { CONTACT_METHODS } from '../utils/format'
import { Alert, Field, Modal } from './ui'

export default function CustomerFormModal({ customer, onClose, onSaved }) {
  const toast = useToast()
  const [values, setValues] = useState({
    full_name: customer?.full_name || '', email: customer?.email || '', phone: customer?.phone || '',
    preferred_contact: customer?.preferred_contact || 'PHONE', notes: customer?.notes || '',
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => { setValues((v) => ({ ...v, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })) }

  const onSubmit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (values.full_name.trim().length < 2) errs.full_name = 'Full name is required.'
    if (!values.email && !values.phone) errs.phone = 'Provide at least an email address or a phone number.'
    if (values.preferred_contact === 'EMAIL' && !values.email) errs.email = 'Email is required for email contact.'
    if (values.preferred_contact !== 'EMAIL' && !values.phone) errs.phone = 'Phone is required for phone / WhatsApp contact.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaving(true)
    setFormError('')
    try {
      const saved = customer ? await api.patch(`/customers/${customer.id}/`, values) : await api.post('/customers/', values)
      toast.success(customer ? 'Customer updated.' : 'Customer created.')
      onSaved(saved)
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors)
      setFormError(err.message)
    } finally { setSaving(false) }
  }

  return (
    <Modal title={customer ? 'Edit customer' : 'New customer'} onClose={onClose}>
      <form className="stack" onSubmit={onSubmit} noValidate>
        <Alert type="error">{formError}</Alert>
        <Field label="Full name" required error={errors.full_name}>{(p) => <input {...p} value={values.full_name} onChange={set('full_name')} />}</Field>
        <div className="grid-2">
          <Field label="Phone" error={errors.phone}>{(p) => <input {...p} type="tel" value={values.phone} onChange={set('phone')} />}</Field>
          <Field label="Email" error={errors.email}>{(p) => <input {...p} type="email" value={values.email} onChange={set('email')} />}</Field>
        </div>
        <Field label="Preferred contact" error={errors.preferred_contact}>
          {(p) => <select {...p} value={values.preferred_contact} onChange={set('preferred_contact')}>
            {CONTACT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>}
        </Field>
        <Field label="Notes" error={errors.notes}>{(p) => <textarea {...p} rows={3} value={values.notes} onChange={set('notes')} />}</Field>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save customer'}</button>
        </div>
      </form>
    </Modal>
  )
}
