// File path: frontend/src/pages/staff/VehicleForm.test.jsx
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { callsTo, json, mockApi } from '../../test/mockApi'
import { renderPage, signedIn } from '../../test/renderPage'
import VehicleForm from './VehicleForm'

const saved = {
  id: 9, title: '2023 Skoda Octavia', make: 'Skoda', model: 'Octavia', year: 2023, price: '23900.00', mileage: 0,
  fuel_type: 'PETROL', transmission: 'AUTOMATIC', color: '', description: '', status: 'AVAILABLE', status_display: 'Available',
  is_published: true, images: [], updated_at: '2026-12-01T10:00:00Z',
}
const openNew = () => renderPage(<VehicleForm />, { path: '/staff/vehicles/new', others: { '/staff/vehicles/:id': <p>Saved vehicle page</p> } })
const openExisting = () => renderPage(<VehicleForm />, { path: '/staff/vehicles/:id', url: '/staff/vehicles/9' })
const fill = async (label, value) => {
  const input = screen.getByLabelText(label)
  await userEvent.clear(input)
  await userEvent.type(input, value)
}

describe('VehicleForm', () => {
  it('blocks invalid values before calling the server', async () => {
    const fetchMock = mockApi(signedIn())
    openNew()
    await fill(/^year/i, '1800')
    await fill(/^mileage/i, '-5')
    await userEvent.click(screen.getByRole('button', { name: 'Add vehicle' }))
    for (const message of ['Make is required.', 'Model is required.', 'Price must be greater than zero.', /^Year must be between/, /^Mileage must be/]) {
      expect(screen.getByText(message)).toBeInTheDocument()
    }
    expect(callsTo(fetchMock, 'POST /api/vehicles/')).toHaveLength(0)
  })

  it('creates a vehicle and opens its page', async () => {
    const fetchMock = mockApi({ ...signedIn(), 'POST /api/vehicles/': json(201, saved) })
    openNew()
    await fill(/^make/i, 'Skoda')
    await fill(/^model/i, 'Octavia')
    await fill(/^year/i, '2023')
    await fill(/^price/i, '23900')
    await userEvent.click(screen.getByRole('button', { name: 'Add vehicle' }))
    expect(await screen.findByText('Saved vehicle page')).toBeInTheDocument()
    expect(JSON.parse(callsTo(fetchMock, 'POST /api/vehicles/')[0][1].body))
      .toMatchObject({ make: 'Skoda', model: 'Octavia', year: 2023, price: '23900', status: 'AVAILABLE' })
  })

  it('locks the status of a sold vehicle', async () => {
    mockApi({ ...signedIn(), 'GET /api/vehicles/9/': { ...saved, status: 'SOLD', status_display: 'Sold' } })
    openExisting()
    expect(await screen.findByLabelText(/availability status/i)).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
  })

  it('archives only after confirmation, then offers restore', async () => {
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
    vi.stubGlobal('confirm', confirm)
    const fetchMock = mockApi({
      ...signedIn(), 'GET /api/vehicles/9/': saved,
      'POST /api/vehicles/9/archive/': { ...saved, status: 'ARCHIVED', status_display: 'Archived' },
    })
    openExisting()
    await userEvent.click(await screen.findByRole('button', { name: 'Archive' }))
    expect(callsTo(fetchMock, 'POST /api/vehicles/9/archive/')).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Archive' }))
    expect(await screen.findByRole('button', { name: 'Restore' })).toBeInTheDocument()
  })
})
