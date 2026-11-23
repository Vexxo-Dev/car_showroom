from django.contrib import admin

from .models import Vehicle, VehicleImage


class VehicleImageInline(admin.TabularInline):
    model = VehicleImage
    extra = 0


@admin.register(Vehicle)
class VehicleAdmin(admin.ModelAdmin):
    list_display = ["__str__", "price", "mileage", "fuel_type", "transmission", "status", "is_published"]
    list_filter = ["status", "fuel_type", "transmission", "is_published"]
    search_fields = ["make", "model"]
    inlines = [VehicleImageInline]
