import { useState } from 'react'
import { download } from '../../api/client'
import BarChart from '../../components/BarChart'
import { ErrorState, PageHeader, Spinner, StatCard } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { formatDate, formatPrice, toISODate } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

function preset(kind) {
  const today = new Date()
  const from = new Date(today)
  if (kind === '30') from.setDate(today.getDate() - 29)
  if (kind === '90') from.setDate(today.getDate() - 89)
  if (kind === 'month') from.setDate(1)
  if (kind === 'year') { from.setMonth(0); from.setDate(1) }
  return { from: toISODate(from), to: toISODate(today) }
}

export default function Reports() {
  const toast = useToast()
  const [range, setRange] = useState(preset('90'))
  const [draft, setDraft] = useState(range)
  const { data, loading, error, reload } = useFetch('/reports/sales/', range)

  const apply = (e) => {
    e.preventDefault()
    if (draft.from > draft.to) { toast.error('The end date must be on or after the start date.'); return }
    setRange(draft)
  }
  const choose = (kind) => { const r = preset(kind); setDraft(r); setRange(r) }
  const exportCsv = async () => {
    try { await download('/reports/sales/export/', range, `sales_${range.from}_${range.to}.csv`) } catch (err) { toast.error(err.message) }
  }

  return (
    <>
      <PageHeader title="Sales reports" subtitle="Date-filtered sales summary. Export to CSV for Excel or Google Sheets."
        actions={<button type="button" className="btn btn-outline" onClick={exportCsv} disabled={!data}>Export CSV</button>} />

      <form className="toolbar card" onSubmit={apply}>
        <div className="segmented" role="group" aria-label="Quick ranges">
          <button type="button" onClick={() => choose('month')}>This month</button>
          <button type="button" onClick={() => choose('30')}>Last 30 days</button>
          <button type="button" onClick={() => choose('90')}>Last 90 days</button>
          <button type="button" onClick={() => choose('year')}>This year</button>
        </div>
        <label className="inline-field">From <input type="date" value={draft.from} max={draft.to} onChange={(e) => setDraft({ ...draft, from: e.target.value })} required /></label>
        <label className="inline-field">To <input type="date" value={draft.to} min={draft.from} onChange={(e) => setDraft({ ...draft, to: e.target.value })} required /></label>
        <button className="btn btn-primary">Apply</button>
      </form>

      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && (
        <>
          <p className="muted">Showing {formatDate(data.from)} – {formatDate(data.to)}</p>
          <div className="stats">
            <StatCard label="Vehicles sold" value={data.total_sales} tone="blue" />
            <StatCard label="Total revenue" value={formatPrice(data.total_revenue)} tone="green" />
            <StatCard label="Average sale price" value={formatPrice(data.average_price)} tone="violet" />
          </div>
          <div className="grid-dash">
            <section className="card">
              <h2>Revenue by month</h2>
              <BarChart data={data.by_month.map((m) => ({ ...m, label: m.month }))} />
            </section>
            <section className="card">
              <h2>By make</h2>
              {data.by_make.length === 0 ? <p className="muted">No sales in this period.</p> : (
                <table className="table compact">
                  <thead><tr><th>Make</th><th className="num">Sold</th><th className="num">Revenue</th></tr></thead>
                  <tbody>{data.by_make.map((r) => <tr key={r.make}><td>{r.make}</td><td className="num">{r.count}</td><td className="num">{formatPrice(r.revenue)}</td></tr>)}</tbody>
                </table>
              )}
              <h2 className="mt">By staff member</h2>
              {data.by_staff.length === 0 ? <p className="muted">—</p> : (
                <table className="table compact">
                  <thead><tr><th>Staff</th><th className="num">Sold</th><th className="num">Revenue</th></tr></thead>
                  <tbody>{data.by_staff.map((r) => <tr key={r.staff}><td>{r.staff}</td><td className="num">{r.count}</td><td className="num">{formatPrice(r.revenue)}</td></tr>)}</tbody>
                </table>
              )}
            </section>
            <section className="card span-2">
              <h2>Sales in period</h2>
              {data.sales.length === 0 ? <p className="muted">No sales in this period.</p> : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>#</th><th>Date</th><th>Vehicle</th><th>Customer</th><th>Staff</th><th className="num">Price</th></tr></thead>
                    <tbody>
                      {data.sales.map((s) => (
                        <tr key={s.id}><td>#{s.id}</td><td>{formatDate(s.sale_date)}</td><td>{s.vehicle_title}</td><td>{s.customer_name}</td><td>{s.staff_name}</td><td className="num">{formatPrice(s.final_price)}</td></tr>
                      ))}
                    </tbody>
                    <tfoot><tr><td colSpan={5}><b>Total</b></td><td className="num"><b>{formatPrice(data.total_revenue)}</b></td></tr></tfoot>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </>
  )
}
