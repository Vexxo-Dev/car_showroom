import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../api/client'
import { ErrorState, Field, PageHeader, Spinner, StatusBadge } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatDateTime, PERMS } from '../../utils/format'
import { toShowroomInput, zoneLabel } from '../../utils/showroom'
import { useFetch } from '../../utils/useFetch'
import { CustomerPanel, SuggestedMatch, VehiclePanel } from './EnquiryDetail'

export default function TestDriveDetail() {
  const { id } = useParams()
  const toast = useToast()
  const { can } = useAuth()
  const { data: td, error, loading, setData } = useFetch(`/test-drives/${id}/`)
  const staffOptions = useFetch('/staff-options/').data || []
  const [when, setWhen] = useState('')
  const [notes, setNotes] = useState('')
  const [assignee, setAssignee] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!td) return
    setWhen(toShowroomInput(td.confirmed_datetime || td.preferred_datetime))
    setNotes(td.staff_notes)
    setAssignee(td.assigned_to ?? '')
  }, [td])

  if (loading) return <Spinner />
  if (error) return <ErrorState error={error} />

  const run = async (fn, message) => {
    setBusy(true)
    try { setData(await fn()); toast.success(message) } catch (err) { toast.error(err.fieldErrors?.confirmed_datetime || err.message) } finally { setBusy(false) }
  }
  const open = ['PENDING', 'CONFIRMED'].includes(td.request_status)

  return (
    <>
      <PageHeader title={`Test drive #${td.id}`} subtitle={`Requested ${formatDateTime(td.submitted_at)}`}
        actions={<StatusBadge value={td.request_status} label={td.request_status_display} />} />
      <Link to="/staff/test-drives" className="back-link">← Back to test drives</Link>

      <div className="detail-grid">
        <div className="stack">
          <section className="card stack">
            <h2>Booking</h2>
            <dl className="kv">
              <div><dt>Customer's preferred time</dt><dd>{formatDateTime(td.preferred_datetime)}</dd></div>
              <div><dt>Confirmed time</dt><dd>{td.confirmed_datetime ? formatDateTime(td.confirmed_datetime) : <span className="muted">Not confirmed yet</span>}</dd></div>
              <div><dt>Preferred contact</dt><dd>{td.contact_method_display}</dd></div>
            </dl>
            {td.message && <blockquote className="message">{td.message}</blockquote>}
          </section>

          {open && (
            <section className="card stack">
              <h2>{td.request_status === 'PENDING' ? 'Confirm the appointment' : 'Reschedule or close'}</h2>
              <Field label={`Appointment date & time (${zoneLabel()})`} hint="Defaults to the customer's preferred time.">
                {(p) => <input {...p} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />}
              </Field>
              <div className="form-actions wrap">
                <button type="button" className="btn btn-danger-outline" disabled={busy}
                  onClick={() => window.confirm('Cancel this test-drive request?') && run(() => api.post(`/test-drives/${id}/cancel/`), 'Request cancelled.')}>
                  Cancel request
                </button>
                {td.request_status === 'CONFIRMED' && (
                  <button type="button" className="btn btn-outline" disabled={busy}
                    onClick={() => run(() => api.post(`/test-drives/${id}/complete/`), 'Marked as completed.')}>Mark completed</button>
                )}
                <button type="button" className="btn btn-primary" disabled={busy || !when}
                  onClick={() => run(() => api.post(`/test-drives/${id}/confirm/`, { confirmed_datetime: when }),
                    td.request_status === 'PENDING' ? 'Test drive confirmed.' : 'Test drive rescheduled.')}>
                  {td.request_status === 'PENDING' ? 'Confirm' : 'Reschedule'}
                </button>
              </div>
            </section>
          )}

          <form className="card stack" onSubmit={(e) => {
            e.preventDefault()
            run(() => api.patch(`/test-drives/${id}/`, { staff_notes: notes, assigned_to: assignee === '' ? null : assignee }), 'Saved.')
          }}>
            <h2>Assignment & notes</h2>
            <Field label="Handled by">
              {(p) => <select {...p} value={assignee} onChange={(e) => setAssignee(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Unassigned</option>
                {staffOptions.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
              </select>}
            </Field>
            <Field label="Internal notes">{(p) => <textarea {...p} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
            <div className="form-actions"><button className="btn btn-primary" disabled={busy}>Save</button></div>
          </form>
        </div>
        <div className="stack">
          <SuggestedMatch record={td} basePath="/test-drives" canLink={can(PERMS.CUSTOMERS)} onUpdated={setData} />
          <CustomerPanel customer={td.customer_detail} canOpen={can(PERMS.CUSTOMERS)} />
          <VehiclePanel vehicle={td.vehicle_detail} />
          {can(PERMS.SALES) && td.vehicle_detail && ['AVAILABLE', 'RESERVED'].includes(td.vehicle_detail.status) && (
            <Link className="btn btn-outline btn-block"
              to={`/staff/sales?new=1&vehicle=${td.vehicle}&customer=${td.customer}&enquiry=${td.id}`}>Record sale</Link>
          )}
        </div>
      </div>
    </>
  )
}
