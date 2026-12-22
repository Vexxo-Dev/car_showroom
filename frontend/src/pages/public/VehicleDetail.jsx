import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { EnquiryForm, TestDriveForm } from '../../components/ContactForms'
import { CarImage, EmptyState, ErrorState, Spinner, StatusBadge } from '../../components/ui'
import { formatMileage, formatPrice } from '../../utils/format'
import { useFetch } from '../../utils/useFetch'

export default function VehicleDetail() {
  const { id } = useParams()
  const { data: car, loading, error, reload } = useFetch(`/public/vehicles/${id}/`, null, { auth: false })
  const [active, setActive] = useState(0)
  const [tab, setTab] = useState('enquiry')

  if (loading) return <div className="container section"><Spinner /></div>
  if (error?.status === 404) {
    return (
      <div className="container section">
        <EmptyState title="This car is no longer available"
          action={<Link to="/cars" className="btn btn-primary">Browse available cars</Link>}>
          It may have been sold or removed from our listings.
        </EmptyState>
      </div>
    )
  }
  if (error) return <div className="container section"><ErrorState error={error} onRetry={reload} /></div>

  const images = car.images || []
  const current = images[active] || null
  const specs = [
    ['Make', car.make], ['Model', car.model], ['Year', car.year], ['Mileage', formatMileage(car.mileage)],
    ['Fuel type', car.fuel_type_display], ['Transmission', car.transmission_display], ['Colour', car.color || '—'],
  ]

  return (
    <div className="container section detail">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link> / <Link to="/cars">Cars</Link> / <span aria-current="page">{car.title}</span>
      </nav>
      <div className="detail-layout">
        <div className="detail-main">
          <div className="gallery">
            <div className="gallery-main"><CarImage image={current} alt={car.title} /></div>
            {images.length > 1 && (
              <div className="thumbs" role="group" aria-label="Photos">
                {images.map((img, i) => (
                  <button type="button" key={img.id} className={`thumb ${i === active ? 'active' : ''}`}
                    onClick={() => setActive(i)} aria-label={`Show photo ${i + 1}`} aria-pressed={i === active}>
                    <img src={img.url} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="detail-title">
            <div>
              <h1>{car.title}</h1>
              <StatusBadge value={car.status} label={car.status_display} />
            </div>
            <strong className="price price-lg">{formatPrice(car.price)}</strong>
          </div>

          <h2>Specifications</h2>
          <dl className="spec-grid">
            {specs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>

          <h2>Description</h2>
          <p className="description">{car.description || 'Contact us for more details about this vehicle.'}</p>
        </div>

        <aside className="detail-side">
          <div className="card sticky">
            <div className="tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'enquiry'} className={tab === 'enquiry' ? 'active' : ''}
                onClick={() => setTab('enquiry')}>Send enquiry</button>
              <button type="button" role="tab" aria-selected={tab === 'test'} className={tab === 'test' ? 'active' : ''}
                onClick={() => setTab('test')}>Book test drive</button>
            </div>
            <div role="tabpanel">
              {tab === 'enquiry'
                ? <EnquiryForm key="e" vehicleId={car.id} vehicleTitle={car.title} />
                : <TestDriveForm key="t" vehicleId={car.id} />}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
