from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import exceptions, generics, status, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from config.authentication import CsrfSessionAuthentication

from .models import Permissions, Role, User
from .permissions import require
from .serializers import ChangePasswordSerializer, CurrentUserSerializer, RoleSerializer, StaffSerializer


def enforce_csrf(request):
    """Run Django's CSRF check on views that have no authenticated user yet (login CSRF)."""
    CsrfSessionAuthentication().enforce_csrf(request)


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """Sets the csrftoken cookie; the React app calls this once on start-up."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"csrfToken": get_token(request)})


class LoginView(APIView):
    """FR-01: staff login. Starts a Django session stored in an HttpOnly cookie."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        try:
            enforce_csrf(request)
        except exceptions.PermissionDenied:
            return Response({"detail": "Your session expired. Refresh the page and try again."},
                            status=status.HTTP_403_FORBIDDEN)
        data = request.data if isinstance(request.data, dict) else {}
        username, password = data.get("username"), data.get("password")
        username = username.strip() if isinstance(username, str) else ""
        if not username or not password or not isinstance(password, str):
            return Response({"detail": "Username and password are required."}, status=status.HTTP_400_BAD_REQUEST)
        user = authenticate(request, username=username, password=password)
        if user is None:
            # Same message for unknown user / bad password / inactive account.
            return Response({"detail": "Invalid username or password."}, status=status.HTTP_400_BAD_REQUEST)
        login(request, user)  # rotates the session key and updates last_login
        return Response({"user": CurrentUserSerializer(user).data})


class LogoutView(APIView):
    def post(self, request):
        logout(request)  # flushes the server-side session
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = CurrentUserSerializer

    def get_object(self):
        return self.request.user

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        # Staff may edit only their own contact details here.
        for name, field in serializer.fields.items():
            if name not in {"first_name", "last_name", "email", "phone"}:
                field.read_only = True
        return serializer


class ChangePasswordView(APIView):
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save()
        # Keep this session; every other session for this user becomes invalid
        # because Django ties sessions to a hash of the password.
        update_session_auth_hash(request, user)
        return Response({"detail": "Password changed successfully."})


class StaffViewSet(viewsets.ModelViewSet):
    """Administrator-only staff account management. Accounts are deactivated, never deleted."""

    serializer_class = StaffSerializer
    permission_classes = [require(Permissions.MANAGE_STAFF)]
    http_method_names = ["get", "post", "put", "patch", "head", "options"]

    def get_queryset(self):
        qs = User.objects.select_related("role").order_by("-is_active", "username")
        q = self.request.query_params.get("search")
        if q:
            from django.db.models import Q
            qs = qs.filter(Q(username__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q) | Q(email__icontains=q))
        return qs


class StaffOptionsView(APIView):
    """Lightweight list of active staff (for assignment dropdowns)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        users = User.objects.filter(is_active=True).order_by("first_name", "username")
        return Response([{"id": u.id, "full_name": u.full_name} for u in users])


class RoleViewSet(viewsets.ModelViewSet):
    serializer_class = RoleSerializer
    permission_classes = [require(Permissions.MANAGE_STAFF)]
    queryset = Role.objects.all()
    pagination_class = None

    def destroy(self, request, *args, **kwargs):
        role = self.get_object()
        if role.name == Role.ADMINISTRATOR:
            return Response({"detail": "The Administrator role cannot be deleted."}, status=status.HTTP_400_BAD_REQUEST)
        if role.users.exists():
            return Response({"detail": "Reassign this role's users before deleting it."}, status=status.HTTP_409_CONFLICT)
        return super().destroy(request, *args, **kwargs)


class PermissionListView(APIView):
    permission_classes = [require(Permissions.MANAGE_STAFF)]

    def get(self, request):
        return Response([{"code": c, "label": label} for c, label in Permissions.ALL])
