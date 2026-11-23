from rest_framework import serializers

from crm.models import Customer, Enquiry
from inventory.models import Vehicle

from .models import SELLABLE_STATUSES, Sale


class SaleSerializer(serializers.ModelSerializer):
    vehicle = serializers.PrimaryKeyRelatedField(
        queryset=Vehicle.objects.filter(status__in=SELLABLE_STATUSES),
        error_messages={"does_not_exist": "This vehicle is not available for sale."},
    )
    customer = serializers.PrimaryKeyRelatedField(queryset=Customer.objects.all())
    enquiry = serializers.PrimaryKeyRelatedField(queryset=Enquiry.objects.all(), required=False, allow_null=True)
    vehicle_title = serializers.CharField(source="vehicle.title", read_only=True)
    customer_name = serializers.CharField(source="customer.full_name", read_only=True)
    staff_name = serializers.CharField(source="staff.full_name", read_only=True)

    class Meta:
        model = Sale
        fields = ["id", "vehicle", "vehicle_title", "customer", "customer_name", "staff", "staff_name", "enquiry",
                  "sale_date", "final_price", "notes", "created_at"]
        read_only_fields = ["staff", "created_at"]

    def validate(self, attrs):
        enquiry = attrs.get("enquiry")
        if enquiry and enquiry.customer_id != attrs["customer"].id:
            raise serializers.ValidationError({"enquiry": "The linked enquiry belongs to a different customer."})
        return attrs

    def create(self, validated_data):
        return Sale.record(staff=self.context["request"].user, **validated_data)
