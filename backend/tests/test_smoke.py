# File path: backend/tests/test_smoke.py
"""Smoke tests (SM): a fast check that the system starts and its main screens have data."""
from io import StringIO

from django.core.management import call_command
from django.test import TestCase

from crm.models import Customer
from inventory.models import Vehicle, VehicleStatus
from sales.models import Sale


class SmokeTests(TestCase):
    def test_sm01_project_configuration_is_valid(self):
        call_command("check", stdout=StringIO())

    def test_sm02_models_and_migrations_match(self):
        call_command("makemigrations", check=True, dry_run=True, stdout=StringIO())

    def test_sm03_public_endpoints_answer(self):
        for url in ("/api/public/config/", "/api/public/vehicles/", "/api/public/filters/", "/api/auth/csrf/"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 200)

    def test_sm04_demo_data_and_demo_logins(self):
        out = StringIO()
        call_command("seed_demo", no_images=True, stdout=out)
        self.assertIn("Seeded 20 vehicles", out.getvalue())
        self.assertEqual(Vehicle.objects.filter(status=VehicleStatus.SOLD).count(), Sale.objects.count())
        call_command("seed_demo", no_images=True, stdout=out)  # a second run must not duplicate anything
        self.assertIn("Data already present", out.getvalue())
        call_command("seed_demo", reset=True, no_images=True, stdout=out)
        self.assertEqual((Vehicle.objects.count(), Customer.objects.count(), Sale.objects.count()), (20, 9, 7))
        for username, password in (("admin", "Admin@12345"), ("staff", "Staff@12345")):
            res = self.client.post("/api/auth/login/", {"username": username, "password": password},
                                   content_type="application/json")
            self.assertEqual(res.status_code, 200)
            self.assertEqual(self.client.get("/api/reports/dashboard/").status_code, 200)
