# Testing Documentation
## Car Showroom Management System (CSMS)

**Purpose:** Describe the testing strategy, test levels, covered features, execution commands, and expected results for the Car Showroom Management System.

## 1. Introduction

Testing checks that the Car Showroom Management System works as expected, enforces its business rules, and that changes do not break existing features.

The project contains three automated testing layers:
1. **Backend API tests** using Django REST Framework testing tools.
2. **Frontend component and utility tests** using Vitest and React Testing Library.
3. **End-to-end (E2E) tests** using Playwright in a real browser.

A manual testing checklist is also included.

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

Backend tests are in `backend/tests/test_api.py`. Frontend tests are located alongside source files and use `.test.js` or `.test.jsx`. Browser tests are in `frontend/e2e/`.

## 4. Testing Levels

### 4.1 Unit and Component Testing

Individual frontend components and utility functions are tested separately. Coverage includes the API client, protected routes, catalogue behavior, public forms, and showroom configuration/time utilities.

### 4.2 Backend API Testing

Backend tests send requests to API endpoints and verify HTTP status codes, response data, database changes, validation, permissions, and business rules. Security behavior such as CSRF protection and session handling is also checked.

### 4.3 End-to-End Testing

Playwright opens the application in a browser and follows user workflows across multiple pages. The E2E setup builds the frontend, creates a separate test database, applies migrations, seeds demo data, and starts Django on port `8765`.

The E2E configuration uses `backend/e2e.sqlite3` and `backend/e2e-media`, so the normal development database is not used.

### 4.4 Manual Testing

Manual checks can be performed through the application UI to confirm pages, messages, navigation, and workflows. The checklist is in Section 8.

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

### 5.1 Backend Test Classes

The backend test file groups tests into:
- `AuthenticationTests`
- `AuthorizationTests`
- `VehicleTests`
- `CatalogueTests`
- `EnquiryTests`
- `SaleAndReportTests`

Examples of backend test methods:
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

### 5.3 End-to-End Test Files

- `e2e/demo.spec.js`: visitor enquiry and test-drive request, staff login, vehicle creation, test-drive confirmation, sale recording, report visibility, and logout.
- `e2e/responsive.spec.js`: horizontal overflow on key pages and opening catalogue filters on a phone-sized screen.

## 6. How to Run the Automated Tests

Run commands from the directories shown below.

### 6.1 Backend Tests

After installing backend dependencies:

```bash
cd backend
python manage.py test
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

## 7. Recorded Test Results

The existing `docs/TEST_SUMMARY.md` records these results:

| Test Suite | Command | Recorded Result |
|---|---|---:|
| Backend API (Django) | `cd backend && python manage.py test` | 43 passed |
| Frontend (Vitest + Testing Library) | `cd frontend && npm test` | 21 passed |
| End-to-end (Playwright) | `cd frontend && npm run test:e2e` | 8 passed |

**Note:** These results are copied from the project's existing test summary. Run the commands in Section 6 to verify them in the current environment.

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

## 9. Expected Results

A successful test run should demonstrate that:
- Valid operations complete successfully.
- Invalid or incomplete data is rejected with appropriate validation feedback.
- Unauthorized users cannot access restricted staff functionality.
- Public users can only view vehicles that are published and available.
- Enquiries and test-drive requests follow the expected workflow.
- Recording a sale updates vehicle availability.
- Reports reflect stored sales data.
- Tested pages remain usable on mobile-sized screens.

## 10. Conclusion

The project uses backend, frontend, and browser-based automated tests to cover its main functionality and important business rules. The manual checklist supplements automated testing by helping the team review the application as an actual user. Running the test suites after code changes helps identify regressions and increases confidence in the system's behavior.

**Related project document:** [`TEST_SUMMARY.md`](TEST_SUMMARY.md)
