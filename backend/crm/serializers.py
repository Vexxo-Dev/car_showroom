import re
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from accounts.models import User
from inventory.models import Vehicle

from .models import ContactMethod, Customer, Enquiry, EnquiryStatus, TestDriveRequest

PHONE_RE = re.compile(r"^\+?[0-9][0-9\s\-()]{6,19}$")


def clean_phone(value):
    value = (value or "").strip()
    if value and not PHONE_RE.match(value):
        raise serializers.ValidationError("Enter a valid phone number (digits, spaces, +, - only).")
    return value


# ---------------------------------------------------------------------------
# Public submission (FR-09, FR-10)
# ---------------------------------------------------------------------------
class _PublicContactSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=120, trim_whitespace=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(required=False, allow_blank=True, max_length=30)
    contact_method = serializers.ChoiceField(choices=ContactMethod.choices)
    vehicle = serializers.PrimaryKeyRelatedField(queryset=Vehicle.objects.public(), required=False, allow_null=True,
                                                 error_messages={"does_not_exist": "This vehicle is no longer available."})
    # Honeypot: real users never see or fill this field.
    website = serializers.CharField(required=False, allow_blank=True, write_only=True)

    def validate_full_name(self, value):
        if len(value) < 2:
            raise serializers.ValidationError("Please enter your full name.")
        return value

    def validate_phone(self, value):
        return clean_phone(value)

    def validate(self, attrs):
        if attrs.get("website"):
            raise serializers.ValidationError("Submission rejected.")
        email, phone, method = attrs.get("email"), attrs.get("phone"), attrs["contact_method"]
        if method == ContactMethod.EMAIL and not email:
            raise serializers.ValidationError({"email": "Email is required when you choose email contact."})
        if method in (ContactMethod.PHONE, ContactMethod.WHATSAPP) and not phone:
            raise serializers.ValidationError({"phone": "Phone number is required for phone / WhatsApp contact."})
        return attrs

    def _customer(self, data):
        """Returns ``{"customer": ..., "suggested_customer": ...}`` for Enquiry.objects.create()."""
        customer, suggested = Customer.match_or_create(
            full_name=data["full_name"], email=data.get("email", ""), phone=data.get("phone", ""),
            preferred_contact=data["contact_method"],
        )
        return {"customer": customer, "suggested_customer": suggested}


class PublicEnquirySerializer(_PublicContactSerializer):
    message = serializers.CharField(max_length=2000, trim_whitespace=True)

    def validate_message(self, value):
        if len(value) < 5:
            raise serializers.ValidationError("Please write a short message (at least 5 characters).")
        return value

    @transaction.atomic
    def create(self, data):
        return Enquiry.objects.create(
            **self._customer(data), vehicle=data.get("vehicle"), contact_method=data["contact_method"],
            message=data["message"],
        )


class PublicTestDriveSerializer(_PublicContactSerializer):
    preferred_datetime = serializers.DateTimeField()
    message = serializers.CharField(max_length=2000, required=False, allow_blank=True)

    def validate_preferred_datetime(self, value):
        now = timezone.now()
        if value < now + timedelta(hours=1):
            raise serializers.ValidationError("Choose a date and time at least one hour from now.")
        if value > now + timedelta(days=90):
            raise serializers.ValidationError("Test drives can be booked up to 90 days in advance.")
        # Times without an offset are read as showroom local time (TIME_ZONE) by DRF.
        local = timezone.localtime(value)
        day = settings.WEEKDAYS[local.weekday()]
        if day in settings.SHOWROOM_CLOSED_DAYS:
            raise serializers.ValidationError(f"The showroom is closed on {day.capitalize()}. Choose another day.")
        opens, closes = settings.SHOWROOM_OPENING_HOUR, settings.SHOWROOM_CLOSING_HOUR
        if not (opens <= local.hour < closes):
            raise serializers.ValidationError(
                f"Choose a time during showroom hours ({opens:02d}:00 – {closes:02d}:00, showroom time).")
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if not attrs.get("vehicle"):
            raise serializers.ValidationError({"vehicle": "Select the vehicle you want to test drive."})
        return attrs

    @transaction.atomic
    def create(self, data):
        return TestDriveRequest.objects.create(
            **self._customer(data), vehicle=data["vehicle"], contact_method=data["contact_method"],
            message=data.get("message", ""), preferred_datetime=data["preferred_datetime"],
        )


# ---------------------------------------------------------------------------
# Staff views
# ---------------------------------------------------------------------------
class CustomerSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["id", "full_name", "email", "phone", "preferred_contact"]


class VehicleSummarySerializer(serializers.ModelSerializer):
    title = serializers.CharField(read_only=True)

    class Meta:
        model = Vehicle
        fields = ["id", "title", "price", "status"]


class EnquirySerializer(serializers.ModelSerializer):
    customer_detail = CustomerSummarySerializer(source="customer", read_only=True)
    suggested_customer_detail = CustomerSummarySerializer(source="suggested_customer", read_only=True)
    vehicle_detail = VehicleSummarySerializer(source="vehicle", read_only=True)
    assigned_to_name = serializers.CharField(source="assigned_to.full_name", read_only=True, default=None)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    contact_method_display = serializers.CharField(source="get_contact_method_display", read_only=True)
    is_test_drive = serializers.BooleanField(read_only=True)
    assigned_to = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(is_active=True), allow_null=True,
                                                     required=False)

    class Meta:
        model = Enquiry
        fields = [
            "id", "customer", "customer_detail", "suggested_customer_detail", "vehicle", "vehicle_detail", "assigned_to", "assigned_to_name",
            "contact_method", "contact_method_display", "message", "status", "status_display", "staff_notes",
            "is_test_drive", "submitted_at", "updated_at", "closed_at",
        ]
        # The customer is changed only through the link-customer action.
        read_only_fields = ["customer", "vehicle", "contact_method", "message", "submitted_at", "updated_at",
                            "closed_at"]

    def update(self, instance, validated_data):
        if "assigned_to" in validated_data and validated_data["assigned_to"] != instance.assigned_to:
            instance.assign_to(validated_data.pop("assigned_to"))
        if "status" in validated_data:
            instance.update_status(validated_data.pop("status"))
        return super().update(instance, validated_data)


class TestDriveSerializer(EnquirySerializer):
    request_status_display = serializers.CharField(source="get_request_status_display", read_only=True)

    class Meta(EnquirySerializer.Meta):
        model = TestDriveRequest
        fields = EnquirySerializer.Meta.fields + [
            "preferred_datetime", "confirmed_datetime", "request_status", "request_status_display",
        ]
        # Booking status changes only via confirm / complete / cancel actions.
        read_only_fields = EnquirySerializer.Meta.read_only_fields + [
            "preferred_datetime", "confirmed_datetime", "request_status", "status",
        ]


class CustomerSerializer(serializers.ModelSerializer):
    enquiry_count = serializers.IntegerField(read_only=True)
    purchase_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Customer
        fields = ["id", "full_name", "email", "phone", "preferred_contact", "notes", "enquiry_count",
                  "purchase_count", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def validate_phone(self, value):
        return clean_phone(value)

    def validate(self, attrs):
        merged = {**({} if self.instance is None else {
            "email": self.instance.email, "phone": self.instance.phone,
            "preferred_contact": self.instance.preferred_contact}), **attrs}
        candidate = Customer(full_name=attrs.get("full_name", getattr(self.instance, "full_name", "")),
                             email=merged.get("email", ""), phone=merged.get("phone", ""),
                             preferred_contact=merged.get("preferred_contact", ContactMethod.PHONE))
        candidate.clean()  # Django ValidationError -> 400 via the exception handler
        email = merged.get("email")
        email_changed = self.instance is None or (email or "").lower() != (self.instance.email or "").lower()
        if email and email_changed:
            dup = Customer.objects.filter(email__iexact=email)
            if self.instance:
                dup = dup.exclude(pk=self.instance.pk)
            if dup.exists():
                raise serializers.ValidationError({"email": "A customer with this email already exists."})
        return attrs


class CustomerDetailSerializer(CustomerSerializer):
    enquiries = serializers.SerializerMethodField()
    purchases = serializers.SerializerMethodField()

    class Meta(CustomerSerializer.Meta):
        fields = CustomerSerializer.Meta.fields + ["enquiries", "purchases"]

    def get_enquiries(self, obj):
        rows = obj.enquiries.select_related("vehicle", "testdriverequest").order_by("-submitted_at")
        return [{
            "id": e.id,
            "type": "test_drive" if e.is_test_drive else "enquiry",
            "vehicle": e.vehicle.title if e.vehicle else None,
            "status": e.get_status_display(),
            "submitted_at": e.submitted_at,
        } for e in rows]

    def get_purchases(self, obj):
        return [{
            "id": s.id, "vehicle": s.vehicle.title, "sale_date": s.sale_date, "final_price": s.final_price,
        } for s in obj.purchases.select_related("vehicle").order_by("-sale_date")]

