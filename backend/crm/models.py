from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.utils import timezone


class ContactMethod(models.TextChoices):
    PHONE = "PHONE", "Phone"
    EMAIL = "EMAIL", "Email"
    WHATSAPP = "WHATSAPP", "WhatsApp"


class EnquiryStatus(models.TextChoices):
    NEW = "NEW", "New"
    IN_PROGRESS = "IN_PROGRESS", "In progress"
    CONTACTED = "CONTACTED", "Contacted"
    CLOSED = "CLOSED", "Closed"


class TestDriveStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    CONFIRMED = "CONFIRMED", "Confirmed"
    COMPLETED = "COMPLETED", "Completed"
    CANCELLED = "CANCELLED", "Cancelled"


class Customer(models.Model):
    full_name = models.CharField(max_length=120)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    preferred_contact = models.CharField(max_length=10, choices=ContactMethod.choices, default=ContactMethod.PHONE)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["full_name"]
        constraints = [
            models.CheckConstraint(condition=~Q(email="") | ~Q(phone=""), name="customer_has_contact"),
        ]

    def __str__(self):
        return self.full_name

    def clean(self):
        if not self.email and not self.phone:
            raise ValidationError("Provide at least an email address or a phone number.")
        if self.preferred_contact == ContactMethod.EMAIL and not self.email:
            raise ValidationError({"email": "Email is required when email is the preferred contact method."})
        if self.preferred_contact in (ContactMethod.PHONE, ContactMethod.WHATSAPP) and not self.phone:
            raise ValidationError({"phone": "Phone is required for phone / WhatsApp contact."})

    @staticmethod
    def normalise_name(name):
        return " ".join((name or "").split()).casefold()

    @classmethod
    def find_by_contact(cls, *, email, phone):
        if email:
            match = cls.objects.filter(email__iexact=email).order_by("created_at").first()
            if match:
                return match
        if phone:
            return cls.objects.filter(phone=phone).order_by("created_at").first()
        return None

    @classmethod
    def match_or_create(cls, *, full_name, email, phone, preferred_contact):
        """Resolve the customer for a public (unauthenticated) submission.

        Anyone can type anyone's email address, so a contact match alone is not
        proof of identity. We only reuse an existing record when the name matches
        too; otherwise a new record is created and the existing one is returned as
        a *suggestion* that staff can confirm with one click.

        Returns ``(customer, suggested_existing_customer_or_None)``.
        """
        existing = cls.find_by_contact(email=email, phone=phone)
        if existing is not None and cls.normalise_name(existing.full_name) == cls.normalise_name(full_name):
            changed = False
            if email and not existing.email:
                existing.email, changed = email, True
            if phone and not existing.phone:
                existing.phone, changed = phone, True
            if changed:
                existing.save()
            return existing, None
        customer = cls(full_name=full_name, email=email or "", phone=phone or "", preferred_contact=preferred_contact)
        customer.full_clean()
        customer.save()
        return customer, existing

    def is_removable(self):
        return not self.enquiries.exists() and not self.purchases.exists()


class EnquiryQuerySet(models.QuerySet):
    def general(self):
        return self.filter(testdriverequest__isnull=True)

    def open(self):
        return self.exclude(status=EnquiryStatus.CLOSED)


class Enquiry(models.Model):
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="enquiries")
    vehicle = models.ForeignKey("inventory.Vehicle", on_delete=models.PROTECT, null=True, blank=True, related_name="enquiries")
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                    related_name="assigned_enquiries")
    # Existing customer whose email/phone matched but whose name did not; staff decide whether to link.
    suggested_customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True,
                                           related_name="suggested_enquiries")
    contact_method = models.CharField(max_length=10, choices=ContactMethod.choices, default=ContactMethod.PHONE)
    message = models.TextField(max_length=2000, blank=True)
    status = models.CharField(max_length=12, choices=EnquiryStatus.choices, default=EnquiryStatus.NEW, db_index=True)
    staff_notes = models.TextField(blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    objects = EnquiryQuerySet.as_manager()

    class Meta:
        ordering = ["-submitted_at"]
        verbose_name_plural = "enquiries"

    def __str__(self):
        return f"Enquiry #{self.pk} from {self.customer}"

    @property
    def is_test_drive(self):
        return isinstance(self, TestDriveRequest) or hasattr(self, "testdriverequest")

    def update_status(self, new_status):
        self.status = new_status
        self.closed_at = timezone.now() if new_status == EnquiryStatus.CLOSED else None

    def link_to_customer(self, customer):
        """Move this enquiry to ``customer``; delete the previous record if it is now empty."""
        previous = self.customer
        self.customer = customer
        self.suggested_customer = None
        self.save()
        if previous.pk != customer.pk and previous.is_removable():
            previous.delete()

    def assign_to(self, staff):
        self.assigned_to = staff
        if self.status == EnquiryStatus.NEW:
            self.status = EnquiryStatus.IN_PROGRESS


class TestDriveRequest(Enquiry):
    """A specialised enquiry (inherits Enquiry, as in the class diagram)."""

    preferred_datetime = models.DateTimeField()
    confirmed_datetime = models.DateTimeField(null=True, blank=True)
    request_status = models.CharField(max_length=10, choices=TestDriveStatus.choices, default=TestDriveStatus.PENDING,
                                      db_index=True)

    class Meta:
        ordering = ["preferred_datetime"]

    def __str__(self):
        return f"Test drive #{self.pk} — {self.customer}"

    def _require(self, *allowed):
        if self.request_status not in allowed:
            raise ValidationError(f"Cannot do this while the request is {self.get_request_status_display().lower()}.")

    def confirm(self, when=None):
        self._require(TestDriveStatus.PENDING, TestDriveStatus.CONFIRMED)
        when = when or self.preferred_datetime
        if when < timezone.now():
            raise ValidationError({"confirmed_datetime": "Confirmed time must be in the future."})
        self.confirmed_datetime = when
        self.request_status = TestDriveStatus.CONFIRMED
        self.update_status(EnquiryStatus.CONTACTED)

    reschedule = confirm

    def complete(self):
        self._require(TestDriveStatus.CONFIRMED)
        self.request_status = TestDriveStatus.COMPLETED
        self.update_status(EnquiryStatus.CLOSED)

    def cancel(self):
        self._require(TestDriveStatus.PENDING, TestDriveStatus.CONFIRMED)
        self.request_status = TestDriveStatus.CANCELLED
        self.update_status(EnquiryStatus.CLOSED)

    def close_after_sale(self):
        """The vehicle was sold: complete a drive that already took place, cancel one that is still open."""
        if self.request_status not in (TestDriveStatus.PENDING, TestDriveStatus.CONFIRMED):
            return
        if self.request_status == TestDriveStatus.CONFIRMED and self.confirmed_datetime <= timezone.now():
            self.complete()
        else:
            self.cancel()
        self.save()
