# File path: backend/tests/test_api_extended.py
"""Functional API tests for the endpoints and branches that test_api.py does not reach."""
import io

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from accounts.models import Permissions, Role, User
from crm.models import Customer, Enquiry, TestDriveRequest
from inventory.models import VehicleStatus

from .test_api import BaseAPITest, future_slot, make_vehicle


def image_file(name="car.png", fmt="PNG"):
    """Return a small valid image as an upload."""
    buf = io.BytesIO()
    Image.new("RGB", (20, 20), "blue").save(buf, format=fmt)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=f"image/{fmt.lower()}")


class ProfileAndStaffApiTests(BaseAPITest):
    def test_profile_update(self):
        self.login()
        res = self.client.patch("/api/auth/me/", {"first_name": "Hany", "phone": "+20 100"}, format="json")
        self.assertEqual((res.status_code, res.data["full_name"], res.data["phone"]), (200, "Hany", "+20 100"))

    def test_change_password_validation(self):
        self.login()
        for body, field in (({"old_password": "wrong", "new_password": "An0ther!Secret"}, "old_password"),
                            ({"old_password": "Str0ng!Pass", "new_password": "12345678"}, "new_password")):
            res = self.client.post("/api/auth/change-password/", body, format="json")
            self.assertEqual(res.status_code, 400)
            self.assertIn(field, res.data)

    def test_login_requires_both_fields(self):
        for body in ({}, {"username": "staff"}, {"password": "x"}):
            self.assertEqual(self.client.post("/api/auth/login/", body, format="json").status_code, 400)

    def test_staff_account_rules(self):
        self.login("admin")
        new = {"username": "n", "first_name": "N", "email": "STAFF@x.com", "password": "Str0ng!Pass1",
               "role": self.staff_role.id}
        self.assertIn("email", self.client.post("/api/staff/", new, format="json").data)  # duplicate, any case
        new.update(email="n@x.com", password="")
        self.assertIn("password", self.client.post("/api/staff/", new, format="json").data)
        res = self.client.patch(f"/api/staff/{self.admin.id}/", {"role": self.staff_role.id}, format="json")
        self.assertIn("role", res.data)  # an administrator cannot demote themselves
        self.assertEqual([u["username"] for u in self.client.get("/api/staff/?search=staff").data["results"]], ["staff"])

    def test_staff_options_list_only_active_users(self):
        User.objects.create_user("gone", "g@x.com", "Str0ng!Pass", role=self.staff_role, is_active=False)
        self.login()
        self.assertEqual({u["id"] for u in self.client.get("/api/staff-options/").data}, {self.admin.id, self.staff.id})

    def test_role_management(self):
        self.login("admin")
        self.assertEqual({p["code"] for p in self.client.get("/api/permissions/").data}, set(Permissions.CODES))
        res = self.client.post("/api/roles/", {"name": "Bad", "permissions": ["cars.fly"]}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post("/api/roles/", {"name": "Cashier", "permissions": [Permissions.RECORD_SALES]}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(self.client.delete(f"/api/roles/{res.data['id']}/").status_code, 204)
        self.assertEqual(self.client.delete(f"/api/roles/{self.staff_role.id}/").status_code, 409)  # still in use
        self.assertEqual(self.client.delete(f"/api/roles/{self.admin_role.id}/").status_code, 400)
        res = self.client.patch(f"/api/roles/{self.admin_role.id}/", {"name": "Boss"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertTrue(Role.objects.filter(name=Role.ADMINISTRATOR).exists())


class VehicleApiTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.vehicle = make_vehicle()
        self.images_url = f"/api/vehicles/{self.vehicle.id}/images/"
        self.login()

    def upload(self, *files):
        return self.client.post(self.images_url, {"image": list(files)}, format="multipart")

    def test_photo_management(self):
        first, second = self.upload(image_file(), image_file("b.jpg", "JPEG")).data
        self.assertEqual((first["is_primary"], second["is_primary"]), (True, False))
        res = self.client.patch(f"{self.images_url}{second['id']}/", {"is_primary": True}, format="json")
        self.assertTrue(res.data["is_primary"])
        self.assertEqual(self.vehicle.images.filter(is_primary=True).count(), 1)
        self.assertEqual(self.client.delete(f"{self.images_url}{first['id']}/").status_code, 204)
        self.assertEqual(self.vehicle.images.get().id, second["id"])

    def test_photo_belongs_to_its_vehicle(self):
        photo = self.upload(image_file()).data[0]
        other = make_vehicle()
        self.assertEqual(self.client.delete(f"/api/vehicles/{other.id}/images/{photo['id']}/").status_code, 404)

    def test_photo_count_limits(self):
        self.assertEqual(self.client.post(self.images_url, {}, format="multipart").status_code, 400)
        self.assertEqual(self.upload(*[image_file() for _ in range(11)]).status_code, 400)

    def test_restore_only_archived(self):
        self.assertEqual(self.client.post(f"/api/vehicles/{self.vehicle.id}/restore/").status_code, 400)

    def test_staff_list_filters(self):
        hidden = make_vehicle(is_published=False)
        reserved = make_vehicle(status=VehicleStatus.RESERVED)

        def ids(query):
            return {v["id"] for v in self.client.get(f"/api/vehicles/?{query}").data["results"]}

        self.assertEqual(ids("status=RESERVED"), {reserved.id})
        self.assertEqual(ids("is_published=false"), {hidden.id})
        self.assertEqual(self.client.get("/api/vehicles/?status=BROKEN").status_code, 400)

    def test_catalogue_year_make_sort_and_paging(self):
        for year in range(2001, 2016):
            make_vehicle(make="Mazda", model=f"M{year}", year=year)
        base = "/api/public/vehicles/?make=mazda"
        res = self.client.get(f"{base}&sort=year_asc").data
        self.assertEqual((res["count"], len(res["results"]), res["results"][0]["year"]), (15, 12, 2001))
        self.assertEqual(len(self.client.get(f"{base}&page=2").data["results"]), 3)
        self.assertEqual(self.client.get(f"{base}&page=99").status_code, 404)
        years = {v["year"] for v in self.client.get(f"{base}&min_year=2003&max_year=2005").data["results"]}
        self.assertEqual(years, {2003, 2004, 2005})
        for bad in ("year=abc", "min_price=-1", "transmission=FLYING"):
            self.assertEqual(self.client.get(f"/api/public/vehicles/?{bad}").status_code, 400, bad)

    def test_filter_options_ignore_hidden_vehicles(self):
        make_vehicle(make="Secret", year=1990, is_published=False)
        data = self.client.get("/api/public/filters/").data
        self.assertEqual((data["makes"], data["min_year"]), (["Toyota"], 2022))


class CrmApiTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.customer = Customer.objects.create(full_name="Mona Adel", email="mona@x.com", phone="+201000001")
        self.login()

    def test_customer_crud(self):
        body = {"full_name": "Karim Fathy", "phone": "+20 111 666 7788", "preferred_contact": "WHATSAPP"}
        res = self.client.post("/api/customers/", body, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        url = f"/api/customers/{res.data['id']}/"
        self.assertEqual(self.client.patch(url, {"notes": "VIP"}, format="json").data["notes"], "VIP")
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_customer_validation(self):
        for body, field in (({"full_name": "X Y", "phone": "abc"}, "phone"),
                            ({"full_name": "X Y", "email": "MONA@x.com", "preferred_contact": "EMAIL"}, "email"),
                            ({"full_name": "X Y", "email": "x@x.com", "preferred_contact": "PHONE"}, "phone")):
            res = self.client.post("/api/customers/", body, format="json")
            self.assertEqual(res.status_code, 400, body)
            self.assertIn(field, res.data)
        # Saving a customer without changing the email is not a duplicate.
        self.assertEqual(self.client.patch(f"/api/customers/{self.customer.id}/", {"email": "mona@x.com"},
                                           format="json").status_code, 200)

    def test_customer_search_and_lookup(self):
        Customer.objects.create(full_name="Omar", phone="+201000002")
        for url in ("/api/customers/?search=mona", "/api/customers/lookup/?search=000001"):
            data = self.client.get(url).data
            rows = data["results"] if isinstance(data, dict) else data
            self.assertEqual([c["id"] for c in rows], [self.customer.id], url)

    def test_enquiry_filters(self):
        mine = Enquiry.objects.create(customer=self.customer, message="price?", assigned_to=self.staff)
        free = Enquiry.objects.create(customer=self.customer, message="colour?")
        closed = Enquiry.objects.create(customer=self.customer, message="bye", status="CLOSED")

        def ids(query):
            return {e["id"] for e in self.client.get(f"/api/enquiries/?{query}").data["results"]}

        self.assertEqual(ids("assigned_to=me"), {mine.id})
        self.assertEqual(ids("assigned_to=none"), {free.id, closed.id})
        self.assertEqual(ids("status=OPEN"), {mine.id, free.id})
        self.assertEqual(ids("status=CLOSED"), {closed.id})
        self.assertEqual(ids("search=colour"), {free.id})
        self.assertEqual(self.client.get("/api/enquiries/?status=LOST").status_code, 400)

    def test_test_drive_filters(self):
        drive = TestDriveRequest.objects.create(customer=self.customer, vehicle=make_vehicle(),
                                                preferred_datetime=future_slot())
        self.assertEqual(self.client.get("/api/test-drives/?request_status=PENDING").data["results"][0]["id"], drive.id)
        self.assertEqual(self.client.get("/api/test-drives/?request_status=CANCELLED").data["count"], 0)
        self.assertEqual(self.client.get("/api/test-drives/?request_status=LOST").status_code, 400)

    def test_test_drive_booking_limits(self):
        body = {"full_name": "Tom", "phone": "+20 100 000 0000", "contact_method": "PHONE", "vehicle": make_vehicle().id}
        too_far = {**body, "preferred_datetime": future_slot(days=95).isoformat()}
        self.assertIn("preferred_datetime", self.client.post("/api/public/test-drives/", too_far, format="json").data)
        no_car = {**body, "vehicle": None, "preferred_datetime": future_slot().isoformat()}
        self.assertIn("vehicle", self.client.post("/api/public/test-drives/", no_car, format="json").data)

    def test_keep_suggested_customer_separate(self):
        temp = Customer.objects.create(full_name="M. Adel", email="mona@x.com")
        enquiry = Enquiry.objects.create(customer=temp, suggested_customer=self.customer, message="hello")
        res = self.client.post(f"/api/enquiries/{enquiry.id}/dismiss-suggestion/")
        self.assertEqual((res.data["customer"], res.data["suggested_customer_detail"]), (temp.id, None))
        # Nothing left to suggest, so a customer must be chosen, and it must exist.
        for body in ({}, {"customer": 999999}):
            res = self.client.post(f"/api/enquiries/{enquiry.id}/link-customer/", body, format="json")
            self.assertEqual(res.status_code, 400)


class SaleApiTests(BaseAPITest):
    def test_sales_list_filters_and_immutability(self):
        customer = Customer.objects.create(full_name="Buyer One", phone="+201000000")
        self.login()
        res = self.client.post("/api/sales/", {"vehicle": make_vehicle(make="Kia").id, "customer": customer.id,
                                               "final_price": "10", "sale_date": "2024-05-10"}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        for query, count in (("search=kia", 1), ("search=bmw", 0), ("from=2024-05-01&to=2024-05-31", 1),
                             ("from=2024-06-01&to=2024-06-30", 0)):
            self.assertEqual(self.client.get(f"/api/sales/?{query}").data["count"], count, query)
        url = f"/api/sales/{res.data['id']}/"
        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(self.client.patch(url, {"final_price": "1"}, format="json").status_code, 405)
        self.assertEqual(self.client.delete(url).status_code, 405)
