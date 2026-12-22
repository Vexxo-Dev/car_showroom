from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Permissions, Role, User


def clean_unique_email(value, instance=None):
    """Return ``value`` in lower case; reject it when another account already uses it."""
    qs = User.objects.filter(email__iexact=value)
    if instance:
        qs = qs.exclude(pk=instance.pk)
    if value and qs.exists():
        raise serializers.ValidationError("A staff account with this email already exists.")
    return value.lower()


class RoleSerializer(serializers.ModelSerializer):
    user_count = serializers.IntegerField(source="users.count", read_only=True)

    class Meta:
        model = Role
        fields = ["id", "name", "permissions", "user_count"]

    def validate_permissions(self, value):
        if not isinstance(value, list) or not all(isinstance(code, str) for code in value):
            raise serializers.ValidationError("Permissions must be a list of permission codes.")
        unknown = [c for c in value if c not in Permissions.CODES]
        if unknown:
            raise serializers.ValidationError(f"Unknown permission(s): {', '.join(unknown)}")
        return sorted(set(value))

    def validate_name(self, value):
        instance = self.instance
        if instance and instance.name == Role.ADMINISTRATOR and value != Role.ADMINISTRATOR:
            raise serializers.ValidationError("The Administrator role cannot be renamed.")
        return value


class CurrentUserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    role = serializers.CharField(source="role.name", default=None, read_only=True)
    is_administrator = serializers.BooleanField(read_only=True)
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "full_name", "email", "phone",
            "job_title", "role", "is_administrator", "permissions", "last_login",
        ]

    def validate_email(self, value):
        return clean_unique_email(value, self.instance)

    def get_permissions(self, obj):
        return obj.permission_codes()


class StaffSerializer(serializers.ModelSerializer):
    """Used by administrators to create and manage staff accounts."""

    full_name = serializers.CharField(read_only=True)
    role_name = serializers.CharField(source="role.name", read_only=True, default=None)
    password = serializers.CharField(write_only=True, required=False, allow_blank=False, style={"input_type": "password"})
    role = serializers.PrimaryKeyRelatedField(queryset=Role.objects.all())

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "full_name", "email", "phone", "job_title",
            "role", "role_name", "is_active", "password", "date_joined", "last_login",
        ]
        read_only_fields = ["date_joined", "last_login"]
        extra_kwargs = {
            "first_name": {"required": True, "allow_blank": False},
            "email": {"required": True, "allow_blank": False},
        }

    def validate_email(self, value):
        return clean_unique_email(value, self.instance)

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": "A password is required for new accounts."})
        password = attrs.get("password")
        if password:
            candidate = User(**{k: v for k, v in attrs.items() if k in {"username", "first_name", "last_name", "email"}})
            try:
                password_validation.validate_password(password, candidate)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"password": list(exc.messages)})
        request = self.context.get("request")
        if self.instance and request and self.instance.pk == request.user.pk:
            if attrs.get("is_active") is False:
                raise serializers.ValidationError({"is_active": "You cannot deactivate your own account."})
            role = attrs.get("role")
            if role is not None and role.name != Role.ADMINISTRATOR and not request.user.is_superuser:
                raise serializers.ValidationError({"role": "You cannot remove your own administrator role."})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        if password:
            instance.set_password(password)
        instance.save()
        # A new password invalidates the user's sessions (session auth hash) and an
        # inactive user is rejected on every request, so both take effect at once.
        return instance


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(style={"input_type": "password"})
    new_password = serializers.CharField(style={"input_type": "password"})

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate(self, attrs):
        try:
            password_validation.validate_password(attrs["new_password"], self.context["request"].user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs
