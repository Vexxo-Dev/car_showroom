import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function Logo({ light = false }) {
  return (
    <Link to="/" className={`logo ${light ? 'logo-light' : ''}`} aria-label="CSMS Motors home">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 64 64"><path d="M12 38l5-11c1-2 3-3 5-3h20c2 0 4 1 5 3l5 11v8a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-2H19v2a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z" fill="currentColor"/></svg>
      </span>
      <span>CSMS <b>Motors</b></span>
    </Link>
  )
}

export default function PublicLayout() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  return (
    <div className="public">
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="site-header">
        <div className="container header-inner">
          <Logo />
          <button type="button" className="nav-toggle" aria-expanded={open} aria-controls="site-nav"
            onClick={() => setOpen((o) => !o)}>
            <span className="sr-only">Menu</span>☰
          </button>
          <nav id="site-nav" className={`site-nav ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/cars">Browse cars</NavLink>
            <NavLink to="/contact">Contact</NavLink>
            <Link to={user ? '/staff' : '/staff/login'} className="btn btn-sm btn-outline">
              {user ? 'Staff dashboard' : 'Staff login'}
            </Link>
          </nav>
        </div>
      </header>
      <main id="main"><Outlet /></main>
      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <Logo light />
            <p>Quality cars, transparent prices and friendly advice. Visit our showroom or book a test drive online.</p>
          </div>
          <div>
            <h4>Showroom hours</h4>
            <p>Saturday – Thursday: 09:00 – 20:00<br />Friday: closed</p>
          </div>
          <div>
            <h4>Explore</h4>
            <p><Link to="/cars">All cars</Link><br /><Link to="/cars?fuel_type=ELECTRIC">Electric</Link><br /><Link to="/contact">Contact us</Link></p>
          </div>
        </div>
        <div className="container footer-note">© {new Date().getFullYear()} CSMS Motors — academic demonstration project.</div>
      </footer>
    </div>
  )
}
