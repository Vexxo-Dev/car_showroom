import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CarImage, EmptyState, ErrorState, PageHeader, Pagination, Spinner, StatusBadge } from '../../components/ui'
import { formatMileage, formatPrice, VEHICLE_STATUSES } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

export default function Vehicles() {
  const [params, setParams] = useSearchParams()
  const filters = { q: params.get('q') || '', status: params.get('status') || '', page: params.get('page') || '', sort: params.get('sort') || 'newest' }
  const [q, setQ] = useState(filters.q)
  const { data, loading, error, reload } = useFetch('/vehicles/', filters)

  const update = (patch) => {
    const next = { ...filters, page: '', ...patch }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)))
  }

  return (
    <>
      <PageHeader title="Vehicle inventory" subtitle="Add, update and archive showroom vehicles."
        actions={<Link to="/staff/vehicles/new" className="btn btn-primary">+ Add vehicle</Link>} />

      <div className="toolbar">
        <form onSubmit={(e) => { e.preventDefault(); update({ q }) }} className="toolbar-search" role="search">
          <label className="sr-only" htmlFor="veh-q">Search vehicles</label>
          <input id="veh-q" type="search" placeholder="Search make or model…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-outline">Search</button>
        </form>
        <div className="segmented" role="group" aria-label="Filter by status">
          {[{ value: '', label: 'All' }, ...VEHICLE_STATUSES].map((s) => (
            <button key={s.value} type="button" className={filters.status === s.value ? 'active' : ''}
              aria-pressed={filters.status === s.value} onClick={() => update({ status: s.value })}>{s.label}</button>
          ))}
        </div>
        <label className="sort">Sort
          <select value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
            <option value="newest">Newest</option>
            <option value="price_desc">Price high–low</option>
            <option value="price_asc">Price low–high</option>
            <option value="year_desc">Year (newest)</option>
          </select>
        </label>
      </div>

      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && data.results.length === 0 && (
        <EmptyState title="No vehicles found" action={<Link to="/staff/vehicles/new" className="btn btn-primary">Add a vehicle</Link>}>
          Try another search or status filter.
        </EmptyState>
      )}
      {data && data.results.length > 0 && (
        <div className="card no-pad">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Vehicle</th><th>Price</th><th>Mileage</th><th>Fuel / gearbox</th><th>Status</th><th>Website</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {data.results.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div className="cell-vehicle">
                        <CarImage image={v.images[0]} alt={v.title} className="thumb-sm" />
                        <div><Link to={`/staff/vehicles/${v.id}`}><b>{v.title}</b></Link><small className="muted">#{v.id}{v.color ? ` • ${v.color}` : ''}</small></div>
                      </div>
                    </td>
                    <td>{formatPrice(v.price)}</td>
                    <td>{formatMileage(v.mileage)}</td>
                    <td>{v.fuel_type_display} • {v.transmission_display}</td>
                    <td><StatusBadge value={v.status} label={v.status_display} /></td>
                    <td>{v.is_published && v.status === 'AVAILABLE'
                      ? <Link to={`/cars/${v.id}`} target="_blank" rel="noreferrer">Live ↗</Link>
                      : <span className="muted">{v.is_published ? 'Hidden (status)' : 'Unpublished'}</span>}</td>
                    <td><Link to={`/staff/vehicles/${v.id}`} className="btn btn-ghost btn-sm">Edit</Link></td>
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
