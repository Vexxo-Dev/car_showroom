from django.contrib.auth.models import AbstractUser
from django.db import models


class Permissions:
    """Permission codes checked server-side by ``User.has_permission``."""

    MANAGE_VEHICLES = "vehicles.manage"
    MANAGE_ENQUIRIES = "enquiries.manage"
    MANAGE_CUSTOMERS = "customers.manage"
    RECORD_SALES = "sales.record"
    VIEW_REPORTS = "reports.view"
    MANAGE_STAFF = "staff.manage"

    ALL = [
        (MANAGE_VEHICLES, "Manage vehicles"),
        (MANAGE_ENQUIRIES, "Manage enquiries & test drives"),
        (MANAGE_CUSTOMERS, "Manage customers"),
        (RECORD_SALES, "Record sales"),
        (VIEW_REPORTS, "View dashboard & reports"),
        (MANAGE_STAFF, "Manage staff & roles"),
    ]
    CODES = [code for code, _ in ALL]


class Role(models.Model):
    ADMINISTRATOR = "Administrator"
    STAFF = "Showroom Staff"

    name = models.CharField(max_length=50, unique=True)
    permissions = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def add_permission(self, code):
        if code not in Permissions.CODES:
            raise ValueError(f"Unknown permission: {code}")
        if code not in self.permissions:
            self.permissions = [*self.permissions, code]

    def remove_permission(self, code):
        self.permissions = [c for c in self.permissions if c != code]


class User(AbstractUser):
    """Staff / administrator account. Visitors never have accounts."""

    role = models.ForeignKey(Role, on_delete=models.PROTECT, null=True, blank=True, related_name="users")
    job_title = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["username"]

    @property
    def full_name(self):
        return self.get_full_name() or self.username

    @property
    def is_administrator(self):
        return self.is_superuser or (self.role is not None and self.role.name == Role.ADMINISTRATOR)

    def has_permission(self, code):
        if not self.is_active:
            return False
        if self.is_administrator:
            return True
        return self.role is not None and code in (self.role.permissions or [])

    def permission_codes(self):
        if self.is_administrator:
            return list(Permissions.CODES)
        return [c for c in (self.role.permissions if self.role else []) if c in Permissions.CODES]
