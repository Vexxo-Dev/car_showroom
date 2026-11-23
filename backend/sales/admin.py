from django.contrib import admin

from .models import Sale


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    list_display = ["id", "vehicle", "customer", "staff", "sale_date", "final_price"]
    list_filter = ["sale_date"]
    readonly_fields = ["vehicle", "customer", "staff", "enquiry", "sale_date", "final_price", "created_at"]

    def has_delete_permission(self, request, obj=None):
        return False
