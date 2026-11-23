import { describe, expect, it, vi } from 'vitest'
import { callsTo, json, mockApi } from '../test/mockApi'
import { api, ApiError, setUnauthorizedHandler } from './client'

describe('api client', () => {
  it('sends the CSRF token on writes and the session cookie on every request', async () => {
    document.cookie = 'csrftoken=abc123'
    const fetchMock = mockApi({ 'GET /api/things/': [], 'POST /api/things/': json(201, { id: 1 }) })
    await api.get('/things/')
    await api.post('/things/', { name: 'x' })
    const [, getInit] = callsTo(fetchMock, 'GET /api/things/')[0]
    const [, postInit] = callsTo(fetchMock, 'POST /api/things/')[0]
    expect(getInit.credentials).toBe('same-origin')
    expect(getInit.headers['X-CSRFToken']).toBeUndefined()
    expect(postInit.headers['X-CSRFToken']).toBe('abc123')
    expect(JSON.parse(postInit.body)).toEqual({ name: 'x' })
  })

  it('never puts credentials in an Authorization header', async () => {
    const fetchMock = mockApi({ 'GET /api/things/': [] })
    await api.get('/things/')
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })

  it('turns validation errors into field errors', async () => {
    mockApi({ 'POST /api/things/': json(400, { price: ['Price must be greater than zero.'], detail: undefined }) })
    const err = await api.post('/things/', {}).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(400)
    expect(err.fieldErrors).toEqual({ price: 'Price must be greater than zero.' })
  })

  it('notifies the app when the session has ended', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    mockApi({ 'GET /api/auth/me/': json(401, { detail: 'Not signed in.' }) })
    await expect(api.get('/auth/me/')).rejects.toMatchObject({ status: 401 })
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('reports network failures with a readable message', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(api.get('/things/')).rejects.toThrow(/Cannot reach the server/)
  })
})
