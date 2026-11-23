# Test summary

| Suite | Command | Result |
|-------|---------|--------|
| Backend API (Django) | `cd backend && python manage.py test` | **43 passed** |
| Frontend components (Vitest + Testing Library) | `cd frontend && npm test` | **21 passed** |
| End-to-end (Playwright, desktop + Pixel 7) | `cd frontend && npm run test:e2e` | **8 passed** |

The end-to-end suite runs the demonstration scenario from Section 18 of the project document in a real
browser against a freshly seeded database.

| Test ID | Area                | Automated tests (Django unless marked Vitest / e2e)                                        | Result |
|---------|---------------------|------------------------------------------------------------------------------------------|--------|
| TC-01   | Authentication      | `test_tc01_valid_login_and_logout`, `test_tc01_invalid_credentials_rejected`, `test_inactive_user_cannot_login`, `test_passwords_are_hashed`, `test_change_password_signs_out_other_sessions`, `test_csrf_required_for_login_and_writes`, `test_deactivation_ends_existing_session`; Vitest `client.test.js`; e2e *staff pages require login* | Pass |
| TC-02   | Authorization       | `test_tc02_visitor_cannot_access_staff_endpoints`, `test_staff_cannot_manage_staff_accounts`, `test_role_without_permission_is_denied`, `test_admin_cannot_deactivate_self`, `test_customer_cannot_be_changed_by_patch_or_without_permission`; Vitest `RequireAuth.test.jsx` | Pass |
| TC-03   | Create vehicle      | `test_tc03_create_vehicle`, `test_image_upload_and_validation`                           | Pass |
| TC-04   | Validation          | `test_tc04_validation`, `test_enquiry_validation`, `test_weak_password_rejected`         | Pass |
| TC-05   | Edit and archive    | `test_tc05_edit_and_archive`, `test_vehicles_cannot_be_deleted`, `test_cannot_manually_mark_sold` | Pass |
| TC-06   | Public catalogue    | `test_tc06_only_published_available`, `test_vehicle_detail`                              | Pass |
| TC-07   | Search/filter       | `test_tc07_search_and_filters`, `test_invalid_filters_rejected`; Vitest `Catalogue.test.jsx` | Pass |
| TC-08   | Enquiry submission  | `test_tc08_enquiry_stored_and_private`, `test_repeat_visitor_linked_to_same_customer`, `test_honeypot_blocks_bots`, `test_cannot_enquire_about_sold_vehicle`, `test_same_contact_different_name_is_not_merged`, `test_same_name_and_contact_is_merged` | Pass |
| TC-09   | Test-drive request  | `test_tc09_test_drive_pending`, `test_test_drive_rejects_past_and_out_of_hours`, `test_test_drive_confirm_complete`, `test_naive_times_are_showroom_local_time`, `test_public_config`; Vitest `ContactForms.test.jsx`, `showroom.test.js` | Pass |
| TC-10   | Record sale         | `test_tc10_record_sale_marks_vehicle_unavailable`, `test_cannot_sell_twice_or_invalid`, `test_sold_vehicle_status_locked_and_not_archivable` | Pass |
| TC-11   | Reports             | `test_tc11_reports_match_data`, `test_csv_export_neutralises_formulas`, `test_tc11_staff_workflow` | Pass |
| TC-12   | Responsive layout   | Playwright `e2e/responsive.spec.js` (Pixel 7: no horizontal scroll, filters usable)       | Pass |
| TC-13   | Regression          | All three suites re-run after each change; e2e `demo.spec.js` covers the full scenario     | Pass |
