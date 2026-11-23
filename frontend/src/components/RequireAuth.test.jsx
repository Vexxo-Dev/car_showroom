import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '../context/AuthContext'
import { json, mockApi } from '../test/mockApi'
import RequireAuth from './RequireAuth'

const renderAt = (perm) => render(
  <MemoryRouter initialEntries={['/staff/secret']}>
    <AuthProvider>
      <Routes>
        <Route path="/staff/login" element={<p>Login page</p>} />
        <Route path="/staff/secret" element={<RequireAuth perm={perm}><p>Secret page</p></RequireAuth>} />
      </Routes>
    </AuthProvider>
  </MemoryRouter>,
)

const staffUser = { id: 2, username: 'staff', full_name: 'Hany Mostafa', permissions: ['vehicles.manage'] }

describe('RequireAuth', () => {
  it('sends visitors to the login page', async () => {
    mockApi({ 'GET /api/auth/csrf/': {}, 'GET /api/auth/me/': json(401, { detail: 'Not signed in.' }) })
    renderAt()
    expect(await screen.findByText('Login page')).toBeInTheDocument()
    expect(screen.queryByText('Secret page')).not.toBeInTheDocument()
  })

  it('shows the page to a signed-in user with the permission', async () => {
    mockApi({ 'GET /api/auth/csrf/': {}, 'GET /api/auth/me/': staffUser })
    renderAt('vehicles.manage')
    expect(await screen.findByText('Secret page')).toBeInTheDocument()
  })

  it('blocks a signed-in user without the permission', async () => {
    mockApi({ 'GET /api/auth/csrf/': {}, 'GET /api/auth/me/': staffUser })
    renderAt('staff.manage')
    expect(await screen.findByText('Access denied')).toBeInTheDocument()
    expect(screen.queryByText('Secret page')).not.toBeInTheDocument()
  })
})
