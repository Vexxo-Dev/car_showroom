"""ReportService from the class diagram (FR-15)."""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from django.db.models import Avg, Count, Sum
from django.db.models.functions import TruncMonth

from crm.models import Customer, Enquiry, EnquiryStatus, TestDriveRequest, TestDriveStatus
from inventory.models import Vehicle, VehicleStatus

from .models import Sale


def count_available_vehicles():
    return Vehicle.objects.filter(status=VehicleStatus.AVAILABLE).count()


def count_open_enquiries():
    return Enquiry.objects.general().exclude(status=EnquiryStatus.CLOSED).count()


def count_pending_test_drives():
    return TestDriveRequest.objects.filter(request_status=TestDriveStatus.PENDING).count()


def dashboard_counts():
    by_status = dict(Vehicle.objects.values_list("status").annotate(n=Count("id")))
    return {
        "available_vehicles": count_available_vehicles(),
        "reserved_vehicles": by_status.get(VehicleStatus.RESERVED, 0),
        "sold_vehicles": by_status.get(VehicleStatus.SOLD, 0),
        "archived_vehicles": by_status.get(VehicleStatus.ARCHIVED, 0),
        "total_vehicles": sum(by_status.values()),
        "open_enquiries": count_open_enquiries(),
        "new_enquiries": Enquiry.objects.general().filter(status=EnquiryStatus.NEW).count(),
        "pending_test_drives": count_pending_test_drives(),
        "customers": Customer.objects.count(),
    }


@dataclass
class SalesReport:
    from_date: date
    to_date: date
    total_sales: int
    total_revenue: Decimal
    average_price: Decimal
    by_make: list
    by_month: list
    by_staff: list
    sales: list


def sales_summary(from_date, to_date):
    qs = Sale.objects.filter(sale_date__gte=from_date, sale_date__lte=to_date).select_related("vehicle", "customer", "staff")
    agg = qs.aggregate(total=Count("id"), revenue=Sum("final_price"), avg=Avg("final_price"))
    by_make = list(qs.values("vehicle__make").annotate(count=Count("id"), revenue=Sum("final_price")).order_by("-revenue"))
    by_month = list(qs.annotate(month=TruncMonth("sale_date")).values("month")
                    .annotate(count=Count("id"), revenue=Sum("final_price")).order_by("month"))
    by_staff = list(qs.values("staff__id", "staff__first_name", "staff__last_name", "staff__username")
                    .annotate(count=Count("id"), revenue=Sum("final_price")).order_by("-revenue"))
    return SalesReport(
        from_date=from_date,
        to_date=to_date,
        total_sales=agg["total"] or 0,
        total_revenue=agg["revenue"] or Decimal("0"),
        average_price=(agg["avg"] or Decimal("0")).quantize(Decimal("0.01")),
        by_make=[{"make": r["vehicle__make"], "count": r["count"], "revenue": r["revenue"]} for r in by_make],
        by_month=[{"month": r["month"].strftime("%Y-%m"), "count": r["count"], "revenue": r["revenue"]} for r in by_month],
        by_staff=[{
            "staff": (f"{r['staff__first_name']} {r['staff__last_name']}".strip() or r["staff__username"]),
            "count": r["count"], "revenue": r["revenue"],
        } for r in by_staff],
        sales=list(qs.order_by("sale_date", "id")),
    )
