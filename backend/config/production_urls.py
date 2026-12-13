from pathlib import PurePosixPath

from django.conf import settings
from django.http import FileResponse, Http404, JsonResponse
from django.urls import re_path
from django.views.decorators.http import require_safe

from .urls import urlpatterns as api_patterns


def api_not_found(request):
    response = JsonResponse({"detail": "Not found."}, status=404)
    response["Cache-Control"] = "private, no-store"
    return response


@require_safe
def frontend(request, path=""):
    # Missing assets must remain 404s instead of receiving HTML as JavaScript.
    if path.startswith("assets/") or PurePosixPath(path).suffix:
        raise Http404
    try:
        index = (settings.FRONTEND_ROOT / "index.html").open("rb")
    except FileNotFoundError:
        raise Http404 from None
    response = FileResponse(index, content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response


urlpatterns = [
    *api_patterns,
    re_path(r"^api(?:/.*)?$", api_not_found),
    re_path(r"^(?P<path>.*)$", frontend),
]
