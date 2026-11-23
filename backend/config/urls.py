from django.conf import settings
from django.contrib import admin
from django.http import Http404
from django.urls import include, path, re_path
from django.views.generic import TemplateView
from django.views.static import serve

from .views import PublicConfigView


class FrontendAppView(TemplateView):
    """Serve the built React app (frontend/dist/index.html) for client-side routes."""

    template_name = "index.html"

    def get(self, request, *args, **kwargs):
        if not (settings.FRONTEND_DIST / "index.html").exists():
            raise Http404("Frontend build not found. Run `npm run build` in frontend/ or use the Vite dev server.")
        return super().get(request, *args, **kwargs)


api_patterns = [
    path("public/config/", PublicConfigView.as_view(), name="public-config"),
    path("", include("accounts.urls")),
    path("", include("inventory.urls")),
    path("", include("crm.urls")),
    path("", include("sales.urls")),
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/", include(api_patterns)),
    # Uploaded vehicle images. For a real deployment serve /media from the web server.
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
    # Static files from the React build (JS/CSS bundles, favicon).
    re_path(r"^assets/(?P<path>.*)$", serve, {"document_root": settings.FRONTEND_DIST / "assets"}),
    re_path(r"^(?P<path>favicon\.svg)$", serve, {"document_root": settings.FRONTEND_DIST}),
    re_path(r"^(?!api/|django-admin/|media/|static/).*$", FrontendAppView.as_view(), name="frontend"),
]
