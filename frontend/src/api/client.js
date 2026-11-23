// Small fetch wrapper: JSON in/out, cookie session + CSRF header, normalised errors.
// The session cookie is HttpOnly, so JavaScript never sees the credentials.

function readCookie(name) {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.split('=')[1]) : ''
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Make sure the csrftoken cookie exists (called once at start-up and before login). */
export async function ensureCsrf() {
  if (readCookie('csrftoken')) return
  await fetch('/api/auth/csrf/', { credentials: 'same-origin' }).catch(() => {})
}

export class ApiError extends Error {
  constructor(status, data) {
    super(extractMessage(data) || `Request failed (${status})`)
    this.status = status
    this.data = data || {}
  }

  /** Field errors as { field: "message" } for forms. */
  get fieldErrors() {
    const out = {}
    if (this.data && typeof this.data === 'object') {
      for (const [key, value] of Object.entries(this.data)) {
        if (key === 'detail' || key === 'non_field_errors') continue
        out[key] = Array.isArray(value) ? value.join(' ') : String(value)
      }
    }
    return out
  }
}

function extractMessage(data) {
  if (!data) return ''
  if (typeof data === 'string') return data
  if (data.detail) return String(data.detail)
  if (data.non_field_errors) return data.non_field_errors.join(' ')
  const first = Object.values(data)[0]
  if (Array.isArray(first)) return 'Please correct the highlighted fields.'
  return ''
}

let onUnauthorized = () => {}
export function setUnauthorizedHandler(fn) { onUnauthorized = fn }

export function buildQuery(params = {}) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.append(k, v)
  })
  const s = qs.toString()
  return s ? `?${s}` : ''
}

export async function request(path, { method = 'GET', body, params, auth = true, raw = false } = {}) {
  const headers = { Accept: 'application/json' }
  if (!SAFE_METHODS.has(method)) headers['X-CSRFToken'] = readCookie('csrftoken')
  let payload
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(`/api${path}${buildQuery(params)}`, { method, headers, body: payload, credentials: 'same-origin' })
  } catch {
    throw new ApiError(0, { detail: 'Cannot reach the server. Check your connection and try again.' })
  }

  if (res.status === 401 && auth) onUnauthorized()
  if (raw && res.ok) return res
  if (res.status === 204) return null
  const isJson = (res.headers.get('content-type') || '').includes('application/json')
  const data = isJson ? await res.json().catch(() => null) : null
  if (!res.ok) {
    if (res.status === 429) throw new ApiError(429, { detail: 'Too many requests. Please wait a moment and try again.' })
    throw new ApiError(res.status, data || { detail: res.statusText })
  }
  return data
}

export const api = {
  get: (path, params, opts) => request(path, { params, ...opts }),
  post: (path, body, opts) => request(path, { method: 'POST', body, ...opts }),
  patch: (path, body, opts) => request(path, { method: 'PATCH', body, ...opts }),
  put: (path, body, opts) => request(path, { method: 'PUT', body, ...opts }),
  del: (path, opts) => request(path, { method: 'DELETE', ...opts }),
}

/** Download a protected file (e.g. CSV export) using the session cookie. */
export async function download(path, params, filename) {
  const res = await request(path, { params, raw: true })
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
