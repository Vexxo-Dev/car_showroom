import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/client'
import CustomerFormModal from '../../components/CustomerFormModal'
import { EmptyState, ErrorState, PageHeader, Spinner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { CONTACT_METHODS, formatDate, formatDateTime, formatPrice, PERMS } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

export default function CustomerDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { can } = useAuth()
  const { data: c, loading, error, reload } = useFetch(`/customers/${id}/`)
  const [editing, setEditing] = useState(false)

  if (loading) return <Spinner />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const remove = async () => {
    if (!window.confirm(`Delete ${c.full_name}? This cannot be undone.`)) return
    try { await api.del(`/customers/${id}/`); toast.success('Customer deleted.'); navigate('/staff/customers') } catch (err) { toast.error(err.message) }
  }
  const canDelete = c.enquiries.length === 0 && c.purchases.length === 0

  return (
    <>
      <PageHeader title={c.full_name} subtitle={`Customer since ${formatDate(c.created_at)}`}
        actions={<>
          {canDelete && <button type="button" className="btn btn-danger-outline" onClick={remove}>Delete</button>}
          {can(PERMS.SALES) && <Link to={`/staff/sales?new=1&customer=${c.id}`} className="btn btn-outline">Record sale</Link>}
          <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>Edit</button>
        </>} />
      <Link to="/staff/customers" className="back-link">← Back to customers</Link>

      <div className="detail-grid">
        <div className="stack">
          <section className="card">
            <h2>Enquiries & test drives</h2>
            {c.enquiries.length === 0 ? <EmptyState title="No enquiries" /> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>#</th><th>Type</th><th>Vehicle</th><th>Status</th><th>Received</th></tr></thead>
                  <tbody>
                    {c.enquiries.map((e) => (
                      <tr key={e.id}>
                        <td><Link to={`/staff/${e.type === 'test_drive' ? 'test-drives' : 'enquiries'}/${e.id}`}>#{e.id}</Link></td>
                        <td>{e.type === 'test_drive' ? 'Test drive' : 'Enquiry'}</td>
                        <td>{e.vehicle || <span className="muted">General</span>}</td>
                        <td>{e.status}</td>
                        <td>{formatDateTime(e.submitted_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section className="card">
            <h2>Purchases</h2>
            {c.purchases.length === 0 ? <EmptyState title="No purchases yet" /> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Sale</th><th>Vehicle</th><th>Date</th><th>Price</th></tr></thead>
                  <tbody>
                    {c.purchases.map((s) => (
                      <tr key={s.id}><td>#{s.id}</td><td>{s.vehicle}</td><td>{formatDate(s.sale_date)}</td><td>{formatPrice(s.final_price)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <section className="card stack">
          <h2>Contact details</h2>
          <dl className="kv">
            <div><dt>Phone</dt><dd>{c.phone ? <a href={`tel:${c.phone}`}>{c.phone}</a> : '—'}</dd></div>
            <div><dt>Email</dt><dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</dd></div>
            <div><dt>Prefers</dt><dd>{CONTACT_METHODS.find((m) => m.value === c.preferred_contact)?.label}</dd></div>
            <div><dt>Updated</dt><dd>{formatDateTime(c.updated_at)}</dd></div>
          </dl>
          {c.notes && <><h3>Notes</h3><p className="description">{c.notes}</p></>}
        </section>
      </div>
      {editing && <CustomerFormModal customer={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload() }} />}
    </>
  )
}
