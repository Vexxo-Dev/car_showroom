// File path: frontend/src/test/renderPage.jsx
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'

export const ALL_PERMISSIONS = ['vehicles.manage', 'enquiries.manage', 'customers.manage', 'sales.record', 'reports.view', 'staff.manage']
export const adminUser = {
  id: 1, username: 'admin', first_name: 'Amira', last_name: 'Nabil', full_name: 'Amira Nabil', email: 'a@x.com', phone: '',
  role: 'Administrator', permissions: ALL_PERMISSIONS, last_login: null,
}

/** Session routes for mockApi(): the page is opened by a signed-in user. */
export const signedIn = (user = adminUser) => ({ 'GET /api/auth/csrf/': {}, 'GET /api/auth/me/': user })

/** Render a page at `url` with the providers it has in the real app. `others` maps extra paths to elements. */
export function renderPage(element, { path, url = path, others = {} }) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path={path} element={element} />
            {Object.entries(others).map(([p, el]) => <Route key={p} path={p} element={el} />)}
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}
