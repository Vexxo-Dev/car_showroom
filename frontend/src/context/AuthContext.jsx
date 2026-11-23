import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, ensureCsrf, setUnauthorizedHandler } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null))
    // The session cookie is HttpOnly, so ask the server whether we are signed in.
    ensureCsrf()
      .then(() => api.get('/auth/me/'))
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (username, password) => {
    await ensureCsrf()
    const data = await api.post('/auth/login/', { username, password })
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout/') } catch { /* already signed out */ }
    setUser(null)
  }, [])

  const refresh = useCallback(async () => setUser(await api.get('/auth/me/')), [])

  const can = useCallback((perm) => Boolean(user && user.permissions?.includes(perm)), [user])

  const value = useMemo(() => ({ user, loading, login, logout, refresh, can, setUser }),
    [user, loading, login, logout, refresh, can])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
