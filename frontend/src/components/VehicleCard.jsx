import { Link } from 'react-router-dom'
import { formatMileage, formatPrice } from '../utils/format'
import { CarImage } from './ui'

export default function VehicleCard({ vehicle }) {
  return (
    <article className="car-card">
      <Link to={`/cars/${vehicle.id}`} className="car-card-media" tabIndex={-1} aria-hidden="true">
        <CarImage image={vehicle.image} alt={vehicle.title} />
      </Link>
      <div className="car-card-body">
        <h3><Link to={`/cars/${vehicle.id}`}>{vehicle.title}</Link></h3>
        <ul className="specs-inline" aria-label="Key specifications">
          <li>{formatMileage(vehicle.mileage)}</li>
          <li>{vehicle.fuel_type_display}</li>
          <li>{vehicle.transmission_display}</li>
        </ul>
        <div className="car-card-foot">
          <strong className="price">{formatPrice(vehicle.price)}</strong>
          <Link to={`/cars/${vehicle.id}`} className="btn btn-sm btn-outline">View details</Link>
        </div>
      </div>
    </article>
  )
}
