from django.db import transaction
from django.db.models import Count, Q
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.fields import DateTimeField
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from accounts.models import Permissions
from accounts.permissions import require

from .models import Customer, Enquiry, EnquiryStatus, TestDriveRequest, TestDriveStatus
from .serializers import (
    CustomerDetailSerializer,
    CustomerSerializer,
    EnquirySerializer,
    PublicEnquirySerializer,
    PublicTestDriveSerializer,
    TestDriveSerializer,
)


class _PublicSubmitView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_submit"
    success_message = ""

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        obj = serializer.save()
        # NFR-04: echo back only a reference number, never stored personal data.
        return Response({"reference": obj.pk, "detail": self.success_message}, status=status.HTTP_201_CREATED)


class PublicEnquiryView(_PublicSubmitView):
    serializer_class = PublicEnquirySerializer
    success_message = "Thank you! Your enquiry has been received. Our team will contact you shortly."


class PublicTestDriveView(_PublicSubmitView):
    serializer_class = PublicTestDriveSerializer
    success_message = "Thank you! Your test-drive request is pending confirmation. We will contact you to confirm."


def _filter_enquiries(qs, params):
    status_filter = params.get("status")
    if status_filter == "OPEN":
        qs = qs.open()
    elif status_filter:
        if status_filter not in EnquiryStatus.values:
            raise ValidationError({"status": "Invalid status."})
        qs = qs.filter(status=status_filter)
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(Q(customer__full_name__icontains=search) | Q(customer__email__icontains=search)
                       | Q(customer__phone__icontains=search) | Q(vehicle__make__icontains=search)
                       | Q(vehicle__model__icontains=search) | Q(message__icontains=search))
    assigned = params.get("assigned_to")
    if assigned == "me":
        qs = qs.filter(assigned_to=params.user)
    elif assigned == "none":
        qs = qs.filter(assigned_to__isnull=True)
    return qs


class _Params(dict):
    """Query params plus the requesting user, for filter helpers."""

    def __init__(self, request):
        super().__init__(request.query_params.items())
        self.user = request.user


class EnquiryViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """FR-11: staff view, assign/update and close general enquiries."""

    serializer_class = EnquirySerializer
    permission_classes = [require(Permissions.MANAGE_ENQUIRIES)]

    def get_queryset(self):
        qs = Enquiry.objects.general().select_related("customer", "vehicle", "assigned_to", "suggested_customer",
                                                      "testdriverequest")
        return _filter_enquiries(qs, _Params(self.request)) if self.action == "list" else qs

    @action(detail=True, methods=["post"], url_path="link-customer")
    def link_customer(self, request, pk=None):
        """Attach the enquiry to another customer record (e.g. the suggested match).

        Requires the customer-management permission. The record the visitor's
        submission created is removed if nothing else refers to it.
        """
        if not request.user.has_permission(Permissions.MANAGE_CUSTOMERS):
            return Response({"detail": "You do not have permission to change customer records."},
                            status=status.HTTP_403_FORBIDDEN)
        enquiry = self.get_object()
        customer_id = request.data.get("customer")
        if customer_id in (None, ""):
            if enquiry.suggested_customer_id is None:
                raise ValidationError({"customer": "Select a customer."})
            customer_id = enquiry.suggested_customer_id
        try:
            customer = Customer.objects.filter(pk=customer_id).first()
        except (TypeError, ValueError):  # not a number
            customer = None
        if customer is None:
            raise ValidationError({"customer": "Customer not found."})
        with transaction.atomic():
            enquiry.link_to_customer(customer)
        return Response(self.get_serializer(self.get_queryset().get(pk=enquiry.pk)).data)

    @action(detail=True, methods=["post"], url_path="dismiss-suggestion")
    def dismiss_suggestion(self, request, pk=None):
        enquiry = self.get_object()
        enquiry.suggested_customer = None
        enquiry.save(update_fields=["suggested_customer", "updated_at"])
        return Response(self.get_serializer(enquiry).data)


class TestDriveViewSet(EnquiryViewSet):
    serializer_class = TestDriveSerializer

    def get_queryset(self):
        qs = TestDriveRequest.objects.select_related("customer", "vehicle", "assigned_to", "suggested_customer")
        if self.action != "list":
            return qs
        qs = _filter_enquiries(qs, _Params(self.request))
        rs = self.request.query_params.get("request_status")
        if rs:
            if rs not in TestDriveStatus.values:
                raise ValidationError({"request_status": "Invalid status."})
            qs = qs.filter(request_status=rs)
        return qs

    def _transition(self, request, method, *args):
        obj = self.get_object()
        getattr(obj, method)(*args)
        if obj.assigned_to is None:
            obj.assigned_to = request.user
        obj.save()
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        raw = request.data.get("confirmed_datetime")
        when = None
        if raw:
            try:
                when = DateTimeField().run_validation(raw)  # no offset = showroom local time
            except ValidationError:
                raise ValidationError({"confirmed_datetime": "Invalid date/time."})
        return self._transition(request, "confirm", when)

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        return self._transition(request, "complete")

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, "cancel")


class CustomerViewSet(viewsets.ModelViewSet):
    """FR-12."""

    permission_classes = [require(Permissions.MANAGE_CUSTOMERS)]

    def get_serializer_class(self):
        return CustomerDetailSerializer if self.action == "retrieve" else CustomerSerializer

    def get_queryset(self):
        qs = Customer.objects.annotate(
            enquiry_count=Count("enquiries", distinct=True), purchase_count=Count("purchases", distinct=True)
        )
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(full_name__icontains=search) | Q(email__icontains=search) | Q(phone__icontains=search))
        return qs.order_by("full_name")

    @action(detail=False, methods=["get"])
    def lookup(self, request):
        qs = self.get_queryset()[:50]
        return Response([{"id": c.id, "full_name": c.full_name, "email": c.email, "phone": c.phone} for c in qs])

    def destroy(self, request, *args, **kwargs):
        customer = self.get_object()
        if customer.enquiries.exists() or customer.purchases.exists():
            return Response({"detail": "Customers with enquiries or purchases cannot be deleted."},
                            status=status.HTTP_409_CONFLICT)
        return super().destroy(request, *args, **kwargs)
