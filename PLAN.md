# Car Showroom Management System (CSMS) — Project Plan

| Item | Details |
|------|---------|
| Project type | Web application: internal showroom management + customer-facing website |
| Team size | 6 students |
| Planning horizon | 8 weeks — 1 Nov 2026 to 26 Dec 2026 |
| Stack | Django 5.2 + Django REST Framework (backend), React 19 + Vite (frontend), SQLite |
| Repository | GitHub — feature work merged into `main` through pull requests |

> Replace "Member 1–6" with the team's names before presenting.

---

## 1. Problem and objectives

A showroom that relies on spreadsheets and paper files ends up with duplicate records, outdated
availability, slow enquiry handling and no reliable sales summaries. Customers have to call just to
find out which cars are available.

**Objectives**

1. Keep one central, searchable record of showroom vehicles.
2. Let authorised staff add, update and archive listings and their availability.
3. Give customers a public catalogue with search, filters and a details page for each car.
4. Capture and track customer enquiries and test-drive requests.
5. Record sales and link each sale to a vehicle and a customer.
6. Give staff a dashboard and date-filtered sales reports.
7. Apply role-based access control and basic security practices.

## 2. Scope

**In scope:** staff authentication and roles · vehicle inventory with images and status · public
catalogue with search/filter/sort · enquiry and test-drive forms · enquiry workflow (New → In progress
→ Contacted → Closed) · customer records · sales recording · dashboard and reports · validation,
access control and audit timestamps.

**Out of scope:** online payments, financing and insurance · government registration or dealer-platform
integrations · native mobile apps · AI pricing/recommendations · accounting, payroll, multi-branch.

## 3. Users and roles

| Role | Can do |
|------|--------|
| Administrator | Everything staff can do, plus manage staff accounts, roles and permissions |
| Showroom Staff | Manage vehicles, enquiries, test drives and customers; record sales; view reports (per role permissions) |
| Customer / Visitor | Browse and search cars, view details, send enquiries, request test drives — no login |

Permissions are stored on each role (`vehicles.manage`, `enquiries.manage`, `customers.manage`,
`sales.record`, `reports.view`, `staff.manage`), so the administrator can create new roles, such as a
receptionist who handles only enquiries.

## 4. Requirements

### Functional

| ID | Requirement | Delivered by |
|----|-------------|--------------|
| FR-01 | Staff login and logout | Session login, HttpOnly cookie, CSRF protection |
| FR-02 | Role-based access | Permission check on every staff API endpoint + guarded pages |
| FR-03 | Add vehicle | Vehicle form with optional photos |
| FR-04 | Update vehicle | Edit details, price, status, publish flag, photos |
| FR-05 | Archive vehicle | Archive / restore; vehicles are never deleted, so sales history is kept |
| FR-06 | Browse catalogue | Only published and available cars are public |
| FR-07 | Search and filter | Make/model keyword, make, price range, year, fuel, transmission, sorting |
| FR-08 | Vehicle details | Gallery, specifications, price, status, description |
| FR-09 | Submit enquiry | Form on the car page and on the contact page |
| FR-10 | Request test drive | Preferred date/time in showroom hours; stays Pending until staff confirm |
| FR-11 | Manage enquiries | Assign, change status, internal notes; confirm / reschedule / complete / cancel test drives |
| FR-12 | Manage customers | Create/edit customers; see their enquiries and purchases |
| FR-13 | Record sale | Vehicle, customer, date, final price, linked staff member |
| FR-14 | Update availability | Recording a sale marks the car Sold in the same database transaction |
| FR-15 | Dashboard and reports | Live counts, 6-month trend, date-range report, CSV export |
| FR-16 | Validation and feedback | Client- and server-side validation, inline field errors, success messages |

### Non-functional

| ID | Requirement | How it is met |
|----|-------------|---------------|
| NFR-01 | Usability | Clear labels, inline errors, consistent layout for staff and public pages |
| NFR-02 | Performance | Paginated API, staff pages code-split so visitors load only the catalogue |
| NFR-03 | Security | PBKDF2 password hashing, password rules, server-side permission checks, CSRF, rate-limited login |
| NFR-04 | Privacy | Visitors get only a reference number back; enquiry data is never exposed publicly |
| NFR-05 | Reliability | Atomic sale recording with row locking; generic error messages; no partial updates |
| NFR-06 | Compatibility | Responsive layout, tested at desktop and phone widths |
| NFR-07 | Maintainability | Modular Django apps, reusable React components, README setup guide |
| NFR-08 | Data integrity | Valid prices/years, protected foreign keys, one sale per vehicle |
| NFR-09 | Availability | Runs locally or on a free host for the demonstration |
| NFR-10 | Accessibility | Labelled inputs, keyboard navigation, skip links, alt text on every image |

## 5. Design

The design package is in [`docs/diagrams/`](docs/diagrams):

| Diagram | File |
|---------|------|
| Use-case diagram | `use-case-diagram.jpeg` |
| Class diagram (detailed) | `class-diagram-detailed.jpeg` |
| Class diagram (models) | `class-diagram-models.jpeg` |
| Sequence diagram (test drive → enquiry → sale) | `sequence-diagram.jpeg` |
| Gantt chart | `gantt-chart.jpeg` |

### Architecture

```mermaid
flowchart LR
    V[Visitor browser] -->|public pages| R[React app]
    S[Staff browser] -->|login + staff pages| R
    R -->|JSON over /api| D[Django REST API]
    D --> A[accounts<br/>users, roles]
    D --> I[inventory<br/>vehicles, images]
    D --> C[crm<br/>customers, enquiries,<br/>test drives]
    D --> SA[sales<br/>sales, reports]
    A & I & C & SA --> DB[(SQLite)]
```

### Data model

```mermaid
erDiagram
    ROLE ||--o{ USER : has
    USER ||--o{ SALE : records
    USER ||--o{ ENQUIRY : handles
    VEHICLE ||--o{ VEHICLE_IMAGE : contains
    VEHICLE ||--o{ ENQUIRY : about
    VEHICLE ||--o| SALE : "sold in"
    CUSTOMER ||--o{ ENQUIRY : submits
    CUSTOMER ||--o{ SALE : makes
    ENQUIRY ||--o| TEST_DRIVE_REQUEST : "is a"
```

## 6. Work breakdown structure

| WBS | Work package | Deliverable | Dates | Owner(s) |
|-----|--------------|-------------|-------|----------|
| 1.0 | Initiation and planning | Approved scope, roles, schedule, risks | 1–7 Nov | Member 1 + all |
| 1.1 | Problem, objectives, scope | Scope statement | 1–3 Nov | Member 1 |
| 1.2 | Requirements | FR/NFR list | 2–6 Nov | Member 2 |
| 1.3 | Plan approval | Baseline schedule and Gantt chart | 6–7 Nov | Member 1 + all |
| 2.0 | Analysis and design | Reviewed design package | 8–14 Nov | Members 2, 3, 4 |
| 2.1 | Use cases and user flows | Use-case diagram | 8–10 Nov | Member 2 |
| 2.2 | UI wireframes | Wireframes for key pages | 8–12 Nov | Member 3 |
| 2.3 | Database design | Class / ER diagram | 9–13 Nov | Member 4 |
| 2.4 | Architecture and API agreement | Module and API plan | 13–14 Nov | Members 1, 3, 4, 5 |
| 3.0 | Environment and foundation | Runnable project skeleton | 15–18 Nov | Members 4, 5 |
| 3.1 | Repository and base project | Git repo, Django + React setup | 15–16 Nov | Member 5 |
| 3.2 | Models and migrations | Working schema and seed data | 16–18 Nov | Member 4 |
| 4.0 | Implementation | Feature-complete application | 19 Nov – 5 Dec | Members 3, 4, 5 |
| 4.1 | Authentication and permissions | Login/logout, roles, protected pages | 19–24 Nov | Member 5 |
| 4.2 | Vehicle inventory | Create / update / archive, photos | 19–27 Nov | Members 4, 5 |
| 4.3 | Public catalogue and details | Responsive listing and detail pages | 22–29 Nov | Member 3 |
| 4.4 | Search and filters | Catalogue search, filters, sorting | 27 Nov – 1 Dec | Members 3, 5 |
| 4.5 | Enquiries and test drives | Public forms and staff workflow | 27 Nov – 2 Dec | Members 3, 5 |
| 4.6 | Customers and sales | Customer records, sale recording | 29 Nov – 4 Dec | Members 4, 5 |
| 4.7 | Dashboard and reports | Counts, trend, report, CSV export | 2–5 Dec | Members 4, 5 |
| 5.0 | Integration and QA | Tested release candidate | 6–16 Dec | Member 6 + all |
| 5.1 | Integration and smoke tests | Integrated build | 6–8 Dec | Members 5, 6 |
| 5.2 | Functional and validation tests | Test results, defect log | 9–12 Dec | Member 6 |
| 5.3 | Security and responsive checks | Access-control and device checklist | 11–14 Dec | Members 5, 6 |
| 5.4 | Defect fixing and regression | Critical defects fixed, suites green | 13–16 Dec | All (Member 6 coordinates) |
| 6.0 | Documentation and delivery | Final package and demo | 17–26 Dec | Members 1, 2, 6 + all |
| 6.1 | User and setup guide | README / user guide | 17–20 Dec | Members 2, 5 |
| 6.2 | Final report and presentation | Report, slides, demo script | 19–23 Dec | Members 1, 2, 3 |
| 6.3 | Final acceptance and submission | Release, test summary, repository | 24–26 Dec | All |

## 7. Schedule

```mermaid
gantt
    title CSMS schedule (1 Nov – 26 Dec 2026)
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    section 1. Planning
    Scope and requirements            :p1, 2026-11-01, 7d
    section 2. Design
    Use cases, UI and DB design       :p2, 2026-11-08, 7d
    section 3. Foundation
    Project setup and database        :p3, 2026-11-15, 4d
    section 4. Implementation
    Authentication and permissions    :i1, 2026-11-19, 6d
    Vehicle inventory                 :i2, 2026-11-19, 9d
    Public catalogue and details      :i3, 2026-11-22, 8d
    Search and filters                :i4, 2026-11-27, 5d
    Enquiries and test drives         :i5, 2026-11-27, 6d
    Customers and sales               :i6, 2026-11-29, 6d
    Dashboard and reports             :i7, 2026-12-02, 4d
    section 5. Integration and QA
    Integration and smoke tests       :q1, 2026-12-06, 3d
    Functional and validation tests   :q2, 2026-12-09, 4d
    Security and responsive checks    :q3, 2026-12-11, 4d
    Defect fixing and regression      :q4, 2026-12-13, 4d
    section 6. Delivery
    User and setup guides             :d1, 2026-12-17, 4d
    Final report and presentation     :d2, 2026-12-19, 5d
    Final acceptance and submission   :d3, 2026-12-24, 3d
```

### Milestones

| Milestone | Target date | Acceptance evidence |
|-----------|-------------|---------------------|
| M1 — Scope and requirements approved | 7 Nov 2026 | Scope, FR/NFR list, owners, baseline schedule |
| M2 — Design package approved | 14 Nov 2026 | Use cases, wireframes, class/ER diagram, architecture |
| M3 — Core feature freeze | 5 Dec 2026 | Inventory, catalogue, enquiries, sales and dashboard working |
| M4 — Release candidate ready | 16 Dec 2026 | Critical defects fixed, all test suites passing |
| M5 — Final submission | 26 Dec 2026 | Application, repository, documentation, test summary, presentation |

## 8. Team responsibilities

| Member | Role | Main responsibilities |
|--------|------|-----------------------|
| Member 1 | Project manager / coordinator | Schedule, meetings, risk log, integration, final submission checklist |
| Member 2 | Requirements analyst / documentation | Requirements, use cases, user guide, parts of the final report |
| Member 3 | UI/UX and frontend | Wireframes, React pages, responsive layout, usability fixes |
| Member 4 | Database designer / data layer | Class/ER diagram, models, migrations, seed data, reports |
| Member 5 | Backend / integration developer | Django setup, authentication, permissions, APIs, business rules, merges |
| Member 6 | QA / testing lead | Test plan, test cases, defect log, regression runs, test summary |

Each member owns an area, but everyone reviews requirements, takes part in code review through pull
requests, and presents part of the demo.

## 9. Testing plan

Tests are written alongside the features and run on every change.

| Suite | Tool | What it covers | Command |
|-------|------|----------------|---------|
| Backend | Django `TestCase` / `APITestCase` | Smoke, unit, API, integration, security and performance (123 tests) | `cd backend && python manage.py test` |
| Frontend components | Vitest + Testing Library | Forms, auth guard, catalogue filters, staff pages, API client (56 tests) | `cd frontend && npm test` |
| End-to-end | Playwright | Full demo scenario, staff tasks, accessibility, phone layout (37 tests) | `cd frontend && npm run test:e2e` |

| Test ID | Area | Expected result |
|---------|------|-----------------|
| TC-01 | Authentication | Valid credentials log in; invalid ones are rejected |
| TC-02 | Authorization | Visitors and under-privileged staff cannot reach protected pages or endpoints |
| TC-03 | Create vehicle | Valid vehicle is saved and appears in inventory |
| TC-04 | Validation | Missing fields, negative prices and invalid years are rejected with clear messages |
| TC-05 | Edit and archive | Changes are saved; archived/sold cars are not shown as available |
| TC-06 | Public catalogue | Only published and available cars appear |
| TC-07 | Search/filter | Filters return only matching cars |
| TC-08 | Enquiry submission | Enquiry is stored and visible to staff; customer details stay private |
| TC-09 | Test-drive request | Request is stored with its preferred time and Pending status |
| TC-10 | Record sale | Sale links vehicle and customer; the car becomes unavailable |
| TC-11 | Reports | Dashboard counts and sales totals match the data |
| TC-12 | Responsive layout | Key pages are usable at desktop and phone widths |
| TC-13 | Regression | All suites still pass after each fix |
| TC-14 | Accessibility | No WCAG 2.1 A/AA violations that axe can detect; keyboard use works |
| TC-15 | Smoke | The system starts and the demo data loads |
| TC-16 | Integration | Data moves correctly between modules |
| TC-17 | Security | Permissions, rate limits and input checks cannot be bypassed |
| TC-18 | Performance | Database queries do not grow with the amount of data |
| TC-19 | Customers and roles | Customer and role management follow their rules |

The mapping from each test case to the automated tests is in [`docs/TEST_SUMMARY.md`](docs/TEST_SUMMARY.md);
the strategy, defect log and acceptance test are in [`docs/TESTING.md`](docs/TESTING.md).

**Definition of done:** feature reviewed by another member · no known critical defects in the demo
flows · all suites pass · project runs from the README steps · no secrets or real customer data in the
repository.

## 10. Risks

| ID | Risk | Impact / likelihood | Mitigation |
|----|------|---------------------|------------|
| R1 | Scope creep | High | Freeze the MVP after requirements approval; new ideas go through change requests |
| R2 | Uneven workload or missed deadlines | Medium–High | One owner per task, weekly check-ins, blockers raised early |
| R3 | Merge conflicts | Medium | Feature branches, small pull requests, shared naming conventions |
| R4 | Limited Django/React experience | Medium | Early prototype, official documentation, instructor feedback |
| R5 | Security flaws found late | High | Framework authentication, server-side validation and permission checks, access-control tests |
| R6 | Loss of work or data | Medium | Push to GitHub regularly; reproducible migrations and seed data |
| R7 | No usable vehicle images | Low–Medium | Seed command generates its own images; fictional customer data only |
| R8 | Schedule pressure around exams | Medium–High | Confirm the deadline early, prioritise the MVP, keep a testing buffer |

## 11. Demonstration scenario

1. The administrator logs in and opens the dashboard.
2. A staff member adds a vehicle with its specifications, price and photo.
3. A visitor opens the catalogue, searches for a car and opens its details.
4. The visitor sends an enquiry or requests a test drive.
5. Staff open the request, update its status and link it to a customer.
6. Staff record a sale; the car disappears from the public catalogue.
7. The administrator opens the sales report, and the team shows the test results.

Demo logins after `python manage.py seed_demo`: `admin / Admin@12345` (Administrator),
`staff / Staff@12345` (Showroom Staff).

## 12. Deliverables

| ID | Deliverable | Where |
|----|-------------|-------|
| D1 | Proposal and requirements | Project document, sections 1–4 of this plan |
| D2 | Project plan and Gantt chart | This file, `docs/diagrams/gantt-chart.jpeg` |
| D3 | Design package | `docs/diagrams/` |
| D4 | Source code repository | This repository (`backend/`, `frontend/`) |
| D5 | Working web application | Run with the README steps |
| D6 | Testing package | `docs/TESTING.md`, `docs/TEST_SUMMARY.md`, test suites in the repo |
| D7 | Final report and user guide | `README.md` + final report |
| D8 | Presentation / live demo | Section 11 scenario |
