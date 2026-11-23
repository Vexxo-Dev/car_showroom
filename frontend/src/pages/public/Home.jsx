import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import VehicleCard from '../../components/VehicleCard'
import { ErrorState, Spinner } from '../../components/ui'
import { useFetch } from '../../utils/useFetch'
import { buildQuery } from '../../api/client'
import { FUEL_TYPES } from '../../utils/format'

export default function Home() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [fuel, setFuel] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const { data, loading, error, reload } = useFetch('/public/vehicles/', { sort: 'newest' }, { auth: false })
  const filters = useFetch('/public/filters/', null, { auth: false })

  const onSearch = (e) => {
    e.preventDefault()
    navigate(`/cars${buildQuery({ q, fuel_type: fuel, max_price: maxPrice })}`)
  }

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">Car showroom • New & quality used</p>
            <h1>Find the car that fits your life.</h1>
            <p className="lead">Browse our available stock, compare specifications and book a test drive online in under a minute.</p>
            <form className="hero-search" onSubmit={onSearch} role="search">
              <label className="sr-only" htmlFor="hero-q">Make or model</label>
              <input id="hero-q" placeholder="Make or model, e.g. Toyota" value={q} onChange={(e) => setQ(e.target.value)} />
              <label className="sr-only" htmlFor="hero-fuel">Fuel type</label>
              <select id="hero-fuel" value={fuel} onChange={(e) => setFuel(e.target.value)}>
                <option value="">Any fuel</option>
                {FUEL_TYPES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
              <label className="sr-only" htmlFor="hero-max">Maximum price</label>
              <select id="hero-max" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}>
                <option value="">Any price</option>
                {[10000, 20000, 30000, 50000, 75000].map((p) => <option key={p} value={p}>Up to ${p.toLocaleString()}</option>)}
              </select>
              <button className="btn btn-primary">Search cars</button>
            </form>
            <ul className="hero-stats">
              <li><b>{data?.count ?? '—'}</b><span>cars available</span></li>
              <li><b>{filters.data?.makes?.length ?? '—'}</b><span>brands</span></li>
              <li><b>7 days</b><span>a week support</span></li>
            </ul>
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <h2>Latest arrivals</h2>
          <Link to="/cars" className="link-arrow">View all cars →</Link>
        </div>
        {loading && <Spinner />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && (
          <div className="car-grid">
            {data.results.slice(0, 6).map((v) => <VehicleCard key={v.id} vehicle={v} />)}
          </div>
        )}
      </section>

      {filters.data?.makes?.length > 0 && (
        <section className="section container">
          <h2>Shop by brand</h2>
          <div className="chips">
            {filters.data.makes.map((m) => <Link key={m} to={`/cars?make=${encodeURIComponent(m)}`} className="chip">{m}</Link>)}
          </div>
        </section>
      )}

      <section className="section section-alt">
        <div className="container features">
          <div><span className="feature-icon" aria-hidden="true">✓</span><h3>Inspected vehicles</h3><p>Every listed car is checked by our team and comes with a clear description.</p></div>
          <div><span className="feature-icon" aria-hidden="true">◷</span><h3>Easy test drives</h3><p>Pick a date and time online. We confirm by your preferred contact method.</p></div>
          <div><span className="feature-icon" aria-hidden="true">$</span><h3>Transparent pricing</h3><p>Prices shown are the asking prices — no hidden fees on the listing.</p></div>
        </div>
      </section>
    </>
  )
}
