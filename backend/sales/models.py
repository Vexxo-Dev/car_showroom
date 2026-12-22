from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models, transaction
from django.utils import timezone

from crm.models import EnquiryStatus, TestDriveRequest
from inventory.models import Vehicle, VehicleStatus

SELLABLE_STATUSES = (VehicleStatus.AVAILABLE, VehicleStatus.RESERVED)


class Sale(models.Model):
    # One vehicle can be sold once; PROTECT keeps sales history intact (FR-05, NFR-08).
    vehicle = models.OneToOneField(Vehicle, on_delete=models.PROTECT, related_name="sale")
    customer = models.ForeignKey("crm.Customer", on_delete=models.PROTECT, related_name="purchases")
    staff = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="sales")
    enquiry = models.ForeignKey("crm.Enquiry", on_delete=models.SET_NULL, null=True, blank=True, related_name="sales")
    sale_date = models.DateField(default=timezone.localdate)
    final_price = models.DecimalField(max_digits=12, decimal_places=2,
                                      validators=[MinValueValidator(1, message="Final price must be greater than zero.")])
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-sale_date", "-created_at"]

    def __str__(self):
        return f"Sale #{self.pk}: {self.vehicle} to {self.customer}"

    @classmethod
    def record(cls, *, vehicle, customer, staff, final_price, sale_date=None, notes="", enquiry=None):
        """FR-13/FR-14: create the sale and mark the vehicle sold in one transaction."""
        sale_date = sale_date or timezone.localdate()
        if sale_date > timezone.localdate():
            raise ValidationError({"sale_date": "Sale date cannot be in the future."})
        with transaction.atomic():
            locked = Vehicle.objects.select_for_update().get(pk=vehicle.pk)
            if locked.status not in SELLABLE_STATUSES or hasattr(locked, "sale"):
                raise ValidationError({"vehicle": "This vehicle is not available for sale."})
            sale = cls(vehicle=locked, customer=customer, staff=staff, final_price=final_price,
                       sale_date=sale_date, notes=notes, enquiry=enquiry)
            sale.full_clean()
            sale.save()
            locked.mark_as_sold()
            if enquiry is not None and enquiry.status != EnquiryStatus.CLOSED:
                enquiry.update_status(EnquiryStatus.CLOSED)
                enquiry.save()
            if enquiry is not None:
                drive = TestDriveRequest.objects.filter(pk=enquiry.pk).first()
                if drive is not None:
                    drive.close_after_sale()
        return sale
