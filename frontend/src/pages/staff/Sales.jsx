import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import CustomerPicker from '../../components/CustomerPicker'
import { Alert, EmptyState, ErrorState, Field, Modal, PageHeader, Pagination, Spinner } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { formatDate, formatPrice, toISODate } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

export default function Sales() {
  const [params, setParams] = useSearchParams()
  const filters = { search: params.get('search') || '', page: params.get('page') || '' }
  const [search, setSearch] = useState(filters.search)
  const { data, loading, error, reload } = useFetch('/sales/', filters)
  const showForm = params.get('new') === '1'
  const prefill = { vehicle: params.get('vehicle'), customer: params.get('customer'), enquiry: params.get('enquiry') }

  const update = (patch) => setParams(Object.fromEntries(Object.entries({ ...filters, page: '', ...patch }).filter(([, v]) => v)))
  const closeForm = () => setParams(Object.fromEntries(Object.entries(filters).filter(([, v]) => v)))

  return (
    <>
      <PageHeader title="Sales" subtitle="Recording a sale marks the vehicle as sold and removes it from the website."
        actions={<button type="button" className="btn btn-primary" onClick={() => setParams({ new: '1' })}>+ Record sale</button>} />
      <div className="toolbar">
        <form className="toolbar-search" role="search" onSubmit={(e) => { e.preventDefault(); update({ search }) }}>
          <label className="sr-only" htmlFor="sale-q">Search sales</label>
          <input id="sale-q" type="search" placeholder="Customer or vehicle…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn btn-outline">Search</button>
        </form>
      </div>
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Spinner />}
      {data && data.results.length === 0 && <EmptyState title="No sales recorded" />}
      {data && data.results.length > 0 && (
        <div className="card no-pad">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>#</th><th>Date</th><th>Vehicle</th><th>Customer</th><th>Sold by</th><th className="num">Final price</th></tr></thead>
              <tbody>
                {data.results.map((s) => (
                  <tr key={s.id}>
                    <td>#{s.id}</td>
                    <td>{formatDate(s.sale_date)}</td>
                    <td>{s.vehicle_title}</td>
                    <td><Link to={`/staff/customers/${s.customer}`}>{s.customer_name}</Link></td>
                    <td>{s.staff_name}</td>
                    <td className="num"><b>{formatPrice(s.final_price)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {data && <Pagination page={Number(filters.page) || 1} count={data.count} onChange={(p) => update({ page: String(p) })} />}
      {showForm && <RecordSaleModal prefill={prefill} onClose={closeForm} onSaved={() => { closeForm(); reload() }} />}
    </>
  )
}

function RecordSaleModal({ prefill, onClose, onSaved }) {
  const toast = useToast()
  const vehicles = useFetch('/sellable-vehicles/').data
  const [values, setValues] = useState({
    vehicle: prefill.vehicle ? Number(prefill.vehicle) : '', customer: prefill.customer ? Number(prefill.customer) : null,
    final_price: '', sale_date: toISODate(new Date()), notes: '', enquiry: prefill.enquiry ? Number(prefill.enquiry) : null,
  })
  const [customerLabel, setCustomerLabel] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (prefill.customer) api.get(`/customers/${prefill.customer}/`).then((c) => setCustomerLabel(c.full_name)).catch(() => {})
  }, [prefill.customer])

  // Default the final price to the listed price of the chosen vehicle.
  useEffect(() => {
    const v = vehicles?.find((x) => x.id === values.vehicle)
    if (v && !values.final_price) setValues((s) => ({ ...s, final_price: v.price }))
  }, [vehicles, values.vehicle]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!values.vehicle) errs.vehicle = 'Select a vehicle.'
    if (!values.customer) errs.customer = 'Select a customer.'
    if (!(Number(values.final_price) > 0)) errs.final_price = 'Final price must be greater than zero.'
    if (!values.sale_date) errs.sale_date = 'Sale date is required.'
    else if (values.sale_date > toISODate(new Date())) errs.sale_date = 'Sale date cannot be in the future.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const vehicle = vehicles.find((v) => v.id === values.vehicle)
    if (!window.confirm(`Record the sale of ${vehicle?.title} for ${formatPrice(values.final_price)}? The vehicle will be marked as sold.`)) return
    setSaving(true)
    setFormError('')
    try {
      await api.post('/sales/', values)
      toast.success('Sale recorded. The vehicle is now marked as sold.')
      onSaved()
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors)
      setFormError(err.message)
    } finally { setSaving(false) }
  }

  return (
    <Modal title="Record sale" onClose={onClose} wide>
      {!vehicles ? <Spinner /> : (
        <form className="stack" onSubmit={onSubmit} noValidate>
          <Alert type="error">{formError}</Alert>
          {vehicles.length === 0 && <Alert type="info">There are no available or reserved vehicles to sell.</Alert>}
          <Field label="Vehicle" required error={errors.vehicle}>
            {(p) => <select {...p} value={values.vehicle} onChange={(e) => setValues({ ...values, vehicle: Number(e.target.value) || '', final_price: '' })}>
              <option value="">Select a vehicle…</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.title} — {formatPrice(v.price)}{v.status === 'RESERVED' ? ' (reserved)' : ''}</option>)}
            </select>}
          </Field>
          <Field label="Customer" required error={errors.customer}
            hint={<>Not in the list? <Link to="/staff/customers">Create the customer</Link> first.</>}>
            {(p) => <CustomerPicker id={p.id} invalid={Boolean(errors.customer)} value={values.customer} initialLabel={customerLabel}
              onChange={(id) => setValues({ ...values, customer: id, enquiry: null })} />}
          </Field>
          <div className="grid-2">
            <Field label="Final price (USD)" required error={errors.final_price}>
              {(p) => <input {...p} type="number" min="1" step="0.01" value={values.final_price} onChange={(e) => setValues({ ...values, final_price: e.target.value })} />}
            </Field>
            <Field label="Sale date" required error={errors.sale_date}>
              {(p) => <input {...p} type="date" max={toISODate(new Date())} value={values.sale_date} onChange={(e) => setValues({ ...values, sale_date: e.target.value })} />}
            </Field>
          </div>
          <Field label="Notes" error={errors.notes}>{(p) => <textarea {...p} rows={2} value={values.notes} onChange={(e) => setValues({ ...values, notes: e.target.value })} />}</Field>
          {errors.enquiry && <Alert type="error">{errors.enquiry}</Alert>}
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={saving || vehicles.length === 0}>{saving ? 'Recording…' : 'Record sale'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
