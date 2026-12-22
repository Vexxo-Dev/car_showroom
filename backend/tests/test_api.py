"""Automated tests mapped to the test plan in the project document (TC-01 … TC-11, TC-13)."""
import io
import shutil
import tempfile
from datetime import timedelta
from decimal import Decimal

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient, APITestCase

from accounts.models import Permissions, Role, User
from crm.models import Customer, Enquiry, EnquiryStatus, TestDriveRequest, TestDriveStatus
from inventory.models import Vehicle, VehicleStatus
from sales.models import Sale

TEMP_MEDIA = tempfile.mkdtemp()


def make_vehicle(**kw):
    data = dict(make="Toyota", model="Corolla", year=2022, price=Decimal("18000"), mileage=20000,
                fuel_type="PETROL", transmission="AUTOMATIC")
    data.update(kw)
    return Vehicle.objects.create(**data)


def future_slot(days=2, hour=11):
    """A showroom slot ``days`` from now, moved to Saturday when it falls on the closing day (Friday)."""
    local = timezone.localtime(timezone.now() + timedelta(days=days))
    if local.weekday() == 4:
        local += timedelta(days=1)
    return local.replace(hour=hour, minute=0, second=0, microsecond=0)


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class BaseAPITest(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()  # reset throttling counters between tests
        self.admin_role = Role.objects.get(name=Role.ADMINISTRATOR)
        self.staff_role = Role.objects.get(name=Role.STAFF)
        self.admin = User.objects.create_user("admin", "admin@x.com", "Str0ng!Pass", role=self.admin_role, first_name="Ad")
        self.staff = User.objects.create_user("staff", "staff@x.com", "Str0ng!Pass", role=self.staff_role, first_name="St")

    def login(self, username="staff", password="Str0ng!Pass", client=None):
        client = client or self.client
        res = client.post("/api/auth/login/", {"username": username, "password": password}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        return res


class AuthenticationTests(BaseAPITest):
    def test_tc01_valid_login_and_logout(self):
        res = self.login()
        self.assertNotIn("token", res.data)  # credentials live only in the HttpOnly session cookie
        self.assertTrue(self.client.cookies["sessionid"]["httponly"])
        self.assertEqual(res.data["user"]["username"], "staff")
        self.assertNotIn(Permissions.MANAGE_STAFF, res.data["user"]["permissions"])
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 204)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)

    def test_tc01_invalid_credentials_rejected(self):
        res = self.client.post("/api/auth/login/", {"username": "staff", "password": "wrong"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertNotIn("sessionid", res.cookies)

    def test_inactive_user_cannot_login(self):
        self.staff.is_active = False
        self.staff.save()
        res = self.client.post("/api/auth/login/", {"username": "staff", "password": "Str0ng!Pass"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_passwords_are_hashed(self):
        self.assertTrue(User.objects.get(username="staff").password.startswith("pbkdf2_"))

    def test_change_password_signs_out_other_sessions(self):
        other = APIClient()
        self.login()
        self.login(client=other)
        res = self.client.post("/api/auth/change-password/",
                               {"old_password": "Str0ng!Pass", "new_password": "An0ther!Secret"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)  # this session survives
        self.assertEqual(other.get("/api/auth/me/").status_code, 401)        # other sessions end

    def test_csrf_required_for_login_and_writes(self):
        browser = APIClient(enforce_csrf_checks=True)
        res = browser.post("/api/auth/login/", {"username": "staff", "password": "Str0ng!Pass"}, format="json")
        self.assertEqual(res.status_code, 403)
        token = browser.get("/api/auth/csrf/").data["csrfToken"]
        res = browser.post("/api/auth/login/", {"username": "staff", "password": "Str0ng!Pass"}, format="json",
                           HTTP_X_CSRFTOKEN=token)
        self.assertEqual(res.status_code, 200)
        token = browser.cookies["csrftoken"].value  # rotated on login
        self.assertEqual(browser.post("/api/vehicles/", {}, format="json").status_code, 403)
        res = browser.post("/api/vehicles/", {}, format="json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(res.status_code, 400)  # passed CSRF, failed validation
        # Public forms need no session and therefore no CSRF token.
        res = browser.post("/api/public/enquiries/", {"full_name": "Jo Do", "email": "j@x.com",
                                                      "contact_method": "EMAIL", "message": "Hello there"}, format="json")
        self.assertEqual(res.status_code, 201)


class AuthorizationTests(BaseAPITest):
    def test_tc02_visitor_cannot_access_staff_endpoints(self):
        v = make_vehicle()
        for method, url in [("get", "/api/vehicles/"), ("post", "/api/vehicles/"), ("patch", f"/api/vehicles/{v.id}/"),
                            ("get", "/api/enquiries/"), ("get", "/api/customers/"), ("post", "/api/sales/"),
                            ("get", "/api/reports/dashboard/"), ("get", "/api/staff/")]:
            res = getattr(self.client, method)(url, {}, format="json")
            self.assertEqual(res.status_code, 401, f"{method} {url}")

    def test_staff_cannot_manage_staff_accounts(self):
        self.login()
        self.assertEqual(self.client.get("/api/staff/").status_code, 403)
        res = self.client.post("/api/staff/", {"username": "x", "first_name": "x", "email": "x@x.com",
                                               "password": "Str0ng!Pass1", "role": self.admin_role.id}, format="json")
        self.assertEqual(res.status_code, 403)

    def test_role_without_permission_is_denied(self):
        limited = Role.objects.create(name="Receptionist", permissions=[Permissions.MANAGE_ENQUIRIES])
        User.objects.create_user("rec", "rec@x.com", "Str0ng!Pass", role=limited)
        self.login("rec")
        self.assertEqual(self.client.get("/api/enquiries/").status_code, 200)
        self.assertEqual(self.client.get("/api/vehicles/").status_code, 403)
        self.assertEqual(self.client.post("/api/sales/", {}, format="json").status_code, 403)

    def test_admin_creates_and_deactivates_staff(self):
        self.login("admin")
        res = self.client.post("/api/staff/", {"username": "newbie", "first_name": "New", "email": "n@x.com",
                                               "password": "Str0ng!Pass1", "role": self.staff_role.id}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        uid = res.data["id"]
        res = self.client.patch(f"/api/staff/{uid}/", {"is_active": False}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertFalse(User.objects.get(pk=uid).is_active)
        self.assertEqual(self.client.delete(f"/api/staff/{uid}/").status_code, 405)

    def test_deactivation_ends_existing_session(self):
        staff_client = APIClient()
        self.login(client=staff_client)
        self.login("admin")
        self.client.patch(f"/api/staff/{self.staff.id}/", {"is_active": False}, format="json")
        self.assertEqual(staff_client.get("/api/auth/me/").status_code, 401)

    def test_admin_cannot_deactivate_self(self):
        self.login("admin")
        res = self.client.patch(f"/api/staff/{self.admin.id}/", {"is_active": False}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_weak_password_rejected(self):
        self.login("admin")
        res = self.client.post("/api/staff/", {"username": "weak", "first_name": "W", "email": "w@x.com",
                                               "password": "123", "role": self.staff_role.id}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("password", res.data)


class VehicleTests(BaseAPITest):
    payload = {"make": "Kia", "model": "Sportage", "year": 2023, "price": "25000.00", "mileage": 1000,
               "fuel_type": "DIESEL", "transmission": "AUTOMATIC", "description": "Nice"}

    def test_tc03_create_vehicle(self):
        self.login()
        res = self.client.post("/api/vehicles/", self.payload, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["status"], "AVAILABLE")
        self.assertTrue(any(v["id"] == res.data["id"] for v in self.client.get("/api/vehicles/").data["results"]))

    def test_tc04_validation(self):
        self.login()
        cases = [({"make": ""}, "make"), ({"price": "-5"}, "price"), ({"price": "0"}, "price"),
                 ({"year": 1800}, "year"), ({"year": timezone.now().year + 5}, "year"),
                 ({"fuel_type": "COAL"}, "fuel_type"), ({"mileage": -1}, "mileage")]
        for override, field in cases:
            res = self.client.post("/api/vehicles/", {**self.payload, **override}, format="json")
            self.assertEqual(res.status_code, 400, override)
            self.assertIn(field, res.data, override)
        res = self.client.post("/api/vehicles/", {"make": "X"}, format="json")
        self.assertEqual(res.status_code, 400)
        for f in ("model", "year", "price", "fuel_type", "transmission"):
            self.assertIn(f, res.data)

    def test_tc05_edit_and_archive(self):
        self.login()
        v = make_vehicle()
        res = self.client.patch(f"/api/vehicles/{v.id}/", {"price": "17500"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Decimal(res.data["price"]), Decimal("17500"))
        res = self.client.post(f"/api/vehicles/{v.id}/archive/")
        self.assertEqual(res.data["status"], "ARCHIVED")
        self.client.logout()
        self.assertEqual(self.client.get(f"/api/public/vehicles/{v.id}/").status_code, 404)

    def test_vehicles_cannot_be_deleted(self):
        self.login()
        v = make_vehicle()
        self.assertEqual(self.client.delete(f"/api/vehicles/{v.id}/").status_code, 405)

    def test_cannot_manually_mark_sold(self):
        self.login()
        v = make_vehicle()
        res = self.client.patch(f"/api/vehicles/{v.id}/", {"status": "SOLD"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_image_upload_and_validation(self):
        self.login()
        v = make_vehicle()
        buf = io.BytesIO()
        Image.new("RGB", (40, 30), "red").save(buf, format="PNG")
        upload = SimpleUploadedFile("car.png", buf.getvalue(), content_type="image/png")
        res = self.client.post(f"/api/vehicles/{v.id}/images/", {"image": upload}, format="multipart")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertTrue(res.data[0]["is_primary"])
        self.assertTrue(res.data[0]["alt_text"])
        bad = SimpleUploadedFile("evil.png", b"not an image", content_type="image/png")
        res = self.client.post(f"/api/vehicles/{v.id}/images/", {"image": bad}, format="multipart")
        self.assertEqual(res.status_code, 400)


class CatalogueTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.corolla = make_vehicle(make="Toyota", model="Corolla", year=2022, price=Decimal("18000"))
        self.golf = make_vehicle(make="Volkswagen", model="Golf", year=2020, price=Decimal("15000"),
                                 fuel_type="DIESEL", transmission="MANUAL")
        self.leaf = make_vehicle(make="Nissan", model="Leaf", year=2023, price=Decimal("30000"), fuel_type="ELECTRIC")
        make_vehicle(model="Sold", status=VehicleStatus.SOLD)
        make_vehicle(model="Archived", status=VehicleStatus.ARCHIVED)
        make_vehicle(model="Reserved", status=VehicleStatus.RESERVED)
        make_vehicle(model="Hidden", is_published=False)

    def ids(self, query=""):
        res = self.client.get(f"/api/public/vehicles/?{query}")
        self.assertEqual(res.status_code, 200, res.data)
        return {v["id"] for v in res.data["results"]}

    def test_tc06_only_published_available(self):
        self.assertEqual(self.ids(), {self.corolla.id, self.golf.id, self.leaf.id})

    def test_tc07_search_and_filters(self):
        self.assertEqual(self.ids("q=golf"), {self.golf.id})
        self.assertEqual(self.ids("q=toyota corolla"), {self.corolla.id})
        self.assertEqual(self.ids("min_price=16000&max_price=20000"), {self.corolla.id})
        self.assertEqual(self.ids("year=2023"), {self.leaf.id})
        self.assertEqual(self.ids("fuel_type=DIESEL"), {self.golf.id})
        self.assertEqual(self.ids("transmission=MANUAL"), {self.golf.id})
        self.assertEqual(self.ids("q=nothingmatches"), set())
        prices = [v["price"] for v in self.client.get("/api/public/vehicles/?sort=price_asc").data["results"]]
        self.assertEqual(prices, sorted(prices, key=Decimal))

    def test_invalid_filters_rejected(self):
        self.assertEqual(self.client.get("/api/public/vehicles/?min_price=abc").status_code, 400)
        self.assertEqual(self.client.get("/api/public/vehicles/?min_price=500&max_price=100").status_code, 400)
        self.assertEqual(self.client.get("/api/public/vehicles/?fuel_type=COAL").status_code, 400)

    def test_vehicle_detail(self):
        res = self.client.get(f"/api/public/vehicles/{self.corolla.id}/")
        self.assertEqual(res.status_code, 200)
        for key in ("description", "price", "images", "status", "mileage", "fuel_type", "transmission"):
            self.assertIn(key, res.data)
        self.assertNotIn("is_published", res.data)


class EnquiryTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.vehicle = make_vehicle()

    def test_tc08_enquiry_stored_and_private(self):
        res = self.client.post("/api/public/enquiries/", {
            "full_name": "Jane Visitor", "email": "jane@example.com", "phone": "", "contact_method": "EMAIL",
            "message": "Is it available?", "vehicle": self.vehicle.id}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(set(res.data.keys()), {"reference", "detail"})  # nothing private echoed back
        enquiry = Enquiry.objects.get(pk=res.data["reference"])
        self.assertEqual(enquiry.status, EnquiryStatus.NEW)
        self.assertEqual(enquiry.customer.email, "jane@example.com")
        # Not readable publicly
        self.assertEqual(self.client.get("/api/enquiries/").status_code, 401)
        self.assertEqual(self.client.get(f"/api/enquiries/{enquiry.id}/").status_code, 401)
        # Visible to staff
        self.login()
        self.assertEqual(self.client.get("/api/enquiries/").data["count"], 1)

    def test_enquiry_validation(self):
        res = self.client.post("/api/public/enquiries/", {"full_name": "", "contact_method": "EMAIL", "message": ""},
                               format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("full_name", res.data)
        self.assertIn("message", res.data)
        res = self.client.post("/api/public/enquiries/", {"full_name": "Jo Do", "contact_method": "PHONE",
                                                          "message": "Hello there"}, format="json")
        self.assertIn("phone", res.data)

    def test_repeat_visitor_linked_to_same_customer(self):
        for _ in range(2):
            self.client.post("/api/public/enquiries/", {"full_name": "Jane", "email": "JANE@example.com",
                                                        "contact_method": "EMAIL", "message": "Hello again"}, format="json")
        self.assertEqual(Customer.objects.count(), 1)

    def test_same_contact_different_name_is_not_merged(self):
        """Typing someone else's email must not attach your enquiry to their record."""
        victim = Customer.objects.create(full_name="Ahmed Hassan", email="ahmed@example.com")
        res = self.client.post("/api/public/enquiries/", {"full_name": "Someone Else", "email": "AHMED@example.com",
                                                          "contact_method": "EMAIL", "message": "Hello there"}, format="json")
        enquiry = Enquiry.objects.get(pk=res.data["reference"])
        self.assertNotEqual(enquiry.customer, victim)
        self.assertEqual(enquiry.suggested_customer, victim)
        self.assertEqual(victim.enquiries.count(), 0)
        # Staff confirm it really is the same person: enquiry moves, the temporary record is removed.
        temp_id = enquiry.customer_id
        self.login()
        res = self.client.get(f"/api/enquiries/{enquiry.id}/")
        self.assertEqual(res.data["suggested_customer_detail"]["id"], victim.id)
        res = self.client.post(f"/api/enquiries/{enquiry.id}/link-customer/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["customer"], victim.id)
        self.assertIsNone(res.data["suggested_customer_detail"])
        self.assertFalse(Customer.objects.filter(pk=temp_id).exists())

    def test_same_name_and_contact_is_merged(self):
        existing = Customer.objects.create(full_name="Ahmed  Hassan", email="ahmed@example.com")
        res = self.client.post("/api/public/enquiries/", {"full_name": "ahmed hassan", "email": "ahmed@example.com",
                                                          "contact_method": "EMAIL", "message": "Hello there"}, format="json")
        enquiry = Enquiry.objects.get(pk=res.data["reference"])
        self.assertEqual(enquiry.customer, existing)
        self.assertIsNone(enquiry.suggested_customer)

    def test_customer_cannot_be_changed_by_patch_or_without_permission(self):
        a = Customer.objects.create(full_name="A A", phone="+201000001")
        b = Customer.objects.create(full_name="B B", phone="+201000002")
        e = Enquiry.objects.create(customer=a, message="hello")
        limited = Role.objects.create(name="Receptionist", permissions=[Permissions.MANAGE_ENQUIRIES])
        User.objects.create_user("rec", "rec@x.com", "Str0ng!Pass", role=limited)
        self.login("rec")
        self.client.patch(f"/api/enquiries/{e.id}/", {"customer": b.id}, format="json")
        e.refresh_from_db()
        self.assertEqual(e.customer, a)
        res = self.client.post(f"/api/enquiries/{e.id}/link-customer/", {"customer": b.id}, format="json")
        self.assertEqual(res.status_code, 403)

    def test_naive_times_are_showroom_local_time(self):
        day = future_slot(days=3).date()
        res = self.client.post("/api/public/test-drives/", {
            "full_name": "Tom", "phone": "+20 100 000 0000", "contact_method": "PHONE", "vehicle": self.vehicle.id,
            "preferred_datetime": f"{day}T10:30"}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        td = TestDriveRequest.objects.get(pk=res.data["reference"])
        local = timezone.localtime(td.preferred_datetime)
        self.assertEqual((local.date(), local.hour, local.minute), (day, 10, 30))
        self.login()
        res = self.client.post(f"/api/test-drives/{td.id}/confirm/", {"confirmed_datetime": f"{day}T12:00"}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(timezone.localtime(TestDriveRequest.objects.get(pk=td.id).confirmed_datetime).hour, 12)

    def test_public_config(self):
        res = self.client.get("/api/public/config/")
        self.assertEqual(res.data["time_zone"], "Africa/Cairo")
        self.assertEqual((res.data["opening_hour"], res.data["closing_hour"]), (9, 20))
        self.assertEqual(res.data["closed_days"], ["friday"])

    def test_honeypot_blocks_bots(self):
        res = self.client.post("/api/public/enquiries/", {"full_name": "Bot", "email": "b@b.com", "contact_method": "EMAIL",
                                                          "message": "spam spam", "website": "http://spam"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertFalse(Enquiry.objects.exists())

    def test_cannot_enquire_about_sold_vehicle(self):
        sold = make_vehicle(status=VehicleStatus.SOLD)
        res = self.client.post("/api/public/enquiries/", {"full_name": "Jane", "email": "j@x.com", "contact_method": "EMAIL",
                                                          "message": "Hello there", "vehicle": sold.id}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_tc09_test_drive_pending(self):
        when = future_slot()
        res = self.client.post("/api/public/test-drives/", {
            "full_name": "Tom Driver", "phone": "+20 100 000 0000", "contact_method": "PHONE",
            "vehicle": self.vehicle.id, "preferred_datetime": when.isoformat()}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        td = TestDriveRequest.objects.get(pk=res.data["reference"])
        self.assertEqual(td.request_status, TestDriveStatus.PENDING)
        self.assertEqual(td.preferred_datetime, when)

    def test_test_drive_rejects_past_and_out_of_hours(self):
        base = {"full_name": "Tom", "phone": "+20 100 000 0000", "contact_method": "PHONE", "vehicle": self.vehicle.id}
        past = timezone.now() - timedelta(days=1)
        res = self.client.post("/api/public/test-drives/", {**base, "preferred_datetime": past.isoformat()}, format="json")
        self.assertIn("preferred_datetime", res.data)
        night = future_slot(hour=23)
        res = self.client.post("/api/public/test-drives/", {**base, "preferred_datetime": night.isoformat()}, format="json")
        self.assertIn("preferred_datetime", res.data)

    def test_tc11_staff_workflow(self):
        e = Enquiry.objects.create(customer=Customer.objects.create(full_name="A B", phone="+201000000"), message="hi")
        self.login()
        res = self.client.patch(f"/api/enquiries/{e.id}/", {"assigned_to": self.staff.id}, format="json")
        self.assertEqual(res.data["status"], "IN_PROGRESS")
        res = self.client.patch(f"/api/enquiries/{e.id}/", {"status": "CLOSED"}, format="json")
        self.assertEqual(res.data["status"], "CLOSED")
        self.assertIsNotNone(res.data["closed_at"])

    def test_test_drive_confirm_complete(self):
        td = TestDriveRequest.objects.create(customer=Customer.objects.create(full_name="A B", phone="+201000000"),
                                             vehicle=self.vehicle, preferred_datetime=future_slot())
        self.login()
        res = self.client.post(f"/api/test-drives/{td.id}/confirm/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["request_status"], "CONFIRMED")
        self.assertEqual(res.data["assigned_to"], self.staff.id)
        res = self.client.post(f"/api/test-drives/{td.id}/complete/")
        self.assertEqual(res.data["request_status"], "COMPLETED")
        res = self.client.post(f"/api/test-drives/{td.id}/cancel/")
        self.assertEqual(res.status_code, 400)
        # Test drives are separate from general enquiries
        self.assertEqual(self.client.get("/api/enquiries/").data["count"], 0)


class SaleAndReportTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.vehicle = make_vehicle(price=Decimal("20000"))
        self.customer = Customer.objects.create(full_name="Buyer One", email="b@x.com")

    def test_tc10_record_sale_marks_vehicle_unavailable(self):
        self.login()
        res = self.client.post("/api/sales/", {"vehicle": self.vehicle.id, "customer": self.customer.id,
                                               "final_price": "19500", "sale_date": str(timezone.localdate())},
                               format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["staff"], self.staff.id)
        self.vehicle.refresh_from_db()
        self.assertEqual(self.vehicle.status, VehicleStatus.SOLD)
        self.client.logout()
        self.assertEqual(self.client.get("/api/public/vehicles/").data["count"], 0)
        # Customer purchase history
        self.login()
        detail = self.client.get(f"/api/customers/{self.customer.id}/").data
        self.assertEqual(len(detail["purchases"]), 1)

    def test_cannot_sell_twice_or_invalid(self):
        self.login()
        ok = self.client.post("/api/sales/", {"vehicle": self.vehicle.id, "customer": self.customer.id,
                                              "final_price": "19500"}, format="json")
        self.assertEqual(ok.status_code, 201)
        again = self.client.post("/api/sales/", {"vehicle": self.vehicle.id, "customer": self.customer.id,
                                                 "final_price": "19500"}, format="json")
        self.assertEqual(again.status_code, 400)
        other = make_vehicle()
        for bad in ({"final_price": "-1"}, {"sale_date": str(timezone.localdate() + timedelta(days=3))}):
            res = self.client.post("/api/sales/", {"vehicle": other.id, "customer": self.customer.id,
                                                   "final_price": "100", **bad}, format="json")
            self.assertEqual(res.status_code, 400, bad)
        other.refresh_from_db()
        self.assertEqual(other.status, VehicleStatus.AVAILABLE)  # NFR-05: no partial changes

    def test_sold_vehicle_status_locked_and_not_archivable(self):
        Sale.record(vehicle=self.vehicle, customer=self.customer, staff=self.staff, final_price=Decimal("1"))
        self.login()
        self.assertEqual(self.client.patch(f"/api/vehicles/{self.vehicle.id}/", {"status": "AVAILABLE"},
                                           format="json").status_code, 400)
        self.assertEqual(self.client.post(f"/api/vehicles/{self.vehicle.id}/archive/").status_code, 400)

    def test_customer_with_history_cannot_be_deleted(self):
        Sale.record(vehicle=self.vehicle, customer=self.customer, staff=self.staff, final_price=Decimal("1"))
        self.login()
        self.assertEqual(self.client.delete(f"/api/customers/{self.customer.id}/").status_code, 409)

    def test_tc11_reports_match_data(self):
        today = timezone.localdate()
        v2, v3 = make_vehicle(), make_vehicle()
        make_vehicle(status=VehicleStatus.ARCHIVED)
        Sale.record(vehicle=self.vehicle, customer=self.customer, staff=self.staff, final_price=Decimal("10000"),
                    sale_date=today)
        Sale.record(vehicle=v2, customer=self.customer, staff=self.admin, final_price=Decimal("5000"),
                    sale_date=today - timedelta(days=10))
        Sale.record(vehicle=v3, customer=self.customer, staff=self.admin, final_price=Decimal("7000"),
                    sale_date=today - timedelta(days=100))
        Enquiry.objects.create(customer=self.customer, message="x")
        Enquiry.objects.create(customer=self.customer, message="y", status=EnquiryStatus.CLOSED)
        TestDriveRequest.objects.create(customer=self.customer, vehicle=make_vehicle(), preferred_datetime=future_slot())
        self.login()
        counts = self.client.get("/api/reports/dashboard/").data["counts"]
        self.assertEqual(counts["available_vehicles"], 1)
        self.assertEqual(counts["sold_vehicles"], 3)
        self.assertEqual(counts["archived_vehicles"], 1)
        self.assertEqual(counts["open_enquiries"], 1)
        self.assertEqual(counts["pending_test_drives"], 1)
        rep = self.client.get(f"/api/reports/sales/?from={today - timedelta(days=30)}&to={today}").data
        self.assertEqual(rep["total_sales"], 2)
        self.assertEqual(Decimal(rep["total_revenue"]), Decimal("15000"))
        self.assertEqual(self.client.get("/api/reports/sales/?from=2030-01-01&to=2020-01-01").status_code, 400)
        csv_res = self.client.get(f"/api/reports/sales/export/?from={today - timedelta(days=30)}&to={today}")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("text/csv", csv_res["Content-Type"])
        self.assertIn("15000", csv_res.content.decode())

    def test_csv_export_neutralises_formulas(self):
        evil = Customer.objects.create(full_name="=HYPERLINK(\"x\")", phone="+201000000")
        Sale.record(vehicle=self.vehicle, customer=evil, staff=self.staff, final_price=Decimal("1"))
        self.login()
        body = self.client.get("/api/reports/sales/export/").content.decode()
        self.assertIn("'=HYPERLINK", body)
