// File path: frontend/src/pages/staff/Reports.test.jsx
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { callsTo, json, mockApi } from '../../test/mockApi'
import { renderPage, signedIn } from '../../test/renderPage'
import Reports from './Reports'

const report = (url) => json(200, {
  from: url.searchParams.get('from'), to: url.searchParams.get('to'), total_sales: 2, total_revenue: '40000.00', average_price: '20000.00',
  by_make: [{ make: 'Kia', count: 2, revenue: '40000.00' }], by_month: [{ month: '2026-12', count: 2, revenue: '40000.00' }],
  by_staff: [{ staff: 'Hany Mostafa', count: 2, revenue: '40000.00' }], sales: [],
})
const open = () => {
  const fetchMock = mockApi({ ...signedIn(), 'GET /api/reports/sales/': report })
  renderPage(<Reports />, { path: '/staff/reports' })
  return fetchMock
}

describe('Reports', () => {
  it('shows the totals returned by the server', async () => {
    open()
    expect(await screen.findByText('$20,000')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'Kia 2 $40,000' })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'Hany Mostafa 2 $40,000' })).toBeInTheDocument()
  })

  it('requests the chosen period', async () => {
    const fetchMock = open()
    await screen.findByText('$20,000')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-01-31' } })
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Showing 01 Jan 2026 – 31 Jan 2026')).toBeInTheDocument()
    expect(callsTo(fetchMock, 'GET /api/reports/sales/').at(-1)[0]).toContain('from=2026-01-01&to=2026-01-31')
  })

  it('refuses a period that ends before it starts', async () => {
    const fetchMock = open()
    await screen.findByText('$20,000')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-02-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-01-01' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Apply' }).closest('form'))
    expect(await screen.findByText('The end date must be on or after the start date.')).toBeInTheDocument()
    expect(callsTo(fetchMock, 'GET /api/reports/sales/')).toHaveLength(1)
  })
})
