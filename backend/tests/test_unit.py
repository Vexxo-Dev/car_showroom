# File path: backend/tests/test_unit.py
"""Unit tests (UT): models and helper functions tested directly, without HTTP."""
from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.exceptions import ValidationError as ApiValidationError
from rest_framework.serializers import ValidationError as SerializerValidationError

from accounts.models import Permissions, Role, User
from crm.models import ContactMethod, Customer, Enquiry, EnquiryStatus, TestDriveRequest, TestDriveStatus
from crm.serializers import clean_phone
from inventory.models import VehicleImage, VehicleStatus, validate_vehicle_year, vehicle_image_path
from sales.models import Sale
from sales.reports import sales_summary
from sales.views import _safe, parse_range

from .test_api import future_slot, make_vehicle


class HelperTests(SimpleTestCase):
    def test_ut01_year_limits(self):
        next_year = timezone.now().year + 1
        for year in (1900, next_year):
            validate_vehicle_year(year)
        for year in (1899, next_year + 1):
            with self.subTest(year=year), self.assertRaises(ValidationError):
                validate_vehicle_year(year)

    def test_ut02_phone_format(self):
        self.assertEqual(clean_phone("  +20 100 111 2233 "), "+20 100 111 2233")
        self.assertEqual(clean_phone(None), "")
        for bad in ("abc", "123", "+20 100 <script>", "1" * 21):
            with self.subTest(phone=bad), self.assertRaises(SerializerValidationError):
                clean_phone(bad)

    def test_ut03_name_normalisation(self):
        self.assertEqual(Customer.normalise_name("  Ahmed   HASSAN "), "ahmed hassan")
        self.assertEqual(Customer.normalise_name(None), "")

    def test_ut04_csv_cells_are_neutralised(self):
        for text in ("=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"):
            with self.subTest(text=text):
                self.assertEqual(_safe(text), "'" + text)
        self.assertEqual(_safe("Ahmed"), "Ahmed")
        self.assertEqual(_safe(None), "")

    def test_ut05_report_range(self):
        today = timezone.localdate()
        self.assertEqual(parse_range({}), (today - timedelta(days=29), today))
        for bad in ({"from": "22/12/2026"}, {"from": "2026-02-30"}, {"from": "2026-02-02", "to": "2026-02-01"},
                    {"from": "2010-01-01", "to": "2020-01-01"}):
            with self.subTest(params=bad), self.assertRaises(ApiValidationError):
                parse_range(bad)

    def test_ut06_uploaded_file_name_is_replaced(self):
        path = vehicle_image_path(VehicleImage(vehicle_id=7), "../../secret name.PNG")
        self.assertRegex(path, r"^vehicles/7/[0-9a-f]{32}\.png$")


class RoleAndUserTests(TestCase):
    def test_ut07_role_permissions(self):
        role = Role(name="Temp")
        role.add_permission(Permissions.RECORD_SALES)
        role.add_permission(Permissions.RECORD_SALES)
        self.assertEqual(role.permissions, [Permissions.RECORD_SALES])
        role.remove_permission(Permissions.RECORD_SALES)
        self.assertEqual(role.permissions, [])
        with self.assertRaises(ValueError):
            role.add_permission("cars.fly")

    def test_ut08_user_permission_rules(self):
        limited = Role.objects.create(name="Receptionist", permissions=[Permissions.MANAGE_ENQUIRIES])
        user = User(username="u", role=limited)
        self.assertTrue(user.has_permission(Permissions.MANAGE_ENQUIRIES))
        self.assertFalse(user.has_permission(Permissions.RECORD_SALES))
        self.assertEqual(user.permission_codes(), [Permissions.MANAGE_ENQUIRIES])
        self.assertFalse(User(username="none").has_permission(Permissions.MANAGE_ENQUIRIES))
        admin = User(username="a", role=Role.objects.get(name=Role.ADMINISTRATOR))
        self.assertTrue(all(admin.has_permission(code) for code in Permissions.CODES))
        admin.is_active = False
        self.assertFalse(admin.has_permission(Permissions.MANAGE_STAFF))


class VehicleModelTests(TestCase):
    def test_ut09_archive_rules(self):
        vehicle = make_vehicle()
        self.assertTrue(vehicle.is_available())
        vehicle.archive()
        vehicle.refresh_from_db()
        self.assertEqual(vehicle.status, VehicleStatus.ARCHIVED)
        with self.assertRaises(ValidationError):
            make_vehicle(status=VehicleStatus.SOLD).archive()

    def test_ut10_primary_image(self):
        vehicle = make_vehicle()
        self.assertIsNone(vehicle.primary_image)
        first = VehicleImage.objects.create(vehicle=vehicle, image="a.jpg", is_primary=True)
        second = VehicleImage.objects.create(vehicle=vehicle, image="b.jpg", is_primary=True)
        first.refresh_from_db()
        self.assertFalse(first.is_primary)  # only one main photo at a time
        self.assertEqual(vehicle.primary_image, second)
        self.assertEqual(second.alt_text, "2022 Toyota Corolla photo")


class CustomerModelTests(TestCase):
    def test_ut11_contact_details_required(self):
        with self.assertRaises(ValidationError):
            Customer(full_name="No Contact").clean()
        with self.assertRaises(ValidationError):
            Customer(full_name="E", phone="+201000000", preferred_contact=ContactMethod.EMAIL).clean()
        with self.assertRaises(ValidationError):
            Customer(full_name="W", email="w@x.com", preferred_contact=ContactMethod.WHATSAPP).clean()
        # The database refuses it too, even when model validation is skipped.
        with self.assertRaises(IntegrityError), transaction.atomic():
            Customer.objects.create(full_name="No Contact")

    def test_ut12_matching_fills_missing_contact(self):
        existing = Customer.objects.create(full_name="Mona Adel", email="mona@x.com")
        customer, suggested = Customer.match_or_create(
            full_name="mona  adel", email="MONA@x.com", phone="+20 100 111 2233", preferred_contact=ContactMethod.EMAIL)
        self.assertEqual((customer, suggested), (existing, None))
        existing.refresh_from_db()
        self.assertEqual(existing.phone, "+20 100 111 2233")


class TestDriveModelTests(TestCase):
    def setUp(self):
        self.drive = TestDriveRequest.objects.create(
            customer=Customer.objects.create(full_name="A B", phone="+201000000"), vehicle=make_vehicle(),
            preferred_datetime=future_slot())

    def test_ut13_allowed_transitions(self):
        with self.assertRaises(ValidationError):
            self.drive.complete()  # PENDING cannot jump to COMPLETED
        self.drive.confirm()
        self.assertEqual(self.drive.confirmed_datetime, self.drive.preferred_datetime)
        self.assertEqual(self.drive.status, EnquiryStatus.CONTACTED)
        self.drive.reschedule(future_slot(days=4))
        self.assertEqual(self.drive.confirmed_datetime, future_slot(days=4))
        self.drive.cancel()
        self.assertEqual(self.drive.request_status, TestDriveStatus.CANCELLED)
        self.assertIsNotNone(self.drive.closed_at)
        for action in (self.drive.confirm, self.drive.complete, self.drive.cancel):
            with self.subTest(action=action.__name__), self.assertRaises(ValidationError):
                action()

    def test_ut14_cannot_confirm_in_the_past(self):
        with self.assertRaises(ValidationError):
            self.drive.confirm(timezone.now() - timedelta(minutes=1))
        self.assertEqual(self.drive.request_status, TestDriveStatus.PENDING)


class SaleModelTests(TestCase):
    def setUp(self):
        self.staff = User.objects.create_user("s", "s@x.com", "Str0ng!Pass")
        self.customer = Customer.objects.create(full_name="Buyer", phone="+201000000")

    def test_ut15_reserved_vehicle_can_be_sold(self):
        vehicle = make_vehicle(status=VehicleStatus.RESERVED)
        sale = Sale.record(vehicle=vehicle, customer=self.customer, staff=self.staff, final_price=Decimal("1"))
        vehicle.refresh_from_db()
        self.assertEqual((vehicle.status, sale.sale_date), (VehicleStatus.SOLD, timezone.localdate()))

    def test_ut16_failed_sale_changes_nothing(self):
        vehicle = make_vehicle()
        with self.assertRaises(ValidationError):
            Sale.record(vehicle=vehicle, customer=self.customer, staff=self.staff, final_price=Decimal("0"))
        with self.assertRaises(ValidationError):
            Sale.record(vehicle=make_vehicle(status=VehicleStatus.ARCHIVED), customer=self.customer, staff=self.staff,
                        final_price=Decimal("10"))
        vehicle.refresh_from_db()
        self.assertEqual(vehicle.status, VehicleStatus.AVAILABLE)
        self.assertFalse(Sale.objects.exists())

    def test_ut17_report_calculations(self):
        today = timezone.localdate()
        empty = sales_summary(today, today)
        self.assertEqual((empty.total_sales, empty.total_revenue, empty.average_price), (0, 0, 0))
        for make, price in (("Kia", "100"), ("Kia", "101"), ("BMW", "99")):
            Sale.record(vehicle=make_vehicle(make=make), customer=self.customer, staff=self.staff,
                        final_price=Decimal(price))
        report = sales_summary(today, today)
        self.assertEqual((report.total_sales, report.total_revenue, report.average_price),
                         (3, Decimal("300"), Decimal("100.00")))
        self.assertEqual([(r["make"], r["count"], r["revenue"]) for r in report.by_make],
                         [("Kia", 2, Decimal("201")), ("BMW", 1, Decimal("99"))])
        self.assertEqual(report.by_month[0]["month"], today.strftime("%Y-%m"))
        self.assertEqual(report.by_staff[0]["staff"], "s")  # falls back to the username

    def test_ut18_enquiry_status_dates(self):
        enquiry = Enquiry.objects.create(customer=self.customer, message="hello")
        enquiry.update_status(EnquiryStatus.CLOSED)
        self.assertIsNotNone(enquiry.closed_at)
        enquiry.update_status(EnquiryStatus.IN_PROGRESS)  # re-opened
        self.assertIsNone(enquiry.closed_at)
