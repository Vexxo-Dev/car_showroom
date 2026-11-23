import { vi } from 'vitest'

export const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
})

/**
 * Replace global fetch. `routes` maps "METHOD /path" (query string ignored) to a body,
 * a Response, or a function (url, init) => Response. Unknown routes return 404.
 */
export function mockApi(routes) {
  const fetchMock = vi.fn(async (input, init = {}) => {
    const url = new URL(input, 'http://localhost')
    const key = `${(init.method || 'GET').toUpperCase()} ${url.pathname}`
    const route = routes[key]
    if (route === undefined) return json(404, { detail: `No mock for ${key}` })
    if (typeof route === 'function') return route(url, init)
    if (route instanceof Response) return route.clone()
    return json(200, route)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** Calls made to a given "METHOD /path". */
export const callsTo = (fetchMock, key) => fetchMock.mock.calls.filter(([input, init = {}]) => {
  const url = new URL(input, 'http://localhost')
  return `${(init.method || 'GET').toUpperCase()} ${url.pathname}` === key
})
