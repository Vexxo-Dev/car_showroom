import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { PERMS } from '../utils/format'
import { Logo } from './PublicLayout'

const NAV = [
  { to: '/staff', label: 'Dashboard', icon: '▦', perm: PERMS.REPORTS, end: true },
  { to: '/staff/vehicles', label: 'Vehicles', icon: '◧', perm: PERMS.VEHICLES },
  { to: '/staff/enquiries', label: 'Enquiries', icon: '✉', perm: PERMS.ENQUIRIES },
  { to: '/staff/test-drives', label: 'Test drives', icon: '◷', perm: PERMS.ENQUIRIES },
  { to: '/staff/customers', label: 'Customers', icon: '☺', perm: PERMS.CUSTOMERS },
  { to: '/staff/sales', label: 'Sales', icon: '$', perm: PERMS.SALES },
  { to: '/staff/reports', label: 'Reports', icon: '▤', perm: PERMS.REPORTS },
  { to: '/staff/users', label: 'Staff & roles', icon: '⚙', perm: PERMS.STAFF },
]

export default function StaffLayout() {
  const { user, logout, can } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  const onLogout = async () => {
    await logout()
    navigate('/staff/login', { replace: true })
  }

  return (
    <div className={`staff ${open ? 'sidebar-open' : ''}`}>
      <a href="#staff-main" className="skip-link">Skip to content</a>
      <aside className="sidebar" aria-label="Staff navigation">
        <div className="sidebar-head"><Logo light /></div>
        <nav onClick={() => setOpen(false)}>
          {NAV.filter((n) => can(n.perm)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              <span className="nav-icon" aria-hidden="true">{n.icon}</span>{n.label}
            </NavLink>
          ))}
          <hr />
          <NavLink to="/" target="_blank" rel="noreferrer"><span className="nav-icon" aria-hidden="true">↗</span>Public website</NavLink>
        </nav>
      </aside>
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className="staff-main">
        <header className="topbar">
          <button type="button" className="icon-btn menu-btn" aria-label="Open navigation" onClick={() => setOpen(true)}>☰</button>
          <div className="topbar-spacer" />
          <NavLink to="/staff/profile" className="user-chip">
            <span className="avatar" aria-hidden="true">{(user?.full_name || '?').slice(0, 1).toUpperCase()}</span>
            <span className="user-meta"><b>{user?.full_name}</b><small>{user?.role || 'No role'}</small></span>
          </NavLink>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}>Log out</button>
        </header>
        <main id="staff-main" className="staff-content"><Outlet /></main>
      </div>
    </div>
  )
}
