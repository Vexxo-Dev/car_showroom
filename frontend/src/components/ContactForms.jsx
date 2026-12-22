import { useState } from 'react'
import { api, ApiError } from '../api/client'
import { CONTACT_METHODS } from '../utils/format'
import { closedDay, hoursLabel, inputHour, showroom, showroomNowInput, zoneLabel } from '../utils/showroom'
import { Alert, Field } from './ui'

const emptyContact = { full_name: '', email: '', phone: '', contact_method: 'PHONE', website: '' }

/** Client-side checks mirror the server rules so users get instant feedback (FR-16). */
function validateContact(v) {
  const e = {}
  if (v.full_name.trim().length < 2) e.full_name = 'Please enter your full name.'
  if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) e.email = 'Enter a valid email address.'
  if (v.contact_method === 'EMAIL' && !v.email) e.email = 'Email is required when you choose email contact.'
  if (v.contact_method !== 'EMAIL' && !v.phone) e.phone = 'Phone number is required for phone / WhatsApp contact.'
  if (v.phone && !/^\+?[0-9][0-9\s\-()]{6,19}$/.test(v.phone)) e.phone = 'Enter a valid phone number.'
  return e
}

function ContactFields({ values, errors, set }) {
  return (
    <>
      <Field label="Full name" required error={errors.full_name}>
        {(p) => <input {...p} autoComplete="name" value={values.full_name} onChange={set('full_name')} maxLength={120} />}
      </Field>
      <fieldset className="radio-row">
        <legend>Preferred contact method <span className="req" aria-hidden="true">*</span></legend>
        {CONTACT_METHODS.map((m) => (
          <label key={m.value} className="radio">
            <input type="radio" name="contact_method" value={m.value} checked={values.contact_method === m.value}
              onChange={set('contact_method')} />
            {m.label}
          </label>
        ))}
      </fieldset>
      <div className="grid-2">
        <Field label="Phone" required={values.contact_method !== 'EMAIL'} error={errors.phone}>
          {(p) => <input {...p} type="tel" autoComplete="tel" value={values.phone} onChange={set('phone')} placeholder="+20 100 000 0000" />}
        </Field>
        <Field label="Email" required={values.contact_method === 'EMAIL'} error={errors.email}>
          {(p) => <input {...p} type="email" autoComplete="email" value={values.email} onChange={set('email')} />}
        </Field>
      </div>
      {/* Honeypot field: hidden from people, filled in by spam bots. */}
      <div className="hp" aria-hidden="true">
        <label>Website<input tabIndex={-1} autoComplete="off" value={values.website} onChange={set('website')} /></label>
      </div>
      <p className="privacy-note">We only use your details to respond to this request. They are never shown publicly.</p>
    </>
  )
}

function useForm(initial) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState({ type: null, message: '' })
  const [submitting, setSubmitting] = useState(false)
  const set = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }))
    setErrors((er) => ({ ...er, [key]: undefined }))
  }
  return { values, setValues, errors, setErrors, status, setStatus, submitting, setSubmitting, set }
}

async function submit(form, path, payload, reset) {
  form.setSubmitting(true)
  form.setStatus({ type: null, message: '' })
  try {
    const res = await api.post(path, payload, { auth: false })
    form.setStatus({ type: 'success', message: `${res.detail} Reference #${res.reference}.` })
    reset()
  } catch (err) {
    if (err instanceof ApiError) form.setErrors(err.fieldErrors)
    form.setStatus({ type: 'error', message: err.message })
  } finally {
    form.setSubmitting(false)
  }
}

export function EnquiryForm({ vehicleId, vehicleTitle }) {
  const initialMessage = vehicleTitle ? `Hello, I'm interested in the ${vehicleTitle}. ` : ''
  const form = useForm({ ...emptyContact, message: initialMessage })
  const { values, errors, set } = form

  const onSubmit = (e) => {
    e.preventDefault()
    const errs = validateContact(values)
    if (values.message.trim().length < 5) errs.message = 'Please write a short message (at least 5 characters).'
    form.setErrors(errs)
    if (Object.keys(errs).length) {
      form.setStatus({ type: 'error', message: 'Please correct the highlighted fields.' })
      return
    }
    submit(form, '/public/enquiries/', { ...values, vehicle: vehicleId || null },
      () => form.setValues({ ...emptyContact, message: initialMessage }))
  }

  return (
    <form onSubmit={onSubmit} noValidate className="stack">
      <Alert type={form.status.type}>{form.status.message}</Alert>
      <ContactFields values={values} errors={errors} set={set} />
      <Field label="Message" required error={errors.message}>
        {(p) => <textarea {...p} rows={4} maxLength={2000} value={values.message} onChange={set('message')} />}
      </Field>
      <button className="btn btn-primary btn-block" disabled={form.submitting}>
        {form.submitting ? 'Sending…' : 'Send enquiry'}
      </button>
    </form>
  )
}

/** The next open day, from tomorrow, at 11:00 showroom time. */
function defaultSlot() {
  const slots = [1, 2, 3, 4, 5, 6, 7].map((days) => `${showroomNowInput(days * 24 * 60).slice(0, 10)}T11:00`)
  return slots.find((slot) => !closedDay(slot)) || slots[0]
}

/** Mirrors the server rules; the datetime-local value is showroom local time. */
function validateSlot(value) {
  if (!value) return 'Choose your preferred date and time.'
  if (value < showroomNowInput(60)) return 'Choose a time at least one hour from now.'
  if (value > showroomNowInput(90 * 24 * 60)) return 'Test drives can be booked up to 90 days in advance.'
  const closed = closedDay(value)
  if (closed) return `The showroom is closed on ${closed}. Choose another day.`
  const hour = inputHour(value)
  if (hour < showroom.openingHour || hour >= showroom.closingHour) {
    return `Choose a time during showroom hours (${hoursLabel()}, ${zoneLabel()}).`
  }
  return null
}

export function TestDriveForm({ vehicleId }) {
  const form = useForm({ ...emptyContact, preferred_datetime: defaultSlot(), message: '' })
  const { values, errors, set } = form

  const onSubmit = (e) => {
    e.preventDefault()
    const errs = validateContact(values)
    const slotError = validateSlot(values.preferred_datetime)
    if (slotError) errs.preferred_datetime = slotError
    form.setErrors(errs)
    if (Object.keys(errs).length) {
      form.setStatus({ type: 'error', message: 'Please correct the highlighted fields.' })
      return
    }
    // Sent without a UTC offset on purpose: the server reads it as showroom local time.
    submit(form, '/public/test-drives/', { ...values, vehicle: vehicleId },
      () => form.setValues({ ...emptyContact, preferred_datetime: defaultSlot(), message: '' }))
  }

  return (
    <form onSubmit={onSubmit} noValidate className="stack">
      <Alert type={form.status.type}>{form.status.message}</Alert>
      <ContactFields values={values} errors={errors} set={set} />
      <Field label={`Preferred date & time (${zoneLabel()})`} required error={errors.preferred_datetime}
        hint={`Showroom hours ${hoursLabel()} ${zoneLabel()}. Requests stay pending until our team confirms.`}>
        {(p) => <input {...p} type="datetime-local" min={showroomNowInput(60)} max={showroomNowInput(90 * 24 * 60)} value={values.preferred_datetime}
          onChange={set('preferred_datetime')} />}
      </Field>
      <Field label="Notes (optional)" error={errors.message}>
        {(p) => <textarea {...p} rows={2} maxLength={2000} value={values.message} onChange={set('message')} />}
      </Field>
      <button className="btn btn-primary btn-block" disabled={form.submitting}>
        {form.submitting ? 'Sending…' : 'Request test drive'}
      </button>
    </form>
  )
}
