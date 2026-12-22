# Test summary

| Suite | Command | Result |
|-------|---------|--------|
| Backend (Django) | `cd backend && python manage.py test` | **122 run: 111 passed, 11 expected failures** |
| Frontend components (Vitest + Testing Library) | `cd frontend && npm test` | **52 passed** |
| End-to-end (Playwright, desktop + Pixel 7) | `cd frontend && npm run test:e2e` | **37 run: 33 passed, 4 expected failures** |

Recorded on 22 December 2026. No unexpected failures. An *expected failure* is a test for an open defect; the
defects (D-01 – D-13) are described in [`TESTING.md`](TESTING.md), Section 9. Backend coverage: **94%**.

The end-to-end suite runs the demonstration scenario from Section 18 of the project document in a real
browser against a freshly seeded database.

| Test ID | Area                | Automated tests (Django unless marked Vitest / e2e)                                        | Result |
|---------|---------------------|------------------------------------------------------------------------------------------|--------|
| TC-01   | Authentication      | `test_tc01_valid_login_and_logout`, `test_tc01_invalid_credentials_rejected`, `test_inactive_user_cannot_login`, `test_passwords_are_hashed`, `test_change_password_signs_out_other_sessions`, `test_csrf_required_for_login_and_writes`, `test_deactivation_ends_existing_session`; Vitest `client.test.js`; e2e *staff pages require login*; `test_change_password_validation`, `test_login_requires_both_fields`; Vitest `Login.test.jsx` | Pass; D-10 open |
| TC-02   | Authorization       | `test_tc02_visitor_cannot_access_staff_endpoints`, `test_staff_cannot_manage_staff_accounts`, `test_role_without_permission_is_denied`, `test_admin_cannot_deactivate_self`, `test_customer_cannot_be_changed_by_patch_or_without_permission`; Vitest `RequireAuth.test.jsx`; `test_staff_account_rules`; Vitest `StaffUsers.test.jsx`; e2e `staff.spec.js` | Pass |
| TC-03   | Create vehicle      | `test_tc03_create_vehicle`, `test_image_upload_and_validation`; `test_photo_management`, `test_photo_belongs_to_its_vehicle`, `test_photo_count_limits`; Vitest `VehicleForm.test.jsx` | Pass; D-01 open |
| TC-04   | Validation          | `test_tc04_validation`, `test_enquiry_validation`, `test_weak_password_rejected`         | Pass |
| TC-05   | Edit and archive    | `test_tc05_edit_and_archive`, `test_vehicles_cannot_be_deleted`, `test_cannot_manually_mark_sold`; `test_restore_only_archived`; e2e `staff.spec.js` | Pass |
| TC-06   | Public catalogue    | `test_tc06_only_published_available`, `test_vehicle_detail`; `test_filter_options_ignore_hidden_vehicles`; Vitest `VehicleDetail.test.jsx` | Pass |
| TC-07   | Search/filter       | `test_tc07_search_and_filters`, `test_invalid_filters_rejected`; Vitest `Catalogue.test.jsx`; `test_catalogue_year_make_sort_and_paging`, `test_staff_list_filters` | Pass; D-07 open |
| TC-08   | Enquiry submission  | `test_tc08_enquiry_stored_and_private`, `test_repeat_visitor_linked_to_same_customer`, `test_honeypot_blocks_bots`, `test_cannot_enquire_about_sold_vehicle`, `test_same_contact_different_name_is_not_merged`, `test_same_name_and_contact_is_merged`; `test_enquiry_filters`, `test_keep_suggested_customer_separate`; Vitest `EnquiryDetail.test.jsx` | Pass; D-09 open |
| TC-09   | Test-drive request  | `test_tc09_test_drive_pending`, `test_test_drive_rejects_past_and_out_of_hours`, `test_test_drive_confirm_complete`, `test_naive_times_are_showroom_local_time`, `test_public_config`; Vitest `ContactForms.test.jsx`, `showroom.test.js`; `test_test_drive_booking_limits`, `test_test_drive_filters` | Pass; D-04, D-08 open |
| TC-10   | Record sale         | `test_tc10_record_sale_marks_vehicle_unavailable`, `test_cannot_sell_twice_or_invalid`, `test_sold_vehicle_status_locked_and_not_archivable`; `test_sales_list_filters_and_immutability`; Vitest `Sales.test.jsx` | Pass; D-03 open |
| TC-11   | Reports             | `test_tc11_reports_match_data`, `test_csv_export_neutralises_formulas`, `test_tc11_staff_workflow`; Vitest `Reports.test.jsx`; e2e CSV download in `staff.spec.js` | Pass |
| TC-12   | Responsive layout   | Playwright `e2e/responsive.spec.js` (Pixel 7: no horizontal scroll, filters usable); `e2e/responsive-staff.spec.js` | Pass; D-13 open |
| TC-13   | Regression          | All three suites re-run after each change; e2e `demo.spec.js` covers the full scenario     | Pass |
| TC-14   | Accessibility       | Playwright `e2e/accessibility.spec.js` (axe on 16 pages, keyboard-only use); Vitest `ui.test.jsx` | Pass on 14 of 16 pages; D-12 open |
| TC-15   | Smoke               | `test_smoke.py` (SM-01 – SM-04)                                                          | Pass |
| TC-16   | Integration         | `test_integration.py` (IT-01 – IT-07)                                                    | Pass |
| TC-17   | Security            | `test_security.py` (ST-01 – ST-15)                                                       | Pass; D-02 open |
| TC-18   | Performance         | `test_performance.py` (PT-01 – PT-03)                                                    | Pass; D-06 open |
| TC-19   | Customers and roles | `test_customer_crud`, `test_customer_validation`, `test_customer_search_and_lookup`, `test_role_management`, `test_profile_update`, `test_staff_options_list_only_active_users` | Pass; D-05, D-11 open |

Unit tests for models and helpers are in `test_unit.py` (UT-01 – UT-18): all pass. User acceptance testing (UAT) and
the manual checklist are in `TESTING.md` and have not been recorded yet.
