from django.db import migrations

ADMIN_PERMS = ["vehicles.manage", "enquiries.manage", "customers.manage", "sales.record", "reports.view", "staff.manage"]
STAFF_PERMS = ["vehicles.manage", "enquiries.manage", "customers.manage", "sales.record", "reports.view"]


def create_roles(apps, schema_editor):
    Role = apps.get_model("accounts", "Role")
    Role.objects.get_or_create(name="Administrator", defaults={"permissions": ADMIN_PERMS})
    Role.objects.get_or_create(name="Showroom Staff", defaults={"permissions": STAFF_PERMS})


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]
    operations = [migrations.RunPython(create_roles, migrations.RunPython.noop)]
