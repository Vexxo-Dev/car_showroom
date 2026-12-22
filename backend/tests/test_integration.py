# File path: backend/tests/test_integration.py
"""Integration tests (IT): several modules working together through the real API and database."""
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Permissions, User
from crm.models import Customer, Enquiry, EnquiryStatus
from inventory.models import Vehicle, VehicleStatus

from .test_api import BaseAPITest, future_slot, make_vehicle


class WorkflowIntegrationTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.visitor = APIClient()

    def test_it01_enquiry_to_sale_to_report(self):
        """inventory -> public catalogue -> crm -> sales -> reports."""
        self.login()
        vehicle_id = self.client.post("/api/vehicles/", {
            "make": "Skoda", "model": "Octavia", "year": 2023, "price": "23900", "mileage": 10,
            "fuel_type": "PETROL", "transmission": "MANUAL"}, format="json").data["id"]
        listed = self.visitor.get("/api/public/vehicles/?q=octavia").data["results"]
        self.assertEqual([v["id"] for v in listed], [vehicle_id])

        ref = self.visitor.post("/api/public/enquiries/", {
            "full_name": "Laila Samir", "phone": "+20 112 777 8899", "contact_method": "PHONE",
            "message": "Is it available?", "vehicle": vehicle_id}, format="json").data["reference"]
        enquiry = self.client.get(f"/api/enquiries/{ref}/").data
        res = self.client.post("/api/sales/", {"vehicle": vehicle_id, "customer": enquiry["customer"], "enquiry": ref,
                                               "final_price": "23000"}, format="json")
        self.assertEqual(res.status_code, 201, res.data)

        self.assertEqual(Vehicle.objects.get(pk=vehicle_id).status, VehicleStatus.SOLD)
        self.assertEqual(Enquiry.objects.get(pk=ref).status, EnquiryStatus.CLOSED)
        self.assertEqual(self.visitor.get(f"/api/public/vehicles/{vehicle_id}/").status_code, 404)
        self.assertNotIn(vehicle_id, [v["id"] for v in self.client.get("/api/sellable-vehicles/").data])
        report = self.client.get("/api/reports/sales/").data
        self.assertEqual((report["total_sales"], Decimal(report["total_revenue"])), (1, Decimal("23000")))
        dashboard = self.client.get("/api/reports/dashboard/").data
        self.assertEqual((dashboard["counts"]["sold_vehicles"], dashboard["counts"]["open_enquiries"]), (1, 0))
        history = self.client.get(f"/api/customers/{enquiry['customer']}/").data
        self.assertEqual((len(history["enquiries"]), len(history["purchases"])), (1, 1))

    def test_it02_test_drive_lifecycle(self):
        vehicle = make_vehicle()
        ref = self.visitor.post("/api/public/test-drives/", {
            "full_name": "Omar Khaled", "phone": "+20 102 333 4455", "contact_method": "WHATSAPP",
            "vehicle": vehicle.id, "preferred_datetime": future_slot().isoformat()}, format="json").data["reference"]
        self.login()
        self.assertEqual(self.client.get("/api/reports/dashboard/").data["counts"]["pending_test_drives"], 1)
        url = f"/api/test-drives/{ref}/"
        self.assertEqual(self.client.post(url + "confirm/").data["request_status"], "CONFIRMED")
        moved = self.client.post(url + "confirm/", {"confirmed_datetime": future_slot(days=5).isoformat()}, format="json")
        self.assertEqual(moved.data["request_status"], "CONFIRMED")
        upcoming = self.client.get("/api/reports/dashboard/").data["upcoming_test_drives"]
        self.assertEqual((upcoming[0]["id"], upcoming[0]["when"]), (ref, future_slot(days=5)))
        done = self.client.post(url + "complete/").data
        self.assertEqual((done["request_status"], done["status"]), ("COMPLETED", "CLOSED"))
        self.assertEqual(self.client.get("/api/reports/dashboard/").data["upcoming_test_drives"], [])

    def test_it03_sale_with_another_customers_enquiry_is_rejected(self):
        vehicle = make_vehicle()
        owner = Customer.objects.create(full_name="Owner", phone="+201000001")
        other = Customer.objects.create(full_name="Other", phone="+201000002")
        enquiry = Enquiry.objects.create(customer=owner, vehicle=vehicle, message="hello")
        self.login()
        res = self.client.post("/api/sales/", {"vehicle": vehicle.id, "customer": other.id, "enquiry": enquiry.id,
                                               "final_price": "100"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("enquiry", res.data)
        vehicle.refresh_from_db()
        enquiry.refresh_from_db()
        self.assertEqual((vehicle.status, enquiry.status), (VehicleStatus.AVAILABLE, EnquiryStatus.NEW))

    def test_it04_archive_and_restore_reach_the_catalogue(self):
        vehicle = make_vehicle()
        public = f"/api/public/vehicles/{vehicle.id}/"
        self.login()
        self.assertEqual(self.visitor.get(public).status_code, 200)
        self.client.post(f"/api/vehicles/{vehicle.id}/archive/")
        self.assertEqual(self.visitor.get(public).status_code, 404)
        self.client.post(f"/api/vehicles/{vehicle.id}/restore/")
        self.assertEqual(self.visitor.get(public).status_code, 200)
        self.client.patch(f"/api/vehicles/{vehicle.id}/", {"is_published": False}, format="json")
        self.assertEqual(self.visitor.get(public).status_code, 404)

    def test_it05_role_change_applies_to_an_open_session(self):
        self.login()
        self.assertEqual(self.client.get("/api/sales/").status_code, 200)
        admin = APIClient()
        self.login("admin", client=admin)
        res = admin.patch(f"/api/roles/{self.staff_role.id}/",
                          {"permissions": [Permissions.MANAGE_VEHICLES]}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.client.get("/api/sales/").status_code, 403)
        self.assertEqual(self.client.get("/api/vehicles/").status_code, 200)

    def test_it06_admin_password_reset_ends_staff_session(self):
        self.login()
        admin = APIClient()
        self.login("admin", client=admin)
        admin.patch(f"/api/staff/{self.staff.id}/", {"password": "Fresh!Secret9"}, format="json")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.assertTrue(User.objects.get(pk=self.staff.id).check_password("Fresh!Secret9"))
        self.login(password="Fresh!Secret9")

    def test_it07_csv_matches_the_on_screen_report(self):
        self.login()
        customer = Customer.objects.create(full_name="Buyer", phone="+201000000")
        today = timezone.localdate()
        for days, price in ((0, "100"), (3, "250.50"), (90, "999")):
            self.client.post("/api/sales/", {"vehicle": make_vehicle().id, "customer": customer.id, "final_price": price,
                                             "sale_date": str(today - timedelta(days=days))}, format="json")
        period = f"from={today - timedelta(days=30)}&to={today}"
        report = self.client.get(f"/api/reports/sales/?{period}").data
        rows = self.client.get(f"/api/reports/sales/export/?{period}").content.decode("utf-8-sig").splitlines()
        self.assertEqual(report["total_sales"], 2)
        self.assertIn("Total sales,2", rows)
        self.assertIn(f"Total revenue,{report['total_revenue']}", rows)
        self.assertEqual(sum(",Buyer," in row for row in rows), 2)
