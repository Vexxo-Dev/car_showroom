from rest_framework.permissions import BasePermission


def require(code):
    """Return a DRF permission class requiring an authenticated user with ``code``."""

    class _HasPermission(BasePermission):
        message = "You do not have permission to perform this action."

        def has_permission(self, request, view):
            user = request.user
            return bool(user and user.is_authenticated and user.has_permission(code))

    _HasPermission.__name__ = f"Has_{code.replace('.', '_')}"
    return _HasPermission
