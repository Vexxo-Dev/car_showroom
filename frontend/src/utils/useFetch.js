import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/client'

/**
 * Load data from a GET endpoint and re-run when `path`/`params` change.
 * Ignores out-of-order responses so fast filter changes never show stale data.
 */
export function useFetch(path, params, { auth = true, enabled = true } = {}) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(enabled)
  const key = JSON.stringify(params || {})
  const seq = useRef(0)

  const load = useCallback(async () => {
    if (!enabled || !path) return
    const id = ++seq.current
    setLoading(true)
    setError(null)
    try {
      const result = await api.get(path, JSON.parse(key), { auth })
      if (id === seq.current) setData(result)
    } catch (err) {
      if (id === seq.current) setError(err)
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [path, key, auth, enabled])

  useEffect(() => { load() }, [load])

  return { data, error, loading, reload: load, setData }
}
