from decimal import Decimal, InvalidOperation

from django.db.models import Max, Min, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Permissions
from accounts.permissions import require

from .models import FuelType, Transmission, Vehicle, VehicleImage, VehicleStatus
from .serializers import (
    PublicVehicleDetailSerializer,
    PublicVehicleListSerializer,
    VehicleImageSerializer,
    VehicleSerializer,
)

SORT_OPTIONS = {
    "newest": "-created_at",
    "price_asc": "price",
    "price_desc": "-price",
    "year_desc": "-year",
    "year_asc": "year",
    "mileage_asc": "mileage",
}


def _decimal(params, key):
    raw = params.get(key)
    if raw in (None, ""):
        return None
    try:
        value = Decimal(raw)
    except (InvalidOperation, ValueError):
        raise ValidationError({key: "Must be a number."})
    if not value.is_finite():  # Decimal also accepts "NaN" and "Infinity"
        raise ValidationError({key: "Must be a number."})
    if value < 0:
        raise ValidationError({key: "Must not be negative."})
    return value


def _int(params, key):
    raw = params.get(key)
    if raw in (None, ""):
        return None
    try:
        return int(raw)
    except ValueError:
        raise ValidationError({key: "Must be a whole number."})


def apply_search_criteria(queryset, params):
    """SearchCriteria from the class diagram: keyword, price range, year, fuel, transmission, sortBy."""
    keyword = (params.get("q") or "").strip()
    if keyword:
        for term in keyword.split():
            queryset = queryset.filter(Q(make__icontains=term) | Q(model__icontains=term))

    min_price, max_price = _decimal(params, "min_price"), _decimal(params, "max_price")
    if min_price is not None and max_price is not None and min_price > max_price:
        raise ValidationError({"max_price": "Maximum price must be greater than minimum price."})
    if min_price is not None:
        queryset = queryset.filter(price__gte=min_price)
    if max_price is not None:
        queryset = queryset.filter(price__lte=max_price)

    year = _int(params, "year")
    if year is not None:
        queryset = queryset.filter(year=year)
    min_year, max_year = _int(params, "min_year"), _int(params, "max_year")
    if min_year is not None:
        queryset = queryset.filter(year__gte=min_year)
    if max_year is not None:
        queryset = queryset.filter(year__lte=max_year)

    make = (params.get("make") or "").strip()
    if make:
        queryset = queryset.filter(make__iexact=make)

    fuel = params.get("fuel_type")
    if fuel:
        if fuel not in FuelType.values:
            raise ValidationError({"fuel_type": "Invalid fuel type."})
        queryset = queryset.filter(fuel_type=fuel)

    transmission = params.get("transmission")
    if transmission:
        if transmission not in Transmission.values:
            raise ValidationError({"transmission": "Invalid transmission."})
        queryset = queryset.filter(transmission=transmission)

    sort = params.get("sort") or "newest"
    return queryset.order_by(SORT_OPTIONS.get(sort, "-created_at"), "-id")


# ---------------------------------------------------------------------------
# Public catalogue (no login) — VehicleCatalogue in the class diagram
# ---------------------------------------------------------------------------
class PublicVehicleListView(generics.ListAPIView):
    """FR-06 / FR-07."""

    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = PublicVehicleListSerializer

    def get_queryset(self):
        return apply_search_criteria(Vehicle.objects.public().prefetch_related("images"), self.request.query_params)


class PublicVehicleDetailView(generics.RetrieveAPIView):
    """FR-08. Sold / archived / unpublished vehicles return 404 for visitors."""

    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = PublicVehicleDetailSerializer

    def get_queryset(self):
        return Vehicle.objects.public().prefetch_related("images")


class PublicFilterOptionsView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        qs = Vehicle.objects.public()
        agg = qs.aggregate(min_price=Min("price"), max_price=Max("price"), min_year=Min("year"), max_year=Max("year"))
        return Response({
            "makes": list(qs.order_by("make").values_list("make", flat=True).distinct()),
            "fuel_types": [{"value": v, "label": l} for v, l in FuelType.choices],
            "transmissions": [{"value": v, "label": l} for v, l in Transmission.choices],
            "sort_options": [
                {"value": "newest", "label": "Newest listings"},
                {"value": "price_asc", "label": "Price: low to high"},
                {"value": "price_desc", "label": "Price: high to low"},
                {"value": "year_desc", "label": "Year: newest first"},
                {"value": "year_asc", "label": "Year: oldest first"},
                {"value": "mileage_asc", "label": "Mileage: lowest first"},
            ],
            **agg,
        })


# ---------------------------------------------------------------------------
# Staff inventory management
# ---------------------------------------------------------------------------
class VehicleViewSet(mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
                     mixins.ListModelMixin, viewsets.GenericViewSet):
    """FR-03/04/05. Vehicles are archived, never deleted, so sales history is preserved."""

    serializer_class = VehicleSerializer
    permission_classes = [require(Permissions.MANAGE_VEHICLES)]

    def get_queryset(self):
        qs = Vehicle.objects.prefetch_related("images").select_related("sale")
        if self.action != "list":
            return qs
        status_filter = self.request.query_params.get("status")
        if status_filter:
            if status_filter not in VehicleStatus.values:
                raise ValidationError({"status": "Invalid status."})
            qs = qs.filter(status=status_filter)
        published = self.request.query_params.get("is_published")
        if published in {"true", "false"}:
            qs = qs.filter(is_published=published == "true")
        return apply_search_criteria(qs, self.request.query_params)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        vehicle = self.get_object()
        vehicle.archive()
        return Response(self.get_serializer(vehicle).data)

    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        vehicle = self.get_object()
        if vehicle.status != VehicleStatus.ARCHIVED:
            return Response({"detail": "Only archived vehicles can be restored."}, status=status.HTTP_400_BAD_REQUEST)
        vehicle.status = VehicleStatus.AVAILABLE
        vehicle.save(update_fields=["status", "updated_at"])
        return Response(self.get_serializer(vehicle).data)

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser, FormParser], url_path="images")
    def upload_image(self, request, pk=None):
        vehicle = self.get_object()
        files = request.FILES.getlist("image")
        if not files:
            return Response({"image": ["Select at least one image to upload."]}, status=status.HTTP_400_BAD_REQUEST)
        if len(files) > 10:
            return Response({"image": ["Upload at most 10 images at once."]}, status=status.HTTP_400_BAD_REQUEST)
        make_primary = not vehicle.images.exists()
        created = []
        for index, file in enumerate(files):
            serializer = VehicleImageSerializer(
                data={"image": file, "alt_text": request.data.get("alt_text", "")}, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            created.append(serializer.save(vehicle=vehicle, is_primary=make_primary and index == 0))
        return Response(VehicleImageSerializer(created, many=True, context={"request": request}).data,
                        status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete", "patch"], url_path=r"images/(?P<image_id>\d+)")
    def manage_image(self, request, pk=None, image_id=None):
        vehicle = self.get_object()
        image = get_object_or_404(VehicleImage, pk=image_id, vehicle=vehicle)
        if request.method == "DELETE":
            was_primary = image.is_primary
            image.delete()
            if was_primary:
                # Query again: vehicle.images is prefetched and still contains the deleted photo.
                nxt = VehicleImage.objects.filter(vehicle=vehicle).first()
                if nxt:
                    nxt.is_primary = True
                    nxt.save()
            return Response(status=status.HTTP_204_NO_CONTENT)
        serializer = VehicleImageSerializer(image, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
