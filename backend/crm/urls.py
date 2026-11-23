from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("enquiries", views.EnquiryViewSet, basename="enquiry")
router.register("test-drives", views.TestDriveViewSet, basename="test-drive")
router.register("customers", views.CustomerViewSet, basename="customer")

urlpatterns = [
    path("public/enquiries/", views.PublicEnquiryView.as_view(), name="public-enquiry"),
    path("public/test-drives/", views.PublicTestDriveView.as_view(), name="public-test-drive"),
    *router.urls,
]
