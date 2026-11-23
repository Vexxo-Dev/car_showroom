import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorState, PageHeader, Pagination, Spinner, StatusBadge } from '../../components/ui'
import { ENQUIRY_STATUSES, formatDateTime } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

export default function Enquiries() {
  const [params, setParams] = useSearchParams()
  const filters = {
    status: params.get('status') ?? 'OPEN', search: params.get('search') || '',
    assigned_to: params.get('assigned_to') || '', page: params.get('page') || '',
  }
  const [search, setSearch] = useState(filters.search)
  const { data, loading, error, reload } = useFetch('/enquiries/', filters)
  const update = (patch) => {
    const next = { ...filters, page: '', ...patch }
    setParams(Object.fromEntries(Object.entries(next).filter(([k, v]) => v || k === 'status')))
  }

  return (
    <>
      <PageHeader title="Enquiries" subtitle="Questions submitted from the website. Assign, follow up and close them." />
      <div className="toolbar">
        <form className="toolbar-search" role="search" onSubmit={(e) => { e.preventDefault(); update({ search }) }}>
          <label className="sr-only" htmlFor="enq-q">Search enquiries</label>
          <input id="enq-q" type="search" placeholder="Customer, vehicle or message…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn btn-outline">Search</button>
        </form>
        <div className="segmented" role="group" aria-label="Filter by status">
          {[{ value: 'OPEN', label: 'Open' }, ...ENQUIRY_STATUSES, { value: '', label: 'All' }].map((s) => (
            <button key={s.value || 'all'} type="button" className={filters.status === s.value ? 'active' : ''}
              aria-pressed={filters.status === s.value} onClick={() => update({ status: s.value })}>{s.label}</button>
          ))}
        </div>
        <label className="sort">Assigned
          <select value={filters.assigned_to} onChange={(e) => update({ assigned_to: e.target.value })}>
            <option value="">Anyone</option><option value="me">Me</option><option value="none">Unassigned</option>
          </select>
        </label>
      </div>
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && data.results.length === 0 && <EmptyState title="No enquiries here">Nothing matches the current filters.</EmptyState>}
      {data && data.results.length > 0 && (
        <div className="card no-pad">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>#</th><th>Customer</th><th>Vehicle</th><th>Message</th><th>Assigned</th><th>Received</th><th>Status</th></tr></thead>
              <tbody>
                {data.results.map((e) => (
                  <tr key={e.id} className={e.status === 'NEW' ? 'row-highlight' : ''}>
                    <td><Link to={`/staff/enquiries/${e.id}`}>#{e.id}</Link></td>
                    <td><Link to={`/staff/enquiries/${e.id}`}><b>{e.customer_detail.full_name}</b></Link><small className="muted block">{e.contact_method_display}</small></td>
                    <td>{e.vehicle_detail?.title || <span className="muted">General</span>}</td>
                    <td className="truncate">{e.message}</td>
                    <td>{e.assigned_to_name || <span className="muted">—</span>}</td>
                    <td>{formatDateTime(e.submitted_at)}</td>
                    <td><StatusBadge value={e.status} label={e.status_display} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {data && <Pagination page={Number(filters.page) || 1} count={data.count} onChange={(p) => update({ page: String(p) })} />}
    </>
  )
}
