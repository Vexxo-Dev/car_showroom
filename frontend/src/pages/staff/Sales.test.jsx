// File path: frontend/src/pages/staff/Sales.test.jsx
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { callsTo, json, mockApi } from '../../test/mockApi'
import { renderPage, signedIn } from '../../test/renderPage'
import Sales from './Sales'

const routes = {
  ...signedIn(),
  'GET /api/sales/': { count: 0, results: [] },
  'GET /api/sellable-vehicles/': [{ id: 4, title: '2021 BMW 320i', price: '34500.00', status: 'AVAILABLE' }],
  'GET /api/customers/lookup/': [{ id: 8, full_name: 'Mona Adel', email: 'mona@x.com', phone: '' }],
}
const open = async (url = '/staff/sales?new=1') => {
  renderPage(<Sales />, { path: '/staff/sales', url })
  const dialog = within(await screen.findByRole('dialog', { name: 'Record sale' }))
  await dialog.findByLabelText(/^vehicle/i)
  return dialog
}
const complete = async (dialog) => {
  await userEvent.selectOptions(dialog.getByLabelText(/^vehicle/i), '4')
  await dialog.findByRole('option', { name: /Mona Adel/ })
  await userEvent.selectOptions(dialog.getByLabelText('Select customer'), '8')
  const price = dialog.getByLabelText(/final price/i)
  await userEvent.clear(price)
  await userEvent.type(price, '34000')
  await userEvent.click(dialog.getByRole('button', { name: 'Record sale' }))
}

describe('Record sale', () => {
  it('requires a vehicle, a customer and a price', async () => {
    const fetchMock = mockApi(routes)
    const dialog = await open()
    await userEvent.click(dialog.getByRole('button', { name: 'Record sale' }))
    for (const message of ['Select a vehicle.', 'Select a customer.', 'Final price must be greater than zero.']) {
      expect(dialog.getByText(message)).toBeInTheDocument()
    }
    expect(callsTo(fetchMock, 'POST /api/sales/')).toHaveLength(0)
  })

  it('records the sale after confirmation and closes the window', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    const fetchMock = mockApi({ ...routes, 'POST /api/sales/': json(201, { id: 1 }) })
    await complete(await open())
    expect(await screen.findByText(/^Sale recorded/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(JSON.parse(callsTo(fetchMock, 'POST /api/sales/')[0][1].body)).toMatchObject({ vehicle: 4, customer: 8, final_price: '34000' })
  })

  it('sends nothing when the user cancels the confirmation', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false))
    const fetchMock = mockApi(routes)
    await complete(await open())
    expect(callsTo(fetchMock, 'POST /api/sales/')).toHaveLength(0)
  })

  it('keeps the window open when a colleague has just sold the vehicle', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    mockApi({ ...routes, 'POST /api/sales/': json(400, { vehicle: ['This vehicle is not available for sale.'] }) })
    const dialog = await open()
    await complete(dialog)
    expect(await dialog.findByText('This vehicle is not available for sale.')).toBeInTheDocument()
  })
})
