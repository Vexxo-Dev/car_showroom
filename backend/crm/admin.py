from django.contrib import admin

from .models import Customer, Enquiry, TestDriveRequest


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ["full_name", "email", "phone", "preferred_contact", "created_at"]
    search_fields = ["full_name", "email", "phone"]


@admin.register(Enquiry)
class EnquiryAdmin(admin.ModelAdmin):
    list_display = ["id", "customer", "vehicle", "status", "assigned_to", "submitted_at"]
    list_filter = ["status"]


@admin.register(TestDriveRequest)
class TestDriveAdmin(admin.ModelAdmin):
    list_display = ["id", "customer", "vehicle", "preferred_datetime", "request_status", "assigned_to"]
    list_filter = ["request_status"]
