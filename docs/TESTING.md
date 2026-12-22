# Testing Documentation
## Car Showroom Management System (CSMS)

**Purpose:** Describe the testing strategy, test levels, covered features, execution commands, and expected results for the Car Showroom Management System.

## 1. Introduction

Testing checks that the Car Showroom Management System works as expected, enforces its business rules, and that changes do not break existing features.

The project contains three automated testing layers:
1. **Backend API tests** using Django REST Framework testing tools.
2. **Frontend component and utility tests** using Vitest and React Testing Library.
3. **End-to-end (E2E) tests** using Playwright in a real browser.

These layers are used for eleven kinds of testing, from unit tests to user acceptance (Section 4). A manual checklist, a user acceptance test (UAT) script and a defect log are also included.

## 2. Testing Objectives

- Verify staff login and logout.
- Ensure role-based permissions prevent unauthorized actions.
- Validate vehicle creation, editing, archiving, and catalogue visibility.
- Check catalogue search and filtering.
- Verify public enquiry and test-drive forms.
- Ensure sales update vehicle availability correctly.
- Check dashboard and sales report data.
- Confirm important pages remain usable on mobile screens.
- Detect regressions after code changes.
- Test models and helper functions on their own, and modules working together.
- Check protection against common attacks: brute force, injection, privilege escalation, unsafe uploads.
- Check that list pages stay fast as data grows.
- Check accessibility (WCAG 2.1 A and AA rules that a tool can detect) and keyboard use.
- Record every defect found and link it to a test.

## 3. Testing Environment and Tools

| Area | Tool / Technology | Purpose |
|---|---|---|
| Backend | Django test framework | Test API endpoints and business logic |
| API testing | Django REST Framework `APITestCase` and `APIClient` | Send requests and verify responses |
| Frontend | Vitest | Run JavaScript and React tests |
| UI testing | React Testing Library and `user-event` | Test components from the user's perspective |
| Browser testing | Playwright | Test complete workflows in a browser |
| Browser | Chromium / Desktop Chrome emulation | Execute E2E scenarios |
| Mobile | Playwright Pixel 7 device profile | Check responsive behavior |
| Accessibility | axe (`@axe-core/playwright`) | Find WCAG 2.1 A/AA violations |
| Coverage | `coverage.py` | Measure which backend code the tests execute |

Backend tests are in `backend/tests/`. Frontend tests are located alongside source files and use `.test.js` or `.test.jsx`. Browser tests are in `frontend/e2e/`.

## 4. Testing Levels

| # | Level / type | Question it answers | Where |
|---|---|---|---|
| 4.1 | Smoke | Does the system start, and do the main screens have data? | `backend/tests/test_smoke.py` |
| 4.2 | Unit and component | Does each function, model and component work alone? | `backend/tests/test_unit.py`, `frontend/src/**/*.test.*` |
| 4.3 | Backend API (functional) | Does each endpoint follow its rules? | `backend/tests/test_api.py`, `test_api_extended.py` |
| 4.4 | Integration | Do the modules work together? | `backend/tests/test_integration.py` |
| 4.5 | System / end-to-end | Does the whole system work in a real browser? | `frontend/e2e/demo.spec.js`, `staff.spec.js` |
| 4.6 | Security | Can the rules be bypassed? | `backend/tests/test_security.py` |
| 4.7 | Performance | Does it stay efficient with more data? | `backend/tests/test_performance.py` |
| 4.8 | Accessibility | Can people using a keyboard or screen reader use it? | `frontend/e2e/accessibility.spec.js` |
| 4.9 | Compatibility | Does it work on phones and in other browsers? | `frontend/e2e/responsive*.spec.js` + manual check |
| 4.10 | Regression | Did a change break something? | All suites |
| 4.11 | Manual and user acceptance (UAT) | Does it meet the users' needs? | Sections 8 and 10 |

### 4.1 Smoke Testing

A check of about two seconds, run first. It validates the project configuration, confirms that models and migrations match, calls the public endpoints, loads the demo data, and signs in with the demo accounts. If it fails, there is no point in running the other suites.

### 4.2 Unit and Component Testing

Backend unit tests call models and helpers directly, without HTTP: year and phone validation, role permissions, archive rules, customer matching, test-drive status transitions, sale recording, and report calculations.

Frontend tests cover the API client, protected routes, catalogue, public forms, vehicle details, login, vehicle form, sale window, reports, enquiry handling, staff management, shared UI components, and formatting/time utilities.

### 4.3 Backend API Testing

Backend tests send requests to API endpoints and verify HTTP status codes, response data, database changes, validation, permissions, and business rules. CSRF protection and session handling are also checked.

### 4.4 Integration Testing

These tests follow data across modules. Example (IT-01): a vehicle is added → appears in the public catalogue → a visitor sends an enquiry → staff record a sale → the vehicle leaves the catalogue, the enquiry closes, and the sale appears in the report, the dashboard, and the customer's history.

### 4.5 System and End-to-End Testing

Playwright opens the application in a browser and follows user workflows across multiple pages. The E2E setup builds the frontend, creates a separate test database, applies migrations, seeds demo data, and starts Django on port `8765`.

The E2E configuration uses `backend/e2e.sqlite3` and `backend/e2e-media`, so the normal development database is not used.

### 4.6 Security Testing

Covers the permission matrix (each permission opens only its own endpoints), rate limiting, account enumeration, privilege escalation, SQL injection and script text, unsafe uploads, path traversal, error messages, and session handling. It is a check of known risks, not a professional penetration test.

### 4.7 Performance Testing

The number of database queries is measured instead of seconds, so the result is the same on every computer. Each list is loaded with a little data and then with five times as much; the number of queries must not grow. Page size limits are also checked. Load testing with many simultaneous users is **not** included.

### 4.8 Accessibility Testing

axe scans 5 public and 11 staff pages against its WCAG 2.1 A/AA rules, and a separate test uses the skip link and signs in with the keyboard only. Automatic tools find only part of all accessibility problems, so the manual checklist includes a keyboard check.

### 4.9 Compatibility Testing

Public and staff pages are checked at phone width (Pixel 7 profile). Automated tests run in Chromium only; Firefox and Safari are checked manually (Section 8).

### 4.10 Regression Testing

All suites are run again after every change. When a defect is fixed, its test becomes a permanent regression test (Section 9).

## 5. Test Cases and Coverage

| Test ID | Test Area | What is Verified |
|---|---|---|
| TC-01 | Authentication | Valid/invalid login, logout, inactive accounts, password hashing, session handling, and CSRF protection |
| TC-02 | Authorization | Visitors cannot access staff endpoints; staff permissions are enforced |
| TC-03 | Create vehicle | Authorized staff can create a vehicle; image upload is validated |
| TC-04 | Validation | Invalid vehicle, enquiry, and password data are rejected |
| TC-05 | Edit and archive | Vehicle details can be updated; archive/restore rules are enforced; vehicles cannot be deleted or manually marked sold |
| TC-06 | Public catalogue | Only published and available vehicles appear publicly; vehicle details can be retrieved |
| TC-07 | Search and filters | Catalogue search and filters work; invalid filter values are rejected |
| TC-08 | Enquiry submission | Enquiries are stored privately; customer matching and spam honeypot behavior are checked |
| TC-09 | Test-drive request | Requests are created as pending; invalid dates and out-of-hours slots are rejected; staff can process requests |
| TC-10 | Record sale | A valid sale marks the vehicle sold/unavailable; duplicate or invalid sales are rejected |
| TC-11 | Reports | Dashboard/report values match stored data and CSV export is checked |
| TC-12 | Responsive layout | Key pages have no horizontal overflow on a phone-sized viewport; mobile filters are usable |
| TC-13 | Regression | Automated suites and the complete browser workflow are rerun after changes |
| TC-14 | Accessibility | Pages have no WCAG 2.1 A/AA violations that axe can detect; skip link and login work with the keyboard |
| TC-15 | Smoke | Configuration, migrations, public endpoints, demo data, and demo logins work |
| TC-16 | Integration | Data moves correctly between inventory, CRM, sales, reports, and accounts |
| TC-17 | Security | Permission matrix, rate limits, injection, uploads, privilege escalation, and information leaks |
| TC-18 | Performance | Query count does not grow with data; page size is capped |
| TC-19 | Customers and roles | Customer create/edit/delete/search, role management, and profile rules |

### 5.1 Backend Test Classes

| File | IDs | Tests | Focus |
|---|---|---:|---|
| `test_smoke.py` | SM-01 – SM-04 | 4 | System starts, demo data loads |
| `test_unit.py` | UT-01 – UT-18 | 18 | Models and helper functions |
| `test_api.py` | TC-01 – TC-11 | 43 | Main business rules through the API |
| `test_api_extended.py` | TC-01 – TC-10, TC-19 | 21 | Photos, filters, paging, customers, roles, profile, sales list |
| `test_integration.py` | IT-01 – IT-07 | 7 | Workflows across modules |
| `test_security.py` | ST-01 – ST-15 | 15 | Attacks and access control |
| `test_performance.py` | PT-01 – PT-03, D-06 | 4 | Database query counts and page size |
| `test_known_defects.py` | D-01 – D-05, D-07 – D-11 | 10 | Open defects (Section 9) |

`test_api.py` groups its tests into:
- `AuthenticationTests`
- `AuthorizationTests`
- `VehicleTests`
- `CatalogueTests`
- `EnquiryTests`
- `SaleAndReportTests`

Examples of its test methods:
- `test_tc01_valid_login_and_logout`
- `test_csrf_required_for_login_and_writes`
- `test_tc02_visitor_cannot_access_staff_endpoints`
- `test_tc03_create_vehicle`
- `test_tc05_edit_and_archive`
- `test_tc06_only_published_available`
- `test_tc07_search_and_filters`
- `test_tc08_enquiry_stored_and_private`
- `test_tc09_test_drive_pending`
- `test_tc10_record_sale_marks_vehicle_unavailable`
- `test_tc11_reports_match_data`

### 5.2 Frontend Test Files

| File | Main Focus |
|---|---|
| `src/api/client.test.js` | API client behavior |
| `src/components/RequireAuth.test.jsx` | Authentication and protected routes |
| `src/pages/public/Catalogue.test.jsx` | Catalogue behavior |
| `src/components/ContactForms.test.jsx` | Public form behavior |
| `src/utils/showroom.test.js` | Showroom configuration/time utilities |
| `src/utils/format.test.js` | Prices, mileage, and dates |
| `src/components/ui.test.jsx` | Field labels and errors, pagination, modal window, photo placeholder |
| `src/pages/public/VehicleDetail.test.jsx` | Specifications, photo gallery, sold car message, retry |
| `src/pages/staff/Login.test.jsx` | Login validation, success, and error messages |
| `src/pages/staff/VehicleForm.test.jsx` | Validation, creation, locked sold status, archive confirmation |
| `src/pages/staff/Sales.test.jsx` | Sale validation, confirmation, and server rejection |
| `src/pages/staff/Reports.test.jsx` | Totals and period selection |
| `src/pages/staff/EnquiryDetail.test.jsx` | Assignment, customer linking, permission-based actions |
| `src/pages/staff/StaffUsers.test.jsx` | Account creation errors and deactivation |

`src/test/mockApi.js` and `src/test/renderPage.jsx` are shared helpers, not tests.

### 5.3 End-to-End Test Files

- `e2e/demo.spec.js`: visitor enquiry and test-drive request, staff login, vehicle creation, test-drive confirmation, sale recording, report visibility, and logout.
- `e2e/staff.spec.js`: restricted staff role, archive and restore, closing an enquiry, and CSV download.
- `e2e/accessibility.spec.js`: axe scan of 16 pages and keyboard-only use.
- `e2e/responsive.spec.js`: horizontal overflow on key pages and opening catalogue filters on a phone-sized screen.
- `e2e/responsive-staff.spec.js`: navigation menu and horizontal overflow on staff pages at phone width.

### 5.4 Requirements Traceability

| Requirement | Test cases |
|---|---|
| FR-01 Login / logout | TC-01, ST-03, ST-05, ST-13 |
| FR-02 Role-based access | TC-02, TC-19, ST-01, ST-02, ST-06, IT-05 |
| FR-03, FR-04 Add / update vehicle | TC-03, TC-04, TC-05, ST-10 |
| FR-05 Archive vehicle | TC-05, UT-09, IT-04 |
| FR-06, FR-07, FR-08 Catalogue, search, details | TC-06, TC-07, ST-08 |
| FR-09 Submit enquiry | TC-08, ST-04, ST-09 |
| FR-10 Request test drive | TC-09, UT-13, IT-02 |
| FR-11 Manage enquiries | TC-08, TC-09, UT-18, IT-02 |
| FR-12 Manage customers | TC-19, UT-11, UT-12 |
| FR-13, FR-14 Record sale, update availability | TC-10, UT-15, UT-16, IT-01, IT-03, ST-07 |
| FR-15 Dashboard and reports | TC-11, UT-05, UT-17, IT-07 |
| FR-16 Validation and feedback | TC-04, frontend form tests |
| NFR-02 Performance | TC-18 |
| NFR-03, NFR-04 Security, privacy | TC-17, TC-08 |
| NFR-05 Reliability | UT-16, ST-12 |
| NFR-06 Compatibility | TC-12 |
| NFR-08 Data integrity | UT-11, UT-16, TC-10 |
| NFR-10 Accessibility | TC-14 |

## 6. How to Run the Automated Tests

Run commands from the directories shown below.

### 6.1 Backend Tests

After installing backend dependencies:

```bash
cd backend
python manage.py test
```

Run one level only by naming its file, for example the smoke tests:

```bash
python manage.py test tests.test_smoke
```

Measure coverage:

```bash
pip install coverage
coverage run --branch --source=accounts,config,crm,inventory,sales manage.py test
coverage report --omit="*/migrations/*"
```

### 6.2 Frontend Tests

Install dependencies on the first run:

```bash
cd frontend
npm install
```

Run the frontend suite:

```bash
npm test
```

Run in watch mode during development:

```bash
npm run test:watch
```

### 6.3 End-to-End Tests

Install Chromium if it is not already installed:

```bash
cd frontend
npx playwright install chromium
```

Run Playwright:

```bash
npm run test:e2e
```

The E2E configuration builds the frontend and starts a separate test server/database automatically. If Python is not located at `backend/.venv/bin/python`, set `PYTHON` to the correct executable. For example, on macOS/Linux:

```bash
PYTHON=python3 npm run test:e2e
```

Run one file only, for example the accessibility tests:

```bash
npm run test:e2e -- accessibility
```

The E2E setup uses Unix shell commands (`rm`, inline environment variables), so on Windows run it inside WSL.

## 7. Recorded Test Results

Run on 22 December 2026 on Linux with Python 3.13, Django 5.2, Node.js 22, and Chromium.

| Test Suite | Command | Total | Passed | Expected failures | Unexpected failures |
|---|---|---:|---:|---:|---:|
| Backend (Django) | `cd backend && python manage.py test` | 122 | 111 | 11 | 0 |
| Frontend (Vitest + Testing Library) | `cd frontend && npm test` | 52 | 52 | 0 | 0 |
| End-to-end (Playwright) | `cd frontend && npm run test:e2e` | 37 | 33 | 4 | 0 |
| **Total** | | **211** | **196** | **15** | **0** |

An **expected failure** is a test for an open defect from Section 9: it describes the correct behavior, which the application does not have yet. Django reports these as `expected failures=11`. Playwright counts them inside `37 passed` and marks them with ✘ in the list.

Backend coverage (lines and branches, without migrations) rose from **75%** with `test_api.py` alone to **94%** with all backend tests.

Result per test case: [`TEST_SUMMARY.md`](TEST_SUMMARY.md).

## 8. Manual Testing Checklist

- [ ] Open the public home page and navigate to the vehicle catalogue.
- [ ] Search for a vehicle by make or model.
- [ ] Apply catalogue filters and open a vehicle details page.
- [ ] Submit an enquiry with valid information.
- [ ] Try submitting an incomplete enquiry and check validation messages.
- [ ] Submit a test-drive request with a valid future date and time.
- [ ] Sign in using a staff account.
- [ ] Confirm that a visitor cannot open staff-only pages without signing in.
- [ ] Create a vehicle and verify that it appears in staff inventory.
- [ ] Edit vehicle information and check the updated details.
- [ ] Archive a vehicle and verify its public visibility.
- [ ] Process an enquiry or test-drive request from the staff interface.
- [ ] Record a sale and verify that the vehicle is no longer available publicly.
- [ ] Open reports and check that the recorded sale is reflected.
- [ ] Sign out and verify that protected pages require authentication again.
- [ ] Open main public pages at a mobile viewport and check layout/navigation.
- [ ] Repeat the enquiry, login, and sale steps in Firefox.
- [ ] Repeat the enquiry, login, and sale steps in Safari.
- [ ] Use the vehicle form and the sale window with the keyboard only, and check that the focus is always visible.

## 9. Defect Log

Defects found while the tests were being extended. All are **open**: the tests were added without changing application code.

Severity: **High** = wrong data or a bypassed protection; **Medium** = wrong behavior with a workaround; **Low** = wrong error code or minor display problem.

| ID | Severity | Defect | Expected | Location |
|---|---|---|---|---|
| D-01 | High | Deleting a vehicle's main photo while it has other photos restores the database record after the file is deleted, leaving a broken main photo | The photo is removed and the next one becomes the main photo | `backend/inventory/views.py`, `manage_image` |
| D-02 | High | The login rate limit is bypassed by sending a different `X-Forwarded-For` header each time; public forms use the same mechanism | Attempts are counted for the real client address | `REST_FRAMEWORK` in `backend/config/settings.py` (`NUM_PROXIES` is not set) |
| D-03 | Medium | Recording a sale linked to a test drive closes the enquiry, but the booking stays Pending/Confirmed and can still appear on the dashboard | The booking is closed too | `backend/sales/models.py`, `Sale.record` |
| D-04 | Medium | A test drive can be requested on Friday, while the website says the showroom is closed on Friday | Friday is rejected | `backend/crm/serializers.py` and `frontend/src/components/ContactForms.jsx` |
| D-05 | Medium | A user can change their profile email to one that belongs to a colleague | Duplicate email is rejected, as in staff management | `backend/accounts/serializers.py`, `CurrentUserSerializer` |
| D-06 | Medium | Enquiry and test-drive lists run one extra query per row | Query count does not depend on the number of rows | `backend/crm/views.py`, `get_queryset` (`testdriverequest` is not joined) |
| D-07 | Low | `min_price=NaN` in the public catalogue returns error 500 | Error 400 with a message | `backend/inventory/views.py`, `_decimal` |
| D-08 | Low | Confirming a test drive with an impossible date (month 13) returns error 500 | Error 400 with a message | `backend/crm/views.py`, `confirm` |
| D-09 | Low | Linking an enquiry to a customer ID that is not a number returns error 500 | Error 400 with a message | `backend/crm/views.py`, `link_customer` |
| D-10 | Low | Login with a username that is not text returns error 500 | Error 400 with a message | `backend/accounts/views.py`, `LoginView` |
| D-11 | Low | Saving a role whose permissions are not a list returns error 500 | Error 400 with a message | `backend/accounts/serializers.py`, `validate_permissions` |
| D-12 | Medium | Accessibility: gallery photo buttons use `aria-pressed` with a `listitem` role, and links inside text are marked by color only | No axe violations | `VehicleDetail.jsx`, `Sales.jsx`, `styles.css` |
| D-13 | Medium | On phones, the staff Vehicles and Staff & roles pages scroll sideways into empty space (about 560 and 455 pixels) | Only the table scrolls | `.table-wrap` / `.sr-only` in `frontend/src/styles.css` |

Tests: D-06 is in `test_performance.py`, D-12 in `accessibility.spec.js`, D-13 in `responsive-staff.spec.js`, and the others in `test_known_defects.py`.

**After fixing a defect:** its test reports an unexpected success and the suite fails on purpose. Remove `@expectedFailure` (backend) or the page from `KNOWN_DEFECTS` (Playwright), run the suites again, and mark the defect as fixed here.

**To confirm with the showroom:** staff can confirm a test drive outside opening hours (for example at 03:00). This may be a deliberate override, so it is not recorded as a defect.

## 10. User Acceptance Testing (UAT)

Performed by people who represent the users, not by the developers, on a fresh copy with demo data (`python manage.py seed_demo --reset`). Fill in the last two columns during the session.

| ID | Role | Scenario | Accepted when | Result | Notes |
|---|---|---|---|---|---|
| UAT-01 | Visitor | Find an automatic car within a budget and open its details | The car is found using only the filters | | |
| UAT-02 | Visitor | Ask a question about a car | A reference number is shown | | |
| UAT-03 | Visitor | Request a test drive for next week | The visitor understands that it still needs confirmation | | |
| UAT-04 | Staff | Add a car with photos and publish it | The car appears on the website with its photos | | |
| UAT-05 | Staff | Take an enquiry, add a note, and close it | The enquiry shows the assigned person and Closed status | | |
| UAT-06 | Staff | Confirm a test drive, move it to another time, then complete it | Status and time are correct after each step | | |
| UAT-07 | Staff | Record a sale | The car leaves the website and appears in the customer's purchases | | |
| UAT-08 | Administrator | Review this month's sales and export them | The file matches the report on screen | | |
| UAT-09 | Administrator | Create a receptionist role and account limited to enquiries | The new user sees only enquiries and test drives | | |

| Tester | Role | Date | Decision (accepted / rejected) | Signature |
|---|---|---|---|---|
| | | | | |

## 11. Entry and Exit Criteria

**Testing starts when** the project runs from the README steps, migrations are applied, and the smoke tests pass.

**A version is ready for delivery when:**
- All suites finish with no unexpected failures.
- No High severity defect is open.
- Every Medium defect is fixed or accepted in writing by the team.
- Backend coverage is at least 90%.
- The manual checklist is complete and UAT is accepted.

**Current status:** not all criteria are met. D-01 and D-02 are open, and the manual checklist and UAT have not been recorded.

## 12. Expected Results

A successful test run should demonstrate that:
- Valid operations complete successfully.
- Invalid or incomplete data is rejected with appropriate validation feedback.
- Unauthorized users cannot access restricted staff functionality.
- Public users can only view vehicles that are published and available.
- Enquiries and test-drive requests follow the expected workflow.
- Recording a sale updates vehicle availability.
- Reports reflect stored sales data.
- Tested pages remain usable on mobile-sized screens.
- The only failing tests are the expected failures listed in the defect log.

## 13. Conclusion

The project uses backend, frontend, and browser-based automated tests to cover its main functionality, important business rules, security, performance, and accessibility. The extended tests found 13 defects, which are documented in Section 9 and should be handled in order of severity. The manual checklist and UAT supplement automated testing by helping the team review the application as an actual user. Running the test suites after code changes helps identify regressions and increases confidence in the system's behavior.

**Related project document:** [`TEST_SUMMARY.md`](TEST_SUMMARY.md)
