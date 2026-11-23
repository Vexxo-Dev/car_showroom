from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("sales", views.SaleViewSet, basename="sale")

urlpatterns = [
    path("sellable-vehicles/", views.SellableVehiclesView.as_view(), name="sellable-vehicles"),
    path("reports/dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("reports/sales/", views.SalesReportView.as_view(), name="sales-report"),
    path("reports/sales/export/", views.SalesReportExportView.as_view(), name="sales-report-export"),
    *router.urls,
]
