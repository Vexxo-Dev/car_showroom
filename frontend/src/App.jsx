import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import PublicLayout from './components/PublicLayout'
import RequireAuth from './components/RequireAuth'
import { Spinner } from './components/ui'
import { useAuth } from './context/AuthContext'
import Home from './pages/public/Home'
import Catalogue from './pages/public/Catalogue'
import VehicleDetail from './pages/public/VehicleDetail'
import Contact from './pages/public/Contact'
import NotFound from './pages/public/NotFound'
import { PERMS } from './utils/format'

// Staff area is code-split so visitors only download the public catalogue (NFR-02).
const StaffLayout = lazy(() => import('./components/StaffLayout'))
const Login = lazy(() => import('./pages/staff/Login'))
const Dashboard = lazy(() => import('./pages/staff/Dashboard'))
const Vehicles = lazy(() => import('./pages/staff/Vehicles'))
const VehicleForm = lazy(() => import('./pages/staff/VehicleForm'))
const Enquiries = lazy(() => import('./pages/staff/Enquiries'))
const EnquiryDetail = lazy(() => import('./pages/staff/EnquiryDetail'))
const TestDrives = lazy(() => import('./pages/staff/TestDrives'))
const TestDriveDetail = lazy(() => import('./pages/staff/TestDriveDetail'))
const Customers = lazy(() => import('./pages/staff/Customers'))
const CustomerDetail = lazy(() => import('./pages/staff/CustomerDetail'))
const Sales = lazy(() => import('./pages/staff/Sales'))
const Reports = lazy(() => import('./pages/staff/Reports'))
const StaffUsers = lazy(() => import('./pages/staff/StaffUsers'))
const Profile = lazy(() => import('./pages/staff/Profile'))

const ORDER = [
  [PERMS.REPORTS, null], [PERMS.VEHICLES, 'vehicles'], [PERMS.ENQUIRIES, 'enquiries'],
  [PERMS.CUSTOMERS, 'customers'], [PERMS.SALES, 'sales'], [PERMS.STAFF, 'users'],
]

function StaffHome() {
  const { can } = useAuth()
  const first = ORDER.find(([perm]) => can(perm))
  if (!first) return <Navigate to="profile" replace />
  return first[1] ? <Navigate to={first[1]} replace /> : <Dashboard />
}

const guard = (perm, el) => <RequireAuth perm={perm}>{el}</RequireAuth>

export default function App() {
  return (
    <Suspense fallback={<div className="center-page"><Spinner /></div>}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="cars" element={<Catalogue />} />
          <Route path="cars/:id" element={<VehicleDetail />} />
          <Route path="contact" element={<Contact />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="staff/login" element={<Login />} />
        <Route path="staff" element={<RequireAuth><StaffLayout /></RequireAuth>}>
          <Route index element={<StaffHome />} />
          <Route path="vehicles" element={guard(PERMS.VEHICLES, <Vehicles />)} />
          <Route path="vehicles/new" element={guard(PERMS.VEHICLES, <VehicleForm />)} />
          <Route path="vehicles/:id" element={guard(PERMS.VEHICLES, <VehicleForm />)} />
          <Route path="enquiries" element={guard(PERMS.ENQUIRIES, <Enquiries />)} />
          <Route path="enquiries/:id" element={guard(PERMS.ENQUIRIES, <EnquiryDetail />)} />
          <Route path="test-drives" element={guard(PERMS.ENQUIRIES, <TestDrives />)} />
          <Route path="test-drives/:id" element={guard(PERMS.ENQUIRIES, <TestDriveDetail />)} />
          <Route path="customers" element={guard(PERMS.CUSTOMERS, <Customers />)} />
          <Route path="customers/:id" element={guard(PERMS.CUSTOMERS, <CustomerDetail />)} />
          <Route path="sales" element={guard(PERMS.SALES, <Sales />)} />
          <Route path="reports" element={guard(PERMS.REPORTS, <Reports />)} />
          <Route path="users" element={guard(PERMS.STAFF, <StaffUsers />)} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<NotFound staff />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
