import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../api/client'
import CustomerPicker from '../../components/CustomerPicker'
import { ErrorState, Field, PageHeader, Spinner, StatusBadge } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { CONTACT_METHODS, ENQUIRY_STATUSES, formatDateTime, formatPrice, PERMS } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

/** Shared panels for enquiries and test drives. */
export function CustomerPanel({ customer, canOpen }) {
  const method = CONTACT_METHODS.find((m) => m.value === customer.preferred_contact)?.label
  return (
    <section className="card stack">
      <h2>Customer</h2>
      <dl className="kv">
        <div><dt>Name</dt><dd>{canOpen ? <Link to={`/staff/customers/${customer.id}`}>{customer.full_name}</Link> : customer.full_name}</dd></div>
        <div><dt>Phone</dt><dd>{customer.phone ? <a href={`tel:${customer.phone}`}>{customer.phone}</a> : '—'}</dd></div>
        <div><dt>Email</dt><dd>{customer.email ? <a href={`mailto:${customer.email}`}>{customer.email}</a> : '—'}</dd></div>
        <div><dt>Prefers</dt><dd>{method}</dd></div>
      </dl>
    </section>
  )
}

/**
 * Shown when the visitor's email/phone matched an existing customer but the name did not.
 * Linking is a staff decision because anyone can type someone else's email address.
 */
export function SuggestedMatch({ record, basePath, canLink, onUpdated }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const match = record.suggested_customer_detail
  if (!match) return null
  const act = async (path, message) => {
    setBusy(true)
    try { onUpdated(await api.post(`${basePath}/${record.id}/${path}/`)); toast.success(message) } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  return (
    <section className="card stack match-card" aria-labelledby={`match-${record.id}`}>
      <h2 id={`match-${record.id}`}>Possible existing customer</h2>
      <p className="muted">
        The contact details match <b>{match.full_name}</b>{match.email ? ` (${match.email})` : ''}{match.phone ? ` (${match.phone})` : ''},
        but the name entered was <b>{record.customer_detail.full_name}</b>. Link only if you have confirmed it is the same person.
      </p>
      {canLink ? (
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => act('dismiss-suggestion', 'Kept as a separate customer.')}>Keep separate</button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act('link-customer', `Linked to ${match.full_name}.`)}>Same person — link</button>
        </div>
      ) : <p className="hint">Ask a colleague with customer permissions to review this.</p>}
    </section>
  )
}

export function VehiclePanel({ vehicle }) {
  if (!vehicle) return <section className="card"><h2>Vehicle</h2><p className="muted">General enquiry — no specific vehicle.</p></section>
  return (
    <section className="card stack">
      <h2>Vehicle</h2>
      <dl className="kv">
        <div><dt>Vehicle</dt><dd><Link to={`/staff/vehicles/${vehicle.id}`}>{vehicle.title}</Link></dd></div>
        <div><dt>Price</dt><dd>{formatPrice(vehicle.price)}</dd></div>
        <div><dt>Status</dt><dd><StatusBadge value={vehicle.status} /></dd></div>
      </dl>
    </section>
  )
}

export default function EnquiryDetail() {
  const { id } = useParams()
  const toast = useToast()
  const { can } = useAuth()
  const { data: enquiry, error, loading, setData } = useFetch(`/enquiries/${id}/`)
  const staffOptions = useFetch('/staff-options/').data || []
  const [form, setForm] = useState(null)
  const [relink, setRelink] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (enquiry) setForm({ status: enquiry.status, assigned_to: enquiry.assigned_to ?? '', staff_notes: enquiry.staff_notes, customer: enquiry.customer })
  }, [enquiry])

  if (loading || !form) return error ? <ErrorState error={error} /> : <Spinner />

  const save = async (patch = form) => {
    setSaving(true)
    try {
      const { customer, ...rest } = patch // eslint-disable-line no-unused-vars
      const updated = await api.patch(`/enquiries/${id}/`, { ...rest, assigned_to: rest.assigned_to === '' ? null : rest.assigned_to })
      setData(updated)
      setRelink(false)
      toast.success('Enquiry updated.')
    } catch (err) { toast.error(err.message) } finally { setSaving(false) }
  }

  const relinkCustomer = async () => {
    setSaving(true)
    try {
      setData(await api.post(`/enquiries/${id}/link-customer/`, { customer: form.customer }))
      setRelink(false)
      toast.success('Enquiry linked to the selected customer.')
    } catch (err) { toast.error(err.message) } finally { setSaving(false) }
  }

  return (
    <>
      <PageHeader title={`Enquiry #${enquiry.id}`} subtitle={`Received ${formatDateTime(enquiry.submitted_at)} via the website`}
        actions={<StatusBadge value={enquiry.status} label={enquiry.status_display} />} />
      <Link to="/staff/enquiries" className="back-link">← Back to enquiries</Link>

      <div className="detail-grid">
        <div className="stack">
          <section className="card stack">
            <h2>Message</h2>
            <blockquote className="message">{enquiry.message}</blockquote>
            <p className="muted">Preferred contact: <b>{enquiry.contact_method_display}</b></p>
          </section>

          <form className="card stack" onSubmit={(e) => { e.preventDefault(); save() }}>
            <h2>Handling</h2>
            <div className="grid-2">
              <Field label="Status">
                {(p) => <select {...p} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {ENQUIRY_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>}
              </Field>
              <Field label="Assigned to">
                {(p) => <select {...p} value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value ? Number(e.target.value) : '' })}>
                  <option value="">Unassigned</option>
                  {staffOptions.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>}
              </Field>
            </div>
            <Field label="Internal notes" hint="Visible to staff only.">
              {(p) => <textarea {...p} rows={4} value={form.staff_notes} onChange={(e) => setForm({ ...form, staff_notes: e.target.value })} />}
            </Field>
            <div className="form-actions">
              {enquiry.status !== 'CLOSED' && (
                <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => save({ ...form, status: 'CLOSED' })}>Close enquiry</button>
              )}
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form>
        </div>

        <div className="stack">
          <SuggestedMatch record={enquiry} basePath="/enquiries" canLink={can(PERMS.CUSTOMERS)} onUpdated={setData} />
          <CustomerPanel customer={enquiry.customer_detail} canOpen={can(PERMS.CUSTOMERS)} />
          {can(PERMS.CUSTOMERS) && (
            <section className="card stack">
              {!relink ? (
                <button type="button" className="btn-link" onClick={() => setRelink(true)}>Link to a different customer record…</button>
              ) : (
                <>
                  <Field label="Link to customer">
                    {(p) => <CustomerPicker id={p.id} value={form.customer} onChange={(cid) => setForm({ ...form, customer: cid })} />}
                  </Field>
                  <div className="form-actions">
                    <button type="button" className="btn btn-ghost" onClick={() => setRelink(false)}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={!form.customer || form.customer === enquiry.customer || saving}
                      onClick={relinkCustomer}>Link customer</button>
                  </div>
                </>
              )}
            </section>
          )}
          <VehiclePanel vehicle={enquiry.vehicle_detail} />
          {can(PERMS.SALES) && enquiry.vehicle_detail && ['AVAILABLE', 'RESERVED'].includes(enquiry.vehicle_detail.status) && (
            <Link className="btn btn-outline btn-block"
              to={`/staff/sales?new=1&vehicle=${enquiry.vehicle}&customer=${enquiry.customer}&enquiry=${enquiry.id}`}>
              Record sale for this enquiry
            </Link>
          )}
        </div>
      </div>
    </>
  )
}
