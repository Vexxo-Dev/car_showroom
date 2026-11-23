import { Link } from 'react-router-dom'
import BarChart from '../../components/BarChart'
import { EmptyState, ErrorState, PageHeader, Spinner, StatCard, StatusBadge } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { formatDateTime, formatNumber, formatPrice, PERMS } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

const monthLabel = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' })

export default function Dashboard() {
  const { user, can } = useAuth()
  const { data, loading, error, reload } = useFetch('/reports/dashboard/')

  if (loading && !data) return <Spinner />
  if (error) return <ErrorState error={error} onRetry={reload} />
  const c = data.counts

  return (
    <>
      <PageHeader title={`Welcome back, ${user.first_name || user.username}`} subtitle="Here's what's happening in the showroom today."
        actions={<>
          {can(PERMS.VEHICLES) && <Link to="/staff/vehicles/new" className="btn btn-primary">+ Add vehicle</Link>}
          {can(PERMS.SALES) && <Link to="/staff/sales?new=1" className="btn btn-outline">Record sale</Link>}
        </>} />

      <div className="stats">
        <StatCard label="Available vehicles" value={formatNumber(c.available_vehicles)} tone="green"
          hint={`${c.reserved_vehicles} reserved • ${c.total_vehicles} total`} />
        <StatCard label="Open enquiries" value={formatNumber(c.open_enquiries)} tone="blue" hint={`${c.new_enquiries} new`} />
        <StatCard label="Pending test drives" value={formatNumber(c.pending_test_drives)} tone="amber" hint="Awaiting confirmation" />
        <StatCard label="Sales this month" value={formatPrice(data.this_month.total_revenue)} tone="violet"
          hint={`${data.this_month.total_sales} vehicle(s) sold`} />
      </div>

      <div className="grid-dash">
        <section className="card">
          <div className="card-head">
            <h2>Sales revenue — last 6 months</h2>
            <Link to="/staff/reports" className="link-arrow">Reports →</Link>
          </div>
          <BarChart data={data.sales_trend.map((m) => ({ ...m, label: monthLabel(m.month) }))} />
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Upcoming test drives</h2>
            <Link to="/staff/test-drives" className="link-arrow">All →</Link>
          </div>
          {data.upcoming_test_drives.length === 0 ? <EmptyState title="No upcoming test drives" /> : (
            <ul className="list">
              {data.upcoming_test_drives.map((t) => (
                <li key={t.id}>
                  <Link to={`/staff/test-drives/${t.id}`}>
                    <b>{t.customer}</b><span className="muted">{t.vehicle}</span>
                  </Link>
                  <div className="list-meta">
                    <span>{formatDateTime(t.when)}</span>
                    <StatusBadge value={t.request_status} label={t.request_status_display} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card span-2">
          <div className="card-head">
            <h2>Latest enquiries</h2>
            <Link to="/staff/enquiries" className="link-arrow">All enquiries →</Link>
          </div>
          {data.recent_enquiries.length === 0 ? <EmptyState title="No enquiries yet" /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Customer</th><th>Vehicle</th><th>Received</th><th>Status</th></tr></thead>
                <tbody>
                  {data.recent_enquiries.map((e) => (
                    <tr key={e.id}>
                      <td><Link to={`/staff/enquiries/${e.id}`}>{e.customer}</Link></td>
                      <td>{e.vehicle || <span className="muted">General</span>}</td>
                      <td>{formatDateTime(e.submitted_at)}</td>
                      <td><StatusBadge value={e.status} label={e.status_display} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
