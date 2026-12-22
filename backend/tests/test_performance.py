# File path: backend/tests/test_performance.py
"""Performance tests (PT): list pages must not run more queries when there is more data (NFR-02).

Query counts are used instead of seconds so the result is the same on every computer.
"""
from decimal import Decimal
from unittest import expectedFailure

from django.db import connection
from django.test.utils import CaptureQueriesContext

from crm.models import Customer, Enquiry, TestDriveRequest
from inventory.models import VehicleImage
from sales.models import Sale

from .test_api import BaseAPITest, future_slot, make_vehicle


class QueryCountTests(BaseAPITest):
    def add_rows(self, count):
        """Create ``count`` linked records of every kind."""
        for _ in range(count):
            number = Customer.objects.count()
            customer = Customer.objects.create(full_name=f"C{number}", phone=f"+2010000{number:03d}")
            vehicle, sold = make_vehicle(), make_vehicle()
            VehicleImage.objects.create(vehicle=vehicle, image="x.jpg")
            Enquiry.objects.create(customer=customer, vehicle=vehicle, assigned_to=self.staff, message="hello")
            TestDriveRequest.objects.create(customer=customer, vehicle=vehicle, assigned_to=self.staff,
                                            preferred_datetime=future_slot())
            Sale.record(vehicle=sold, customer=customer, staff=self.staff, final_price=Decimal("10"))

    def queries(self, url):
        with CaptureQueriesContext(connection) as captured:
            self.assertEqual(self.client.get(url).status_code, 200)
        return len(captured)

    def test_pt01_query_count_does_not_grow_with_data(self):
        urls = ["/api/public/vehicles/", "/api/vehicles/", "/api/customers/", "/api/customers/lookup/", "/api/sales/",
                "/api/sellable-vehicles/", "/api/reports/sales/", "/api/reports/sales/export/", "/api/reports/dashboard/"]
        self.login()
        self.add_rows(2)
        before = {url: self.queries(url) for url in urls}
        self.add_rows(8)
        for url in urls:
            with self.subTest(url=url):
                self.assertLessEqual(self.queries(url), before[url])

    @expectedFailure
    def test_d06_enquiry_lists_do_not_run_a_query_per_row(self):
        """Open defect D-06 (docs/TESTING.md, section 9): is_test_drive is looked up row by row."""
        urls = ["/api/enquiries/", "/api/test-drives/"]
        self.login()
        self.add_rows(2)
        before = [self.queries(url) for url in urls]
        self.add_rows(8)
        self.assertEqual([self.queries(url) for url in urls], before)

    def test_pt02_query_budget(self):
        self.login()
        self.add_rows(3)
        for url, limit in (("/api/public/vehicles/", 5), ("/api/vehicles/", 8), ("/api/sales/", 8),
                           ("/api/reports/dashboard/", 25)):
            with self.subTest(url=url):
                self.assertLessEqual(self.queries(url), limit)

    def test_pt03_page_size_is_capped(self):
        self.login()
        for i in range(101):
            Customer.objects.create(full_name=f"C{i}", phone=f"+2010000{i:03d}")
        data = self.client.get("/api/customers/?page_size=100000").data
        self.assertEqual((data["count"], len(data["results"])), (101, 100))
        self.assertEqual(len(self.client.get("/api/customers/lookup/").data), 50)
