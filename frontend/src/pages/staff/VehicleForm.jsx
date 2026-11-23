import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { Alert, ErrorState, Field, PageHeader, Spinner, StatusBadge } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { formatDateTime, FUEL_TYPES, TRANSMISSIONS } from '../../utils/format'

const EMPTY = {
  make: '', model: '', year: new Date().getFullYear(), price: '', mileage: 0, fuel_type: 'PETROL',
  transmission: 'AUTOMATIC', color: '', description: '', status: 'AVAILABLE', is_published: true,
}
const MAX_YEAR = new Date().getFullYear() + 1

function validate(v) {
  const e = {}
  if (!v.make.trim()) e.make = 'Make is required.'
  if (!v.model.trim()) e.model = 'Model is required.'
  const year = Number(v.year)
  if (!Number.isInteger(year) || year < 1900 || year > MAX_YEAR) e.year = `Year must be between 1900 and ${MAX_YEAR}.`
  if (v.price === '' || Number(v.price) <= 0) e.price = 'Price must be greater than zero.'
  if (v.mileage === '' || Number(v.mileage) < 0 || !Number.isInteger(Number(v.mileage))) e.mileage = 'Mileage must be a whole number ≥ 0.'
  return e
}

export default function VehicleForm() {
  const { id } = useParams()
  const isNew = !id
  const navigate = useNavigate()
  const toast = useToast()
  const [vehicle, setVehicle] = useState(null)
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [loadError, setLoadError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [pendingFiles, setPendingFiles] = useState([])

  useEffect(() => {
    if (isNew) return
    api.get(`/vehicles/${id}/`).then((v) => {
      setVehicle(v)
      setValues(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, v[k] ?? EMPTY[k]])))
    }).catch(setLoadError)
  }, [id, isNew])

  if (loadError) return <ErrorState error={loadError} />
  if (!isNew && !vehicle) return <Spinner />

  const sold = vehicle?.status === 'SOLD'
  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((er) => ({ ...er, [key]: undefined }))
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    const errs = validate(values)
    setErrors(errs)
    if (Object.keys(errs).length) { setFormError('Please correct the highlighted fields.'); return }
    setSaving(true)
    setFormError('')
    const payload = { ...values, year: Number(values.year), mileage: Number(values.mileage) }
    if (sold) delete payload.status
    try {
      const saved = isNew ? await api.post('/vehicles/', payload) : await api.patch(`/vehicles/${id}/`, payload)
      if (isNew && pendingFiles.length) {
        const fd = new FormData()
        pendingFiles.forEach((f) => fd.append('image', f))
        try { await api.post(`/vehicles/${saved.id}/images/`, fd) } catch (err) { toast.error(`Vehicle saved, but images failed: ${err.message}`) }
      }
      toast.success(isNew ? 'Vehicle added to inventory.' : 'Vehicle updated.')
      if (isNew) navigate(`/staff/vehicles/${saved.id}`, { replace: true })
      else setVehicle(saved)
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors)
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const archive = async () => {
    if (!window.confirm('Archive this vehicle? It will be removed from the public website. Sales history is kept.')) return
    try {
      const v = await api.post(`/vehicles/${id}/archive/`)
      setVehicle(v); setValues((x) => ({ ...x, status: v.status }))
      toast.success('Vehicle archived.')
    } catch (err) { toast.error(err.message) }
  }
  const restore = async () => {
    try {
      const v = await api.post(`/vehicles/${id}/restore/`)
      setVehicle(v); setValues((x) => ({ ...x, status: v.status }))
      toast.success('Vehicle restored to available.')
    } catch (err) { toast.error(err.message) }
  }

  return (
    <>
      <PageHeader
        title={isNew ? 'Add vehicle' : vehicle.title}
        subtitle={isNew ? 'Enter the vehicle details. Required fields are marked *.' : `Last updated ${formatDateTime(vehicle.updated_at)}`}
        actions={!isNew && (
          <>
            <StatusBadge value={vehicle.status} label={vehicle.status_display} />
            {vehicle.status === 'ARCHIVED'
              ? <button type="button" className="btn btn-outline" onClick={restore}>Restore</button>
              : !sold && <button type="button" className="btn btn-danger-outline" onClick={archive}>Archive</button>}
          </>
        )} />
      <Link to="/staff/vehicles" className="back-link">← Back to inventory</Link>

      <div className="form-layout">
        <form className="card stack" onSubmit={onSubmit} noValidate>
          <Alert type="error">{formError}</Alert>
          {sold && <Alert type="info">This vehicle has been sold. Its status is locked to preserve sales history.</Alert>}
          <div className="grid-2">
            <Field label="Make" required error={errors.make}>{(p) => <input {...p} value={values.make} onChange={set('make')} maxLength={60} placeholder="e.g. Toyota" />}</Field>
            <Field label="Model" required error={errors.model}>{(p) => <input {...p} value={values.model} onChange={set('model')} maxLength={60} placeholder="e.g. Corolla" />}</Field>
          </div>
          <div className="grid-3">
            <Field label="Year" required error={errors.year}>{(p) => <input {...p} type="number" min="1900" max={MAX_YEAR} value={values.year} onChange={set('year')} />}</Field>
            <Field label="Price (USD)" required error={errors.price}>{(p) => <input {...p} type="number" min="1" step="0.01" value={values.price} onChange={set('price')} />}</Field>
            <Field label="Mileage (km)" required error={errors.mileage}>{(p) => <input {...p} type="number" min="0" step="1" value={values.mileage} onChange={set('mileage')} />}</Field>
          </div>
          <div className="grid-3">
            <Field label="Fuel type" required error={errors.fuel_type}>
              {(p) => <select {...p} value={values.fuel_type} onChange={set('fuel_type')}>{FUEL_TYPES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}</select>}
            </Field>
            <Field label="Transmission" required error={errors.transmission}>
              {(p) => <select {...p} value={values.transmission} onChange={set('transmission')}>{TRANSMISSIONS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}</select>}
            </Field>
            <Field label="Colour" error={errors.color}>{(p) => <input {...p} value={values.color} onChange={set('color')} maxLength={40} />}</Field>
          </div>
          <Field label="Description" error={errors.description}>
            {(p) => <textarea {...p} rows={5} value={values.description} onChange={set('description')} placeholder="Condition, service history, features…" />}
          </Field>
          <div className="grid-2">
            <Field label="Availability status" error={errors.status}
              hint="“Sold” is set automatically when a sale is recorded.">
              {(p) => (
                <select {...p} value={values.status} onChange={set('status')} disabled={sold}>
                  <option value="AVAILABLE">Available</option>
                  <option value="RESERVED">Reserved</option>
                  <option value="ARCHIVED">Archived</option>
                  {sold && <option value="SOLD">Sold</option>}
                </select>
              )}
            </Field>
            <div className="field">
              <span className="label-like">Website</span>
              <label className="checkbox">
                <input type="checkbox" checked={values.is_published} onChange={set('is_published')} />
                Publish on the public website (when available)
              </label>
            </div>
          </div>
          {isNew && (
            <Field label="Photos (optional)" hint="JPEG, PNG or WEBP, up to 5 MB each. The first photo becomes the main image.">
              {(p) => <input {...p} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setPendingFiles([...e.target.files])} />}
            </Field>
          )}
          <div className="form-actions">
            <Link to="/staff/vehicles" className="btn btn-ghost">Cancel</Link>
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : isNew ? 'Add vehicle' : 'Save changes'}</button>
          </div>
        </form>

        {!isNew && <ImageManager vehicle={vehicle} onChange={(images) => setVehicle((v) => ({ ...v, images }))} />}
      </div>
    </>
  )
}

function ImageManager({ vehicle, onChange }) {
  const toast = useToast()
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const images = vehicle.images

  const upload = async (files) => {
    if (!files.length) return
    const fd = new FormData()
    ;[...files].forEach((f) => fd.append('image', f))
    setBusy(true)
    try {
      await api.post(`/vehicles/${vehicle.id}/images/`, fd)
      const fresh = await api.get(`/vehicles/${vehicle.id}/`)
      onChange(fresh.images)
      toast.success('Photos uploaded.')
    } catch (err) {
      toast.error(err.fieldErrors?.image || err.message)
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const act = async (fn, message) => {
    setBusy(true)
    try {
      await fn()
      const fresh = await api.get(`/vehicles/${vehicle.id}/`)
      onChange(fresh.images)
      toast.success(message)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  return (
    <section className="card stack" aria-labelledby="photos-h">
      <h2 id="photos-h">Photos</h2>
      {images.length === 0 && <p className="muted">No photos yet. Vehicles with photos get far more enquiries.</p>}
      <div className="image-grid">
        {images.map((img) => (
          <figure key={img.id} className={img.is_primary ? 'primary' : ''}>
            <img src={img.url} alt={img.alt_text} />
            <figcaption>
              {img.is_primary ? <span className="badge badge-green">Main photo</span> : (
                <button type="button" className="btn-link" disabled={busy}
                  onClick={() => act(() => api.patch(`/vehicles/${vehicle.id}/images/${img.id}/`, { is_primary: true }), 'Main photo updated.')}>
                  Make main
                </button>
              )}
              <button type="button" className="btn-link danger" disabled={busy}
                onClick={() => window.confirm('Delete this photo?') && act(() => api.del(`/vehicles/${vehicle.id}/images/${img.id}/`), 'Photo deleted.')}>
                Delete
              </button>
            </figcaption>
          </figure>
        ))}
      </div>
      <label className="upload-drop">
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy}
          onChange={(e) => upload(e.target.files)} />
        <span>{busy ? 'Working…' : '+ Upload photos'}</span>
        <small className="muted">JPEG, PNG or WEBP • max 5 MB each</small>
      </label>
    </section>
  )
}
