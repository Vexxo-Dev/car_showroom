import uuid
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


def current_year_plus_one():
    return timezone.now().year + 1


def validate_vehicle_year(value):
    if value < 1900 or value > current_year_plus_one():
        raise ValidationError(f"Year must be between 1900 and {current_year_plus_one()}.")


class FuelType(models.TextChoices):
    PETROL = "PETROL", "Petrol"
    DIESEL = "DIESEL", "Diesel"
    HYBRID = "HYBRID", "Hybrid"
    ELECTRIC = "ELECTRIC", "Electric"


class Transmission(models.TextChoices):
    MANUAL = "MANUAL", "Manual"
    AUTOMATIC = "AUTOMATIC", "Automatic"


class VehicleStatus(models.TextChoices):
    AVAILABLE = "AVAILABLE", "Available"
    RESERVED = "RESERVED", "Reserved"
    SOLD = "SOLD", "Sold"
    ARCHIVED = "ARCHIVED", "Archived"


class VehicleQuerySet(models.QuerySet):
    def public(self):
        """TC-06: only published *and* available vehicles are visible to visitors."""
        return self.filter(is_published=True, status=VehicleStatus.AVAILABLE)


class Vehicle(models.Model):
    make = models.CharField(max_length=60)
    model = models.CharField(max_length=60)
    year = models.PositiveIntegerField(validators=[validate_vehicle_year])
    price = models.DecimalField(
        max_digits=12, decimal_places=2,
        validators=[MinValueValidator(1, message="Price must be greater than zero.")],
    )
    mileage = models.PositiveIntegerField(default=0, validators=[MaxValueValidator(2_000_000)])
    fuel_type = models.CharField(max_length=10, choices=FuelType.choices)
    transmission = models.CharField(max_length=10, choices=Transmission.choices)
    color = models.CharField(max_length=40, blank=True)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=VehicleStatus.choices, default=VehicleStatus.AVAILABLE, db_index=True)
    is_published = models.BooleanField(default=True, help_text="Visible on the public website when available.")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = VehicleQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["make", "model"]), models.Index(fields=["price"])]

    def __str__(self):
        return f"{self.year} {self.make} {self.model}"

    @property
    def title(self):
        return str(self)

    def is_available(self):
        return self.status == VehicleStatus.AVAILABLE

    def archive(self):
        if self.status == VehicleStatus.SOLD:
            raise ValidationError("Sold vehicles keep their SOLD status for sales history.")
        self.status = VehicleStatus.ARCHIVED
        self.save(update_fields=["status", "updated_at"])

    def mark_as_sold(self):
        self.status = VehicleStatus.SOLD
        self.save(update_fields=["status", "updated_at"])

    @property
    def primary_image(self):
        images = list(self.images.all())
        for img in images:
            if img.is_primary:
                return img
        return images[0] if images else None


def vehicle_image_path(instance, filename):
    ext = Path(filename).suffix.lower() or ".jpg"
    return f"vehicles/{instance.vehicle_id}/{uuid.uuid4().hex}{ext}"


class VehicleImage(models.Model):
    vehicle = models.ForeignKey(Vehicle, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to=vehicle_image_path)
    alt_text = models.CharField(max_length=150, blank=True)
    is_primary = models.BooleanField(default=False)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_primary", "uploaded_at"]

    def __str__(self):
        return f"Image for {self.vehicle}"

    def save(self, *args, **kwargs):
        if not self.alt_text:
            self.alt_text = f"{self.vehicle.title} photo"
        super().save(*args, **kwargs)
        if self.is_primary:
            VehicleImage.objects.filter(vehicle_id=self.vehicle_id).exclude(pk=self.pk).update(is_primary=False)

    def delete(self, *args, **kwargs):
        storage, name = self.image.storage, self.image.name
        super().delete(*args, **kwargs)
        if name:
            storage.delete(name)
