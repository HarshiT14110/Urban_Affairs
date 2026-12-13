import os

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.wsgi import get_wsgi_application
from whitenoise.middleware import WhiteNoiseMiddleware


class FrontendFiles(WhiteNoiseMiddleware):
    """Serve public assets inside Django's security middleware boundary."""

    def __call__(self, request):
        # Apply exact host validation to static responses too.
        request.get_host()
        path = request.path_info
        if path == "/api" or path.startswith("/api/"):
            return self.get_response(request)
        response = super().__call__(request)
        # WhiteNoise may short-circuit the inner clickjacking middleware.
        response.setdefault("X-Frame-Options", settings.X_FRAME_OPTIONS)
        return response


os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.production")
application = get_wsgi_application()
if not (settings.FRONTEND_ROOT / "index.html").is_file():
    raise ImproperlyConfigured("Build the frontend before starting the production application.")
