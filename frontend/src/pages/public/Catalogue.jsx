import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import VehicleCard from '../../components/VehicleCard'
import { EmptyState, ErrorState, Pagination, Spinner } from '../../components/ui'
import { useFetch } from '../../utils/useFetch'

const FILTER_KEYS = ['q', 'make', 'min_price', 'max_price', 'year', 'fuel_type', 'transmission', 'sort', 'page']

export default function Catalogue() {
  const [params, setParams] = useSearchParams()
  const current = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']))
  const page = Number(current.page) || 1
  const [draft, setDraft] = useState(current)
  const [showFilters, setShowFilters] = useState(false)

  // Keep the form in sync when the URL changes (back/forward, links).
  const paramsKey = params.toString()
  useEffect(() => {
    setDraft(Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || ''])))
  }, [paramsKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data, loading, error, reload } = useFetch('/public/vehicles/', current, { auth: false })
  const options = useFetch('/public/filters/', null, { auth: false }).data

  const apply = (next) => {
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '' && v !== null))
    setParams(clean)
  }
  const onSubmit = (e) => {
    e.preventDefault()
    apply({ ...draft, page: '' })
    setShowFilters(false)
  }
  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }))
  const setAndApply = (key) => (e) => apply({ ...current, [key]: e.target.value, page: '' })
  const reset = () => { setParams({}); setShowFilters(false) }
  const activeCount = FILTER_KEYS.filter((k) => !['sort', 'page', 'q'].includes(k) && current[k]).length

  const years = []
  if (options?.min_year) for (let y = options.max_year; y >= options.min_year; y -= 1) years.push(y)

  return (
    <div className="container catalogue">
      <div className="catalogue-head">
        <div>
          <h1>Browse cars</h1>
          <p className="muted">{data ? `${data.count} vehicle${data.count === 1 ? '' : 's'} available` : 'Loading stock…'}</p>
        </div>
        <form className="search-bar" role="search" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="cat-q">Search make or model</label>
          <input id="cat-q" type="search" placeholder="Search make or model…" value={draft.q} onChange={set('q')} />
          <button className="btn btn-primary">Search</button>
        </form>
      </div>

      <div className="catalogue-layout">
        <aside className={`filters ${showFilters ? 'open' : ''}`} aria-label="Filters">
          <form onSubmit={onSubmit} className="stack">
            <div className="filters-head">
              <h2>Filters</h2>
              <button type="button" className="btn-link" onClick={reset}>Clear all</button>
            </div>
            <label>Make
              <select value={draft.make} onChange={set('make')}>
                <option value="">All makes</option>
                {options?.makes.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <fieldset className="range">
              <legend>Price (USD)</legend>
              <label className="sr-only" htmlFor="min_price">Minimum price</label>
              <input id="min_price" type="number" min="0" step="500" inputMode="numeric" placeholder="Min" value={draft.min_price} onChange={set('min_price')} />
              <span aria-hidden="true">–</span>
              <label className="sr-only" htmlFor="max_price">Maximum price</label>
              <input id="max_price" type="number" min="0" step="500" inputMode="numeric" placeholder="Max" value={draft.max_price} onChange={set('max_price')} />
            </fieldset>
            <label>Year
              <select value={draft.year} onChange={set('year')}>
                <option value="">Any year</option>
                {years.map((y) => <option key={y}>{y}</option>)}
              </select>
            </label>
            <label>Fuel type
              <select value={draft.fuel_type} onChange={set('fuel_type')}>
                <option value="">Any fuel</option>
                {options?.fuel_types.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </label>
            <label>Transmission
              <select value={draft.transmission} onChange={set('transmission')}>
                <option value="">Any transmission</option>
                {options?.transmissions.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <button className="btn btn-primary btn-block">Apply filters</button>
          </form>
        </aside>

        <section className="results" aria-live="polite" aria-busy={loading}>
          <div className="results-bar">
            <button type="button" className="btn btn-outline btn-sm filters-toggle" onClick={() => setShowFilters((s) => !s)}
              aria-expanded={showFilters}>
              Filters{activeCount ? ` (${activeCount})` : ''}
            </button>
            <label className="sort">Sort by
              <select value={current.sort || 'newest'} onChange={setAndApply('sort')}>
                {(options?.sort_options || [{ value: 'newest', label: 'Newest listings' }]).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
          </div>
          {error && <ErrorState error={error} onRetry={reload} />}
          {loading && !data && <Spinner label="Loading cars…" />}
          {data && data.results.length === 0 && (
            <EmptyState title="No cars match your search"
              action={<button type="button" className="btn btn-outline" onClick={reset}>Clear filters</button>}>
              Try widening the price range or removing some filters.
            </EmptyState>
          )}
          {data && data.results.length > 0 && (
            <div className={`car-grid ${loading ? 'is-loading' : ''}`}>
              {data.results.map((v) => <VehicleCard key={v.id} vehicle={v} />)}
            </div>
          )}
          {data && <Pagination page={page} count={data.count} onChange={(p) => apply({ ...current, page: String(p) })} />}
        </section>
      </div>
    </div>
  )
}
