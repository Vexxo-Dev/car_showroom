# File path: backend/tests/test_security.py
"""Security tests (ST): access control, brute force, injection, uploads and information leaks."""
import io
import logging
from unittest import mock

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import Permissions, Role, User
from crm.models import Customer, Enquiry
from inventory.models import Vehicle

from .test_api import BaseAPITest, make_vehicle

# Endpoint -> the only permission that opens it.
PROTECTED = {
    "/api/vehicles/": Permissions.MANAGE_VEHICLES,
    "/api/enquiries/": Permissions.MANAGE_ENQUIRIES,
    "/api/test-drives/": Permissions.MANAGE_ENQUIRIES,
    "/api/customers/": Permissions.MANAGE_CUSTOMERS,
    "/api/customers/lookup/": Permissions.MANAGE_CUSTOMERS,
    "/api/sales/": Permissions.RECORD_SALES,
    "/api/sellable-vehicles/": Permissions.RECORD_SALES,
    "/api/reports/dashboard/": Permissions.VIEW_REPORTS,
    "/api/reports/sales/": Permissions.VIEW_REPORTS,
    "/api/reports/sales/export/": Permissions.VIEW_REPORTS,
    "/api/staff/": Permissions.MANAGE_STAFF,
    "/api/roles/": Permissions.MANAGE_STAFF,
    "/api/permissions/": Permissions.MANAGE_STAFF,
}


class SecurityTests(BaseAPITest):
    def test_st01_permission_matrix(self):
        """Every permission opens its own endpoints and nothing else."""
        for code in Permissions.CODES:
            role = Role.objects.create(name=code, permissions=[code])
            client = APIClient()
            client.force_login(User.objects.create_user(code.replace(".", "_"), role=role))
            for url, needed in PROTECTED.items():
                with self.subTest(role=code, url=url):
                    self.assertEqual(client.get(url).status_code, 200 if needed == code else 403)

    def test_st02_visitors_are_refused_everywhere(self):
        for url in [*PROTECTED, "/api/auth/me/", "/api/staff-options/"]:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 401)

    def test_st03_login_is_rate_limited(self):
        codes = [self.client.post("/api/auth/login/", {"username": "staff", "password": f"guess{i}"},
                                  format="json").status_code for i in range(11)]
        self.assertEqual(codes, [400] * 10 + [429])
        res = self.client.post("/api/auth/login/", {"username": "staff", "password": "Str0ng!Pass"}, format="json")
        self.assertEqual(res.status_code, 429)  # even the right password has to wait

    def test_st04_public_forms_are_rate_limited(self):
        body = {"full_name": "Jo Do", "email": "j@x.com", "contact_method": "EMAIL", "message": "Hello there"}
        codes = [self.client.post("/api/public/enquiries/", body, format="json").status_code for _ in range(21)]
        self.assertEqual(codes, [201] * 20 + [429])

    def test_st05_login_does_not_reveal_which_accounts_exist(self):
        wrong = self.client.post("/api/auth/login/", {"username": "staff", "password": "x"}, format="json")
        unknown = self.client.post("/api/auth/login/", {"username": "nobody", "password": "x"}, format="json")
        self.assertEqual((wrong.status_code, wrong.data), (unknown.status_code, unknown.data))

    def test_st06_users_cannot_raise_their_own_privileges(self):
        self.login()
        self.client.patch("/api/auth/me/", {"role": self.admin_role.id, "is_superuser": True, "is_staff": True,
                                            "username": "root"}, format="json")
        self.staff.refresh_from_db()
        self.assertEqual((self.staff.role, self.staff.is_superuser, self.staff.is_staff, self.staff.username),
                         (self.staff_role, False, False, "staff"))

    def test_st07_sale_is_always_credited_to_the_signed_in_user(self):
        self.login()
        customer = Customer.objects.create(full_name="Buyer", phone="+201000000")
        res = self.client.post("/api/sales/", {"vehicle": make_vehicle().id, "customer": customer.id,
                                               "final_price": "10", "staff": self.admin.id}, format="json")
        self.assertEqual(res.data["staff"], self.staff.id)

    def test_st08_sql_injection_is_treated_as_text(self):
        make_vehicle()
        for payload in ("' OR '1'='1", "x'); DROP TABLE inventory_vehicle;--", "\" OR 1=1 --"):
            with self.subTest(payload=payload):
                res = self.client.get("/api/public/vehicles/", {"q": payload})
                self.assertEqual((res.status_code, res.data["count"]), (200, 0))
        self.assertEqual(Vehicle.objects.count(), 1)

    def test_st09_script_text_is_served_as_json_only(self):
        script = "<script>alert(1)</script>"
        res = self.client.post("/api/public/enquiries/", {"full_name": script, "email": "x@x.com",
                                                          "contact_method": "EMAIL", "message": script}, format="json")
        self.assertEqual(Enquiry.objects.get(pk=res.data["reference"]).message, script)
        self.login()
        res = self.client.get(f"/api/enquiries/{res.data['reference']}/")
        self.assertEqual(res["Content-Type"], "application/json")
        self.assertEqual(res["X-Content-Type-Options"], "nosniff")
        self.assertEqual(res["X-Frame-Options"], "DENY")

    def test_st10_upload_limits(self):
        self.login()
        url = f"/api/vehicles/{make_vehicle().id}/images/"
        gif = io.BytesIO()
        Image.new("RGB", (5, 5)).save(gif, format="GIF")
        png = io.BytesIO()
        Image.new("RGB", (5, 5)).save(png, format="PNG")
        oversized = png.getvalue() + b"\0" * (settings.MAX_IMAGE_UPLOAD_MB * 1024 * 1024)
        svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        for name, content in (("a.gif", gif.getvalue()), ("big.png", oversized), ("x.svg", svg), ("shell.php", b"<?php")):
            with self.subTest(file=name):
                res = self.client.post(url, {"image": SimpleUploadedFile(name, content)}, format="multipart")
                self.assertEqual(res.status_code, 400)

    def test_st11_media_url_cannot_leave_its_folder(self):
        logging.disable(logging.CRITICAL)  # Django logs a traceback for each blocked path
        self.addCleanup(logging.disable, logging.NOTSET)
        for path in ("/media/../config/settings.py", "/media/%2e%2e/%2e%2e/config/settings.py", "/media//etc/passwd"):
            with self.subTest(path=path):
                self.assertIn(self.client.get(path).status_code, (400, 404))

    def test_st12_server_errors_do_not_leak_details(self):
        with mock.patch("inventory.views.apply_search_criteria", side_effect=RuntimeError("db password is 1234")), \
                self.assertLogs("config.exceptions", level="ERROR"):
            res = self.client.get("/api/public/vehicles/")
        self.assertEqual(res.status_code, 500)
        self.assertNotIn("1234", str(res.data))

    def test_st13_session_changes_on_login_and_dies_on_logout(self):
        self.client.cookies["sessionid"] = "attacker-chosen-value"
        self.login()
        session = self.client.cookies["sessionid"].value
        self.assertNotEqual(session, "attacker-chosen-value")
        self.client.post("/api/auth/logout/")
        replay = APIClient()
        replay.cookies["sessionid"] = session
        self.assertEqual(replay.get("/api/auth/me/").status_code, 401)

    def test_st14_staff_data_never_contains_password_hashes(self):
        self.login("admin")
        for url in ("/api/staff/", f"/api/staff/{self.staff.id}/", "/api/auth/me/"):
            self.assertNotIn("pbkdf2", self.client.get(url).content.decode())

    @override_settings(ALLOWED_HOSTS=["showroom.example"])
    def test_st15_unknown_host_is_refused(self):
        logging.disable(logging.CRITICAL)
        self.addCleanup(logging.disable, logging.NOTSET)
        self.assertEqual(self.client.get("/api/public/config/", HTTP_HOST="evil.example").status_code, 400)
