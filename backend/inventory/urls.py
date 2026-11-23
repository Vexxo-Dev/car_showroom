from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("vehicles", views.VehicleViewSet, basename="vehicle")

urlpatterns = [
    path("public/vehicles/", views.PublicVehicleListView.as_view(), name="public-vehicles"),
    path("public/vehicles/<int:pk>/", views.PublicVehicleDetailView.as_view(), name="public-vehicle-detail"),
    path("public/filters/", views.PublicFilterOptionsView.as_view(), name="public-filters"),
    *router.urls,
]
