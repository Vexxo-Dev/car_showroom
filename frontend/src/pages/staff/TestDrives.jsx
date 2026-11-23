import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorState, PageHeader, Pagination, Spinner, StatusBadge } from '../../components/ui'
import { formatDateTime, TEST_DRIVE_STATUSES } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

export default function TestDrives() {
  const [params, setParams] = useSearchParams()
  const filters = { request_status: params.get('request_status') ?? 'PENDING', page: params.get('page') || '' }
  const { data, loading, error, reload } = useFetch('/test-drives/', filters)
  const update = (patch) => setParams(Object.fromEntries(Object.entries({ ...filters, page: '', ...patch })
    .filter(([k, v]) => v || k === 'request_status')))

  return (
    <>
      <PageHeader title="Test-drive requests" subtitle="Requests stay pending until a staff member confirms the date and time." />
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Filter by status">
          {[...TEST_DRIVE_STATUSES, { value: '', label: 'All' }].map((s) => (
            <button key={s.value || 'all'} type="button" className={filters.request_status === s.value ? 'active' : ''}
              aria-pressed={filters.request_status === s.value} onClick={() => update({ request_status: s.value })}>{s.label}</button>
          ))}
        </div>
      </div>
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && data.results.length === 0 && <EmptyState title="No test-drive requests">Nothing matches this filter.</EmptyState>}
      {data && data.results.length > 0 && (
        <div className="card no-pad">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>#</th><th>Customer</th><th>Vehicle</th><th>Requested time</th><th>Confirmed time</th><th>Handled by</th><th>Status</th></tr></thead>
              <tbody>
                {data.results.map((t) => (
                  <tr key={t.id}>
                    <td><Link to={`/staff/test-drives/${t.id}`}>#{t.id}</Link></td>
                    <td><Link to={`/staff/test-drives/${t.id}`}><b>{t.customer_detail.full_name}</b></Link><small className="muted block">{t.contact_method_display}</small></td>
                    <td>{t.vehicle_detail?.title}</td>
                    <td>{formatDateTime(t.preferred_datetime)}</td>
                    <td>{formatDateTime(t.confirmed_datetime)}</td>
                    <td>{t.assigned_to_name || <span className="muted">—</span>}</td>
                    <td><StatusBadge value={t.request_status} label={t.request_status_display} /></td>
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
