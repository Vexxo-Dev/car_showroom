# File path: backend/tests/test_known_defects.py
"""Open defects found by testing (see the defect log in docs/TESTING.md, section 9).

Each test states the CORRECT behaviour and is marked ``expectedFailure`` because the application does
not do it yet. After a defect is fixed its test reports "unexpected success": remove the decorator and
the test becomes a normal regression test. D-06 (performance) is in test_performance.py.
"""
import logging
from datetime import timedelta
from decimal import Decimal
from unittest import expectedFailure

from django.utils import timezone

from crm.models import Customer, Enquiry, EnquiryStatus, TestDriveRequest, TestDriveStatus
from inventory.models import VehicleImage
from sales.models import Sale

from .test_api import BaseAPITest, future_slot, make_vehicle


class KnownDefectTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        logging.disable(logging.CRITICAL)  # these requests log a traceback on purpose
        self.addCleanup(logging.disable, logging.NOTSET)
        self.vehicle = make_vehicle()
        self.customer = Customer.objects.create(full_name="A B", phone="+201000000")

    def make_drive(self):
        """Create a pending test-drive request."""
        return TestDriveRequest.objects.create(customer=self.customer, vehicle=self.vehicle,
                                               preferred_datetime=future_slot())

    def test_d01_main_photo_can_be_deleted(self):
        main = VehicleImage.objects.create(vehicle=self.vehicle, image="main.jpg", is_primary=True)
        other = VehicleImage.objects.create(vehicle=self.vehicle, image="other.jpg")
        self.login()
        res = self.client.delete(f"/api/vehicles/{self.vehicle.id}/images/{main.id}/")
        self.assertEqual(res.status_code, 204)
        self.assertEqual([(i.id, i.is_primary) for i in self.vehicle.images.all()], [(other.id, True)])

    def test_d02_rate_limit_ignores_forged_forwarded_header(self):
        codes = [self.client.post("/api/auth/login/", {"username": "staff", "password": "x"}, format="json",
                                  HTTP_X_FORWARDED_FOR=f"10.0.0.{i}").status_code for i in range(11)]
        self.assertEqual(codes[-1], 429)

    def test_d03_sale_closes_the_linked_test_drive(self):
        drive = self.make_drive()
        self.login()
        res = self.client.post("/api/sales/", {"vehicle": self.vehicle.id, "customer": self.customer.id,
                                               "enquiry": drive.id, "final_price": "10"}, format="json")
        self.assertEqual(res.status_code, 201)
        drive.refresh_from_db()
        self.assertEqual((drive.request_status, drive.status), (TestDriveStatus.CANCELLED, EnquiryStatus.CLOSED))

    def test_d03_drive_that_took_place_is_completed_by_the_sale(self):
        drive = self.make_drive()
        drive.confirm()
        drive.confirmed_datetime = timezone.now() - timedelta(hours=1)
        drive.save()
        Sale.record(vehicle=self.vehicle, customer=self.customer, staff=self.staff, final_price=Decimal("10"),
                    enquiry=Enquiry.objects.get(pk=drive.pk))
        drive.refresh_from_db()
        self.assertEqual(drive.request_status, TestDriveStatus.COMPLETED)

    def test_d04_test_drive_rejected_on_friday(self):
        slot = future_slot()
        slot += timedelta(days=(4 - slot.weekday()) % 7)
        res = self.client.post("/api/public/test-drives/", {
            "full_name": "Tom", "phone": "+20 100 000 0000", "contact_method": "PHONE", "vehicle": self.vehicle.id,
            "preferred_datetime": slot.isoformat()}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("closed on Friday", str(res.data["preferred_datetime"]))

    def test_d05_profile_email_must_be_unique(self):
        self.login()
        res = self.client.patch("/api/auth/me/", {"email": self.admin.email.upper()}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("email", res.data)
        own = self.client.patch("/api/auth/me/", {"email": self.staff.email}, format="json")
        self.assertEqual(own.status_code, 200)  # keeping your own address is fine

    def test_d07_nan_price_filter_is_a_validation_error(self):
        for value in ("NaN", "sNaN", "Infinity", "-Infinity"):
            with self.subTest(value=value):
                res = self.client.get(f"/api/public/vehicles/?min_price={value}")
                self.assertEqual(res.status_code, 400)
                self.assertIn("min_price", res.data)

    def test_d08_impossible_date_is_a_validation_error(self):
        drive = self.make_drive()
        self.login()
        for value in ("2027-13-45T10:00", "garbage", 5):
            with self.subTest(value=value):
                res = self.client.post(f"/api/test-drives/{drive.id}/confirm/", {"confirmed_datetime": value},
                                       format="json")
                self.assertEqual(res.status_code, 400)
                self.assertIn("confirmed_datetime", res.data)

    def test_d09_link_customer_with_text_id_is_a_validation_error(self):
        enquiry = Enquiry.objects.create(customer=self.customer, message="hello")
        self.login()
        res = self.client.post(f"/api/enquiries/{enquiry.id}/link-customer/", {"customer": "abc"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_d10_login_with_non_text_username_is_a_validation_error(self):
        for body in ({"username": 123, "password": "x"}, {"username": "staff", "password": 123}, [1]):
            with self.subTest(body=body):
                self.assertEqual(self.client.post("/api/auth/login/", body, format="json").status_code, 400)

    def test_d11_role_permissions_must_be_a_list(self):
        self.login("admin")
        for value in (5, "abc", [1], [["sales.record"]]):
            with self.subTest(value=value):
                res = self.client.post("/api/roles/", {"name": "Broken", "permissions": value}, format="json")
                self.assertEqual(res.status_code, 400)
                self.assertIn("permissions", res.data)
