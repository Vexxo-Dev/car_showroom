// File path: frontend/src/pages/staff/Login.test.jsx
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { callsTo, json, mockApi } from '../../test/mockApi'
import { adminUser, renderPage } from '../../test/renderPage'
import Login from './Login'

const open = () => renderPage(<Login />, { path: '/staff/login', others: { '/staff': <p>Staff home</p> } })
const visitor = { 'GET /api/auth/csrf/': {}, 'GET /api/auth/me/': () => json(401, { detail: 'Not signed in.' }) }
const signIn = async (username, password) => {
  await userEvent.type(screen.getByLabelText(/username/i), username)
  await userEvent.type(screen.getByLabelText(/password/i), password)
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('Login', () => {
  it('asks for both fields before calling the server', async () => {
    const fetchMock = mockApi(visitor)
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your username and password.')
    expect(callsTo(fetchMock, 'POST /api/auth/login/')).toHaveLength(0)
  })

  it('opens the staff area after a correct login', async () => {
    const fetchMock = mockApi({ ...visitor, 'POST /api/auth/login/': { user: adminUser } })
    open()
    await signIn(' admin ', 'Admin@12345')
    expect(await screen.findByText('Staff home')).toBeInTheDocument()
    expect(JSON.parse(callsTo(fetchMock, 'POST /api/auth/login/')[0][1].body)).toEqual({ username: 'admin', password: 'Admin@12345' })
  })

  it('shows the server message for a wrong password and for too many attempts', async () => {
    let calls = 0
    mockApi({ ...visitor, 'POST /api/auth/login/': () => (++calls === 1 ? json(400, { detail: 'Invalid username or password.' }) : json(429, {})) })
    open()
    await signIn('admin', 'wrong')
    expect(await screen.findByText('Invalid username or password.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText(/too many requests/i)).toBeInTheDocument()
  })
})
