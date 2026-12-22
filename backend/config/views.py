from django.conf import settings
from django.utils import timezone
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class PublicConfigView(APIView):
    """Showroom settings the React app needs (time zone + opening hours)."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({
            "time_zone": settings.TIME_ZONE,
            "opening_hour": settings.SHOWROOM_OPENING_HOUR,
            "closing_hour": settings.SHOWROOM_CLOSING_HOUR,
            "closed_days": settings.SHOWROOM_CLOSED_DAYS,
            "now": timezone.localtime().isoformat(),
        })
