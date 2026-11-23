import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { callsTo, mockApi } from '../../test/mockApi'
import Catalogue from './Catalogue'

const car = (id, make, model, price) => ({
  id, title: `2022 ${make} ${model}`, make, model, year: 2022, price, mileage: 12000,
  fuel_type: 'PETROL', fuel_type_display: 'Petrol', transmission: 'AUTOMATIC', transmission_display: 'Automatic', image: null,
})
const filters = {
  makes: ['Kia', 'Toyota'], fuel_types: [{ value: 'PETROL', label: 'Petrol' }, { value: 'ELECTRIC', label: 'Electric' }],
  transmissions: [{ value: 'MANUAL', label: 'Manual' }, { value: 'AUTOMATIC', label: 'Automatic' }],
  sort_options: [{ value: 'newest', label: 'Newest listings' }, { value: 'price_asc', label: 'Price: low to high' }],
  min_year: 2020, max_year: 2023,
}

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>
}

const renderCatalogue = (url = '/cars') => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes><Route path="/cars" element={<><Catalogue /><LocationProbe /></>} /></Routes>
  </MemoryRouter>,
)

describe('Catalogue', () => {
  it('lists available cars with price and specs', async () => {
    mockApi({
      'GET /api/public/filters/': filters,
      'GET /api/public/vehicles/': { count: 2, results: [car(1, 'Toyota', 'Corolla', '18500.00'), car(2, 'Kia', 'Picanto', '8900.00')] },
    })
    renderCatalogue()
    const cards = await screen.findAllByRole('article')
    expect(cards).toHaveLength(2)
    expect(within(cards[0]).getByText('2022 Toyota Corolla')).toBeInTheDocument()
    expect(within(cards[0]).getByText('$18,500')).toBeInTheDocument()
    expect(screen.getByText('2 vehicles available')).toBeInTheDocument()
  })

  it('puts the search in the URL and sends it to the API', async () => {
    const fetchMock = mockApi({
      'GET /api/public/filters/': filters,
      'GET /api/public/vehicles/': (url) => new Response(JSON.stringify(
        url.searchParams.get('q') === 'kia'
          ? { count: 1, results: [car(2, 'Kia', 'Picanto', '8900.00')] }
          : { count: 2, results: [car(1, 'Toyota', 'Corolla', '18500.00'), car(2, 'Kia', 'Picanto', '8900.00')] },
      ), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    })
    renderCatalogue()
    await screen.findAllByRole('article')
    await userEvent.type(screen.getByRole('searchbox', { name: /search make or model/i }), 'kia')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByText('1 vehicle available')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('?q=kia')
    const last = callsTo(fetchMock, 'GET /api/public/vehicles/').at(-1)[0]
    expect(new URL(last, 'http://localhost').searchParams.get('q')).toBe('kia')
  })

  it('restores filters from a shared link', async () => {
    const fetchMock = mockApi({ 'GET /api/public/filters/': filters, 'GET /api/public/vehicles/': { count: 0, results: [] } })
    renderCatalogue('/cars?fuel_type=ELECTRIC&max_price=30000')
    expect(await screen.findByText('No cars match your search')).toBeInTheDocument()
    const sent = new URL(callsTo(fetchMock, 'GET /api/public/vehicles/')[0][0], 'http://localhost').searchParams
    expect(sent.get('fuel_type')).toBe('ELECTRIC')
    expect(sent.get('max_price')).toBe('30000')
  })
})
