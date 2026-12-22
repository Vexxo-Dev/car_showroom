// File path: frontend/src/pages/staff/EnquiryDetail.test.jsx
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { callsTo, mockApi } from '../../test/mockApi'
import { adminUser, renderPage, signedIn } from '../../test/renderPage'
import EnquiryDetail from './EnquiryDetail'

const enquiry = {
  id: 3, customer: 8, vehicle: null, vehicle_detail: null, status: 'NEW', status_display: 'New', assigned_to: null, staff_notes: '',
  message: 'Is it available?', contact_method_display: 'Email', submitted_at: '2026-12-01T10:00:00Z',
  customer_detail: { id: 8, full_name: 'M. Adel', email: 'mona@x.com', phone: '', preferred_contact: 'EMAIL' },
  suggested_customer_detail: { id: 2, full_name: 'Mona Adel', email: 'mona@x.com', phone: '', preferred_contact: 'EMAIL' },
}
const open = (user, extra = {}) => {
  const fetchMock = mockApi({ ...signedIn(user), 'GET /api/enquiries/3/': enquiry, 'GET /api/staff-options/': [{ id: 1, full_name: 'Amira Nabil' }], ...extra })
  renderPage(<EnquiryDetail />, { path: '/staff/enquiries/:id', url: '/staff/enquiries/3' })
  return fetchMock
}

describe('EnquiryDetail', () => {
  it('saves the assignment and the internal notes', async () => {
    const fetchMock = open(adminUser, { 'PATCH /api/enquiries/3/': { ...enquiry, assigned_to: 1, status: 'IN_PROGRESS', status_display: 'In progress' } })
    await screen.findByRole('option', { name: 'Amira Nabil' })
    await userEvent.selectOptions(screen.getByLabelText('Assigned to'), '1')
    await userEvent.type(screen.getByLabelText('Internal notes'), 'Call back')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Enquiry updated.')).toBeInTheDocument()
    const body = JSON.parse(callsTo(fetchMock, 'PATCH /api/enquiries/3/')[0][1].body)
    expect(body).toEqual({ status: 'NEW', assigned_to: 1, staff_notes: 'Call back' })
  })

  it('links the suggested customer on request', async () => {
    open(adminUser, { 'POST /api/enquiries/3/link-customer/': { ...enquiry, customer: 2, customer_detail: enquiry.suggested_customer_detail, suggested_customer_detail: null } })
    await userEvent.click(await screen.findByRole('button', { name: /same person/i }))
    expect(await screen.findByText('Linked to Mona Adel.')).toBeInTheDocument()
    expect(screen.queryByText('Possible existing customer')).not.toBeInTheDocument()
  })

  it('hides customer actions from staff without the customer permission', async () => {
    open({ ...adminUser, role: 'Receptionist', permissions: ['enquiries.manage'] })
    expect(await screen.findByText(/ask a colleague with customer permissions/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /same person/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'M. Adel' })).not.toBeInTheDocument()
  })
})
