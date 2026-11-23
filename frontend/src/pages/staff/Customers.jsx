import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import CustomerFormModal from '../../components/CustomerFormModal'
import { EmptyState, ErrorState, PageHeader, Pagination, Spinner } from '../../components/ui'
import { CONTACT_METHODS, formatDate } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

export default function Customers() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const filters = { search: params.get('search') || '', page: params.get('page') || '' }
  const [search, setSearch] = useState(filters.search)
  const [creating, setCreating] = useState(false)
  const { data, loading, error, reload } = useFetch('/customers/', filters)
  const update = (patch) => setParams(Object.fromEntries(Object.entries({ ...filters, page: '', ...patch }).filter(([, v]) => v)))

  return (
    <>
      <PageHeader title="Customers" subtitle="Customer records with their enquiries and purchases."
        actions={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>+ New customer</button>} />
      <div className="toolbar">
        <form className="toolbar-search" role="search" onSubmit={(e) => { e.preventDefault(); update({ search }) }}>
          <label className="sr-only" htmlFor="cust-q">Search customers</label>
          <input id="cust-q" type="search" placeholder="Name, email or phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn btn-outline">Search</button>
        </form>
      </div>
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && data.results.length === 0 && <EmptyState title="No customers found" />}
      {data && data.results.length > 0 && (
        <div className="card no-pad">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Prefers</th><th>Enquiries</th><th>Purchases</th><th>Since</th></tr></thead>
              <tbody>
                {data.results.map((c) => (
                  <tr key={c.id}>
                    <td><Link to={`/staff/customers/${c.id}`}><b>{c.full_name}</b></Link></td>
                    <td>{c.phone || '—'}</td>
                    <td>{c.email || '—'}</td>
                    <td>{CONTACT_METHODS.find((m) => m.value === c.preferred_contact)?.label}</td>
                    <td>{c.enquiry_count}</td>
                    <td>{c.purchase_count}</td>
                    <td>{formatDate(c.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {data && <Pagination page={Number(filters.page) || 1} count={data.count} onChange={(p) => update({ page: String(p) })} />}
      {creating && <CustomerFormModal onClose={() => setCreating(false)} onSaved={(c) => navigate(`/staff/customers/${c.id}`)} />}
    </>
  )
}
