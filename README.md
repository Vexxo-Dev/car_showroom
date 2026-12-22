# Car Showroom Management System (CSMS)

A web-based system for a car showroom: an **internal management app** for staff (inventory, enquiries,
test drives, customers, sales, reports, staff & roles) and a **public website** where visitors browse
cars, search/filter, view details and send enquiries or test-drive requests.

## Maintainers

- Yassin Ahmed Amin Abbas Gaffer
- Bishoy Samuel Awad
- Abdallah Amer Ezzat
- Mariam Salah Abdel-Aziz
- Abdelrahman Tamer Abobakr Ali
- Mohamed Ahmed Abdelghaffar


| Layer     | Technology                                                     |
|-----------|----------------------------------------------------------------|
| Frontend  | React 19 + React Router 7, built with Vite (`frontend/`)        |
| Backend   | Python, Django 5.2 + Django REST Framework (`backend/`)         |
| Database  | SQLite (development)                                           |
| Auth      | Django sessions (HttpOnly cookie) + CSRF, PBKDF2 password hashing |
| Tests     | 123 Django tests, 56 Vitest component tests, 37 Playwright end-to-end tests |

The project plan (scope, requirements, work breakdown, schedule, risks and testing) is in
[`PLAN.md`](PLAN.md).

![Dashboard](docs/screenshots/05-dashboard.png)

---

## Quick start

Prerequisites: **Python 3.10+** and **Node.js 18+**.

### 1. Backend (API) — terminal 1

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate           # creates tables + the Administrator / Showroom Staff roles
python manage.py seed_demo         # fictional demo data (vehicles with images, customers, sales…)
python manage.py runserver         # http://127.0.0.1:8000
```

### 2. Frontend — terminal 2

```bash
cd frontend
npm install
npm run dev                        # http://localhost:5173  (proxies /api and /media to Django)
```

Open **http://localhost:5173**.

| Demo account | Password      | Role           |
|--------------|---------------|----------------|
| `admin`      | `Admin@12345` | Administrator  |
| `staff`      | `Staff@12345` | Showroom Staff |
| `rana`       | `Staff@12345` | Showroom Staff |

These are demo-only credentials created by `seed_demo` (override with `--admin-password` / `--staff-password`).
Re-seed from scratch at any time with `python manage.py seed_demo --reset`.

### Single-process demo (optional)

```bash
cd frontend && npm run build       # creates frontend/dist
cd ../backend && python manage.py runserver
```

Django then serves the built React app at http://127.0.0.1:8000 as well as the API.

### Run the tests

```bash
cd backend && python manage.py test        # unit, API, integration, security, performance (123 tests)
```

```bash
cd frontend && npm test                    # React components and helpers (56 tests)
```

```bash
cd frontend && npx playwright install chromium && npm run test:e2e   # real browser, desktop + phone
```

The end-to-end run builds the frontend, creates a throw-away database (`backend/e2e.sqlite3`), seeds it and
starts Django on port 8765, so your development data is never touched. If your Python virtualenv is not at
`backend/.venv`, set `PYTHON=/path/to/python` first.

---

## Features → requirements

| ID    | Requirement             | Where                                                                                     |
|-------|-------------------------|-------------------------------------------------------------------------------------------|
| FR-01 | Staff login / logout    | `/staff/login`; `POST /api/auth/login/`, `/api/auth/logout/` (session flushed on logout)  |
| FR-02 | Role-based access       | `Role.permissions` + `User.has_permission()`; every staff endpoint checks a permission    |
| FR-03 | Add vehicle             | Staff → Vehicles → *Add vehicle* (with optional photos)                                   |
| FR-04 | Update vehicle          | Vehicle edit page: details, price, status, publish flag, photo management                 |
| FR-05 | Archive vehicle         | *Archive* / *Restore* buttons; vehicles are never deleted (sales keep `PROTECT` FK)       |
| FR-06 | Browse catalogue        | `/cars` — only **published + available** vehicles                                         |
| FR-07 | Search & filter         | Keyword (make/model), make, price range, year, fuel, transmission, sorting; kept in URL   |
| FR-08 | Vehicle details         | `/cars/:id` gallery, specs, price, status, description                                    |
| FR-09 | Submit enquiry          | Enquiry form on detail page and `/contact`                                                |
| FR-10 | Request test drive      | Test-drive tab on detail page; status **Pending** until staff confirm                     |
| FR-11 | Manage enquiries        | Enquiries & Test drives pages: assign, status, notes, confirm/reschedule/complete/cancel  |
| FR-12 | Manage customers        | Customers pages: create/edit, linked enquiries and purchases; relink an enquiry           |
| FR-13 | Record sale             | Sales → *Record sale* (vehicle, customer, date, final price)                              |
| FR-14 | Update availability     | Recording a sale sets the vehicle to **Sold** in the same DB transaction                  |
| FR-15 | Dashboard & reports     | Dashboard counts + 6-month trend; Reports with date range, breakdowns, CSV export         |
| FR-16 | Validation & feedback   | Client- and server-side validation, inline field errors, toasts                           |

Non-functional highlights: PBKDF2 password hashing + password validators; staff sessions live in an
HttpOnly, SameSite=Lax cookie that page scripts cannot read, every state-changing request needs a CSRF
token, and changing a password or deactivating an account ends that user's other sessions immediately (NFR-03); visitors get only a
reference number back after submitting, enquiry data is never exposed publicly (NFR-04); unexpected errors
return a generic JSON message and sales are atomic with row locking (NFR-05); responsive layout tested at
phone width (NFR-06); labelled inputs, skip links, keyboard-accessible controls and alt text on every
vehicle image (NFR-10). Public forms are rate-limited and include a honeypot field against spam; the login
endpoint is rate-limited.

**Time zone.** All appointment times are entered and displayed in the showroom's time zone
(`DJANGO_TIME_ZONE`, default Cairo), whatever the time zone of the visitor's device; the form labels say
so. The frontend reads the zone and opening hours from `GET /api/public/config/`.

**Customer matching.** Visitors are not logged in, so anyone could type someone else's email. A public
submission is attached to an existing customer only when the email/phone **and** the name match.
Otherwise a new customer record is created and the existing one is shown to staff as a *possible existing
customer*; one click links them (the temporary record is then deleted) or keeps them separate.

## Design → implementation mapping

The class diagrams in [`docs/diagrams/`](docs/diagrams) map to Django models as follows:

| Diagram class                        | Implementation                                                         |
|--------------------------------------|------------------------------------------------------------------------|
| `User`, `Administrator`, `StaffMember` | `accounts.User` (one table) with a `Role`; admin = *Administrator* role |
| `Role`                               | `accounts.Role` (`permissions` = list of permission codes)             |
| `Vehicle`, `VehicleImage`            | `inventory.Vehicle`, `inventory.VehicleImage`                          |
| `VehicleCatalogue`, `SearchCriteria` | `inventory.views.PublicVehicle*` + `apply_search_criteria()`           |
| `Customer`                           | `crm.Customer`                                                         |
| `Enquiry`, `TestDriveRequest`        | `crm.Enquiry`; `crm.TestDriveRequest` **inherits** `Enquiry`           |
| `Sale`                               | `sales.Sale` (`Sale.record()` = create sale + mark vehicle sold)       |
| `ReportService`, `SalesReport`       | `sales.reports` (`dashboard_counts`, `sales_summary`, CSV export)      |
| Enumerations                         | `TextChoices` (`VehicleStatus`, `FuelType`, `EnquiryStatus`, …)        |

## Project structure

```
backend/
  config/        settings, URL routing, error handler, pagination
  accounts/      User, Role, permissions, auth + staff management API
  inventory/     Vehicle, VehicleImage, public catalogue + staff inventory API, seed_demo command
  crm/           Customer, Enquiry, TestDriveRequest + public forms API
  sales/         Sale, reports, dashboard, CSV export
  tests/         automated smoke, unit, API, integration, security and performance tests
  config/views.py  public showroom config (time zone, opening hours)
frontend/
  src/api/       fetch client (session cookie + CSRF, error normalisation)
  src/context/   auth + toast providers
  src/components/ layouts, forms, UI primitives, bar chart
  src/pages/public/  Home, Catalogue, VehicleDetail, Contact
  src/pages/staff/   Dashboard, Vehicles, Enquiries, Test drives, Customers, Sales, Reports, Staff & roles, Profile
  src/**/*.test.*    Vitest + Testing Library component tests
  e2e/               Playwright end-to-end tests (demo scenario, staff tasks, accessibility, phone layout)
docs/            diagrams from the design package, screenshots, testing guide, test summary
```

## API overview

Public (no login): `GET /api/public/config/`, `GET /api/public/vehicles/`, `GET /api/public/vehicles/:id/`, `GET /api/public/filters/`,
`POST /api/public/enquiries/`, `POST /api/public/test-drives/`.

Session: `GET /api/auth/csrf/`, `POST /api/auth/login/`, `POST /api/auth/logout/`, `GET|PATCH /api/auth/me/`,
`POST /api/auth/change-password/`.

Staff (signed-in session + CSRF token on writes, permission-checked): `/api/vehicles/` (+ `archive`, `restore`, `images`),
`/api/enquiries/` and `/api/test-drives/` (+ `link-customer`, `dismiss-suggestion`; test drives also `confirm`, `complete`, `cancel`), `/api/customers/`, `/api/sales/`,
`/api/reports/dashboard/`, `/api/reports/sales/`, `/api/reports/sales/export/`, `/api/staff/`, `/api/roles/`.

## Configuration

Environment variables (all optional in development):

| Variable                     | Default                    | Notes                                     |
|------------------------------|----------------------------|-------------------------------------------|
| `DJANGO_DEBUG`               | `true`                     | Set `false` for any shared deployment     |
| `DJANGO_SECRET_KEY`          | dev-only key               | **Required** when debug is off            |
| `DJANGO_ALLOWED_HOSTS`       | `localhost,127.0.0.1,…`    | Comma-separated                           |
| `DJANGO_TIME_ZONE`           | `Africa/Cairo`             | Showroom time zone for appointments       |
| `SHOWROOM_OPENING_HOUR` / `SHOWROOM_CLOSING_HOUR` | `9` / `20` | Test-drive booking hours          |
| `SHOWROOM_CLOSED_DAYS`       | `friday`                   | Comma-separated weekly closing days       |
| `DJANGO_CSRF_TRUSTED_ORIGINS`| `http://localhost:5173,…`  | Origins allowed to send writes            |
| `PUBLIC_SUBMIT_RATE`         | `20/hour`                  | Rate limit for public forms per IP        |
| `DJANGO_NUM_PROXIES`         | `0`                        | Reverse proxies in front of Django. Set `1` behind nginx or similar, otherwise all visitors share one rate limit |

## Known limitations

- Academic prototype: media files are served by Django; use a real web server for production.
- The frontend and API must be served from the same site (the Vite proxy in development, or Django serving
  the build) because the session cookie is `SameSite=Lax`.
- No e-mail/SMS notifications — staff contact customers manually (out of scope per the document).
