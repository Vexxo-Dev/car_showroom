import csv
from datetime import date, timedelta

from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Permissions
from accounts.permissions import require
from crm.models import Enquiry, TestDriveRequest, TestDriveStatus
from inventory.models import Vehicle

from . import reports
from .models import SELLABLE_STATUSES, Sale
from .serializers import SaleSerializer


def parse_range(params, default_days=30):
    today = timezone.localdate()

    def _parse(key, default):
        raw = params.get(key)
        if not raw:
            return default
        try:
            return date.fromisoformat(raw)
        except ValueError:
            raise ValidationError({key: "Use the YYYY-MM-DD format."})

    start = _parse("from", today - timedelta(days=default_days - 1))
    end = _parse("to", today)
    if start > end:
        raise ValidationError({"to": "The end date must be on or after the start date."})
    if (end - start).days > 366 * 5:
        raise ValidationError({"from": "The range cannot exceed five years."})
    return start, end


class SaleViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """FR-13. Sales are immutable records (no edit/delete endpoints)."""

    serializer_class = SaleSerializer
    permission_classes = [require(Permissions.RECORD_SALES)]

    def get_queryset(self):
        qs = Sale.objects.select_related("vehicle", "customer", "staff")
        if self.action != "list":
            return qs
        params = self.request.query_params
        if params.get("from") or params.get("to"):
            start, end = parse_range(params)
            qs = qs.filter(sale_date__range=(start, end))
        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(customer__full_name__icontains=search) | Q(vehicle__make__icontains=search)
                           | Q(vehicle__model__icontains=search))
        return qs


class SellableVehiclesView(APIView):
    permission_classes = [require(Permissions.RECORD_SALES)]

    def get(self, request):
        qs = Vehicle.objects.filter(status__in=SELLABLE_STATUSES).order_by("make", "model")
        return Response([{"id": v.id, "title": v.title, "price": v.price, "status": v.status} for v in qs])


class DashboardView(APIView):
    permission_classes = [require(Permissions.VIEW_REPORTS)]

    def get(self, request):
        today = timezone.localdate()
        month_start = today.replace(day=1)
        month = reports.sales_summary(month_start, today)
        recent_enquiries = Enquiry.objects.general().select_related("customer", "vehicle").order_by("-submitted_at")[:5]
        upcoming = (TestDriveRequest.objects.filter(request_status__in=[TestDriveStatus.PENDING, TestDriveStatus.CONFIRMED],
                                                    preferred_datetime__gte=timezone.now() - timedelta(hours=12))
                    .select_related("customer", "vehicle").order_by("preferred_datetime")[:5])
        trend = reports.sales_summary(today - timedelta(days=180), today).by_month
        return Response({
            "counts": reports.dashboard_counts(),
            "this_month": {"total_sales": month.total_sales, "total_revenue": month.total_revenue},
            "sales_trend": trend,
            "recent_enquiries": [{
                "id": e.id, "customer": e.customer.full_name, "vehicle": e.vehicle.title if e.vehicle else None,
                "status": e.status, "status_display": e.get_status_display(), "submitted_at": e.submitted_at,
            } for e in recent_enquiries],
            "upcoming_test_drives": [{
                "id": t.id, "customer": t.customer.full_name, "vehicle": t.vehicle.title if t.vehicle else None,
                "when": t.confirmed_datetime or t.preferred_datetime, "request_status": t.request_status,
                "request_status_display": t.get_request_status_display(),
            } for t in upcoming],
        })


class SalesReportView(APIView):
    permission_classes = [require(Permissions.VIEW_REPORTS)]

    def get(self, request):
        start, end = parse_range(request.query_params)
        report = reports.sales_summary(start, end)
        return Response({
            "from": report.from_date, "to": report.to_date,
            "total_sales": report.total_sales, "total_revenue": report.total_revenue,
            "average_price": report.average_price,
            "by_make": report.by_make, "by_month": report.by_month, "by_staff": report.by_staff,
            "sales": SaleSerializer(report.sales, many=True, context={"request": request}).data,
        })


def _safe(value):
    """Neutralise spreadsheet formula injection in exported cells."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


class SalesReportExportView(APIView):
    """SalesReport.export(): CSV download for the selected period."""

    permission_classes = [require(Permissions.VIEW_REPORTS)]

    def get(self, request):
        start, end = parse_range(request.query_params)
        report = reports.sales_summary(start, end)
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="sales_{start}_{end}.csv"'
        response.write("﻿")  # BOM so Excel opens UTF-8 correctly
        writer = csv.writer(response)
        writer.writerow(["Sale ID", "Sale date", "Vehicle", "Customer", "Staff", "Final price"])
        for sale in report.sales:
            writer.writerow([sale.id, sale.sale_date, _safe(sale.vehicle.title), _safe(sale.customer.full_name),
                             _safe(sale.staff.full_name), sale.final_price])
        writer.writerow([])
        writer.writerow(["Period", f"{start} to {end}"])
        writer.writerow(["Total sales", report.total_sales])
        writer.writerow(["Total revenue", report.total_revenue])
        return response
