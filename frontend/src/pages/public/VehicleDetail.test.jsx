// File path: frontend/src/pages/public/VehicleDetail.test.jsx
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { json, mockApi } from '../../test/mockApi'
import { renderPage } from '../../test/renderPage'
import VehicleDetail from './VehicleDetail'

const car = {
  id: 5, title: '2022 Tesla Model 3', make: 'Tesla', model: 'Model 3', year: 2022, price: '38900.00', mileage: 21000,
  fuel_type_display: 'Electric', transmission_display: 'Automatic', color: '', description: '', status: 'AVAILABLE',
  status_display: 'Available',
  images: [{ id: 1, url: '/a.jpg', alt_text: 'Side view' }, { id: 2, url: '/b.jpg', alt_text: 'Night view' }],
}
const open = () => renderPage(<VehicleDetail />, { path: '/cars/:id', url: '/cars/5' })

describe('VehicleDetail', () => {
  it('shows the specifications and switches photos', async () => {
    mockApi({ 'GET /api/public/vehicles/5/': car })
    open()
    expect(await screen.findByRole('heading', { level: 1, name: car.title })).toBeInTheDocument()
    expect(screen.getByText('$38,900')).toBeInTheDocument()
    expect(screen.getByText('21,000 km')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Side view' })).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Show photo 2'))
    expect(screen.getByRole('img', { name: 'Night view' })).toBeInTheDocument()
  })

  it('explains when the car was sold or removed', async () => {
    mockApi({ 'GET /api/public/vehicles/5/': json(404, { detail: 'Not found.' }) })
    open()
    expect(await screen.findByText('This car is no longer available')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse available cars' })).toHaveAttribute('href', '/cars')
  })

  it('offers a retry when the server fails', async () => {
    let calls = 0
    mockApi({ 'GET /api/public/vehicles/5/': () => (++calls === 1 ? json(500, { detail: 'Server problem.' }) : json(200, car)) })
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('Server problem.')
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('heading', { level: 1, name: car.title })).toBeInTheDocument()
  })
})
