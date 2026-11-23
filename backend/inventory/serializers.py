from django.conf import settings
from rest_framework import serializers

from .models import Vehicle, VehicleImage, VehicleStatus

ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}


class VehicleImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = VehicleImage
        fields = ["id", "url", "image", "alt_text", "is_primary", "uploaded_at"]
        extra_kwargs = {"image": {"write_only": True}}

    def get_url(self, obj):
        request = self.context.get("request")
        url = obj.image.url if obj.image else None
        return request.build_absolute_uri(url) if (request and url) else url

    def validate_image(self, image):
        max_bytes = settings.MAX_IMAGE_UPLOAD_MB * 1024 * 1024
        if image.size > max_bytes:
            raise serializers.ValidationError(f"Image must be {settings.MAX_IMAGE_UPLOAD_MB} MB or smaller.")
        fmt = getattr(getattr(image, "image", None), "format", None)
        if fmt and fmt.upper() not in ALLOWED_IMAGE_FORMATS:
            raise serializers.ValidationError("Only JPEG, PNG or WEBP images are allowed.")
        return image


class PublicVehicleListSerializer(serializers.ModelSerializer):
    """Catalogue card: only published, non-sensitive fields."""

    title = serializers.CharField(read_only=True)
    image = serializers.SerializerMethodField()
    fuel_type_display = serializers.CharField(source="get_fuel_type_display")
    transmission_display = serializers.CharField(source="get_transmission_display")

    class Meta:
        model = Vehicle
        fields = [
            "id", "title", "make", "model", "year", "price", "mileage", "fuel_type", "fuel_type_display",
            "transmission", "transmission_display", "color", "image",
        ]

    def get_image(self, obj):
        img = obj.primary_image
        if not img:
            return None
        return VehicleImageSerializer(img, context=self.context).data


class PublicVehicleDetailSerializer(PublicVehicleListSerializer):
    images = VehicleImageSerializer(many=True, read_only=True)
    status_display = serializers.CharField(source="get_status_display")

    class Meta(PublicVehicleListSerializer.Meta):
        fields = PublicVehicleListSerializer.Meta.fields + ["description", "status", "status_display", "images"]


class VehicleSerializer(serializers.ModelSerializer):
    """Staff inventory serializer (FR-03, FR-04)."""

    title = serializers.CharField(read_only=True)
    images = VehicleImageSerializer(many=True, read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    fuel_type_display = serializers.CharField(source="get_fuel_type_display", read_only=True)
    transmission_display = serializers.CharField(source="get_transmission_display", read_only=True)
    has_sale = serializers.SerializerMethodField()

    class Meta:
        model = Vehicle
        fields = [
            "id", "title", "make", "model", "year", "price", "mileage", "fuel_type", "fuel_type_display",
            "transmission", "transmission_display", "color", "description", "status", "status_display",
            "is_published", "images", "has_sale", "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def get_has_sale(self, obj):
        return hasattr(obj, "sale")

    def validate_make(self, value):
        return value.strip()

    def validate_model(self, value):
        return value.strip()

    def validate_status(self, value):
        # SOLD is set only by recording a sale (FR-13/14); a sold vehicle can't be re-listed manually.
        instance = self.instance
        if value == VehicleStatus.SOLD and (instance is None or instance.status != VehicleStatus.SOLD):
            raise serializers.ValidationError("A vehicle becomes Sold only by recording a sale.")
        if instance is not None and instance.status == VehicleStatus.SOLD and value != VehicleStatus.SOLD:
            raise serializers.ValidationError("This vehicle has a recorded sale; its status cannot be changed.")
        return value
