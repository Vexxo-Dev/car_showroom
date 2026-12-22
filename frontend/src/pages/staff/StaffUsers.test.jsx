// File path: frontend/src/pages/staff/StaffUsers.test.jsx
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { callsTo, json, mockApi } from '../../test/mockApi'
import { adminUser, renderPage, signedIn } from '../../test/renderPage'
import RequireAuth from '../../components/RequireAuth'
import StaffUsers from './StaffUsers'

const hany = { id: 2, username: 'staff', first_name: 'Hany', full_name: 'Hany Mostafa', email: 'h@x.com', role: 2, role_name: 'Showroom Staff', is_active: true }
const open = async (extra = {}) => {
  const fetchMock = mockApi({
    ...signedIn(), 'GET /api/staff/': { count: 2, results: [{ ...adminUser, role: 1, role_name: 'Administrator', is_active: true }, hany] },
    'GET /api/roles/': [{ id: 1, name: 'Administrator', permissions: [], user_count: 1 }, { id: 2, name: 'Showroom Staff', permissions: ['sales.record'], user_count: 1 }],
    'GET /api/permissions/': [{ code: 'sales.record', label: 'Record sales' }], ...extra,
  })
  // `me` is read on the first row, so mount the page only after the session has loaded.
  renderPage(<RequireAuth perm="staff.manage"><StaffUsers /></RequireAuth>, { path: '/staff/users' })
  await screen.findByRole('row', { name: /Hany Mostafa/ })
  return fetchMock
}

describe('StaffUsers', () => {
  it('does not offer to deactivate your own account', async () => {
    await open()
    expect(within(screen.getByRole('row', { name: /Amira Nabil/ })).queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Hany Mostafa/ })).getByRole('button', { name: 'Deactivate' })).toBeInTheDocument()
  })

  it('deactivates a colleague after confirmation', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    const fetchMock = await open({ 'PATCH /api/staff/2/': { ...hany, is_active: false } })
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    expect(await screen.findByText('Hany Mostafa deactivated.')).toBeInTheDocument()
    expect(JSON.parse(callsTo(fetchMock, 'PATCH /api/staff/2/')[0][1].body)).toEqual({ is_active: false })
  })

  it('shows form and server errors when creating an account', async () => {
    const fetchMock = await open({ 'POST /api/staff/': json(400, { email: ['A staff account with this email already exists.'] }) })
    await userEvent.click(screen.getByRole('button', { name: '+ New staff account' }))
    const dialog = within(screen.getByRole('dialog'))
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }))
    expect(dialog.getByText('Username is required.')).toBeInTheDocument()
    expect(callsTo(fetchMock, 'POST /api/staff/')).toHaveLength(0)
    await userEvent.type(dialog.getByLabelText(/first name/i), 'New')
    await userEvent.type(dialog.getByLabelText(/username/i), 'newbie')
    await userEvent.type(dialog.getByLabelText(/email/i), 'h@x.com')
    await userEvent.type(dialog.getByLabelText(/^password/i), 'Str0ng!Pass')
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }))
    expect(await dialog.findByText('A staff account with this email already exists.')).toBeInTheDocument()
  })
})
