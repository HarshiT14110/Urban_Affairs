"""Production configuration. Values come only from the process environment."""

from pathlib import Path
import ssl
from urllib.parse import unquote, urlsplit

from django.core.exceptions import ImproperlyConfigured
from django.core.validators import validate_email
from django.core.exceptions import ValidationError

from .base import *


def required(name):
    value = os.environ.get(name, "")
    if not value.strip():
        raise ImproperlyConfigured(f"Set the required environment variable {name}.")
    return value


SECRET_KEY = required("DJANGO_SECRET_KEY")
if len(SECRET_KEY) < 50 or len(set(SECRET_KEY)) < 5 or SECRET_KEY.startswith("django-insecure-"):
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be a strong production key.")

ALLOWED_HOSTS = [host.strip() for host in required("DJANGO_ALLOWED_HOSTS").split(",")]
if any(not host or host.startswith(".") or any(char in host for char in "/*:@") for host in ALLOWED_HOSTS):
    raise ImproperlyConfigured("DJANGO_ALLOWED_HOSTS must contain exact DNS hostnames.")
CSRF_TRUSTED_ORIGINS = [origin.strip() for origin in required("DJANGO_CSRF_TRUSTED_ORIGINS").split(",")]
for origin in CSRF_TRUSTED_ORIGINS:
    parsed = urlsplit(origin)
    if (parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS
            or parsed.netloc != parsed.hostname or parsed.path or parsed.query or parsed.fragment):
        raise ImproperlyConfigured("CSRF origins must be HTTPS origins matching allowed hosts.")

database_url = os.environ.get("DATABASE_URL", "")
if database_url:
    if any(os.environ.get(name) for name in ("MYSQL_DATABASE", "MYSQL_USER", "MYSQL_PASSWORD", "MYSQL_HOST", "MYSQL_PORT")):
        raise ImproperlyConfigured("Use DATABASE_URL or MYSQL_* connection fields, not both.")
    try:
        parsed = urlsplit(database_url)
        if (parsed.scheme != "mysql" or not parsed.hostname or not parsed.username
                or not parsed.password or not parsed.path.strip("/") or parsed.query or parsed.fragment):
            raise ValueError
        database = {"NAME": unquote(parsed.path[1:]), "USER": unquote(parsed.username),
                    "PASSWORD": unquote(parsed.password), "HOST": parsed.hostname,
                    "PORT": str(parsed.port or 3306)}
    except ValueError:
        raise ImproperlyConfigured("DATABASE_URL must be a complete MySQL connection URL without options.") from None
else:
    database = {"NAME": required("MYSQL_DATABASE"), "USER": required("MYSQL_USER"),
                "PASSWORD": required("MYSQL_PASSWORD"), "HOST": required("MYSQL_HOST"),
                "PORT": os.environ.get("MYSQL_PORT", "3306")}
if database["USER"].lower() == "root":
    raise ImproperlyConfigured("Production application access requires a dedicated database account.")
try:
    if not 1 <= int(database["PORT"]) <= 65535:
        raise ValueError
except ValueError:
    raise ImproperlyConfigured("The database port must be between 1 and 65535.") from None

options = {"charset": "utf8mb4", "connect_timeout": 5, "read_timeout": 30, "write_timeout": 30,
           "isolation_level": "read committed"}
# All production database connections must verify the CA and server hostname.
# Render mounts this bundle at runtime; never copy it or credentials into images.
ssl_ca = required("MYSQL_SSL_CA")
try:
    ssl.create_default_context(cafile=ssl_ca)
except (OSError, ValueError):
    raise ImproperlyConfigured("MYSQL_SSL_CA must identify a readable, valid PEM CA bundle.") from None
options.update(ssl={"ca": ssl_ca}, ssl_mode="VERIFY_IDENTITY")
DATABASES = {"default": {"ENGINE": "django.db.backends.mysql", **database,
                         "OPTIONS": options, "CONN_MAX_AGE": 0}}

DEBUG = False
ROOT_URLCONF = "config.production_urls"
WSGI_APPLICATION = "config.production_wsgi.application"
FRONTEND_ROOT = Path(__file__).resolve().parents[3] / "frontend" / "dist"
WHITENOISE_ROOT = FRONTEND_ROOT
WHITENOISE_AUTOREFRESH = False
WHITENOISE_USE_FINDERS = False
WHITENOISE_MAX_AGE = 60


def frontend_headers(headers, path, url):
    # Revalidate the entry document after every deployment, including direct URLs.
    if path.lower().endswith(".html"):
        headers["Cache-Control"] = "no-cache"


WHITENOISE_ADD_HEADERS_FUNCTION = frontend_headers
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_HSTS_SECONDS = 3600
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False
X_FRAME_OPTIONS = "DENY"
MIDDLEWARE = [
    MIDDLEWARE[0],
    "config.production_wsgi.FrontendFiles",
    *MIDDLEWARE[1:],
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

EMAIL_BACKEND = "config.brevo.EmailBackend"
BREVO_API_KEY = required("BREVO_API_KEY")
DEFAULT_FROM_EMAIL = required("DJANGO_DEFAULT_FROM_EMAIL")
try:
    validate_email(DEFAULT_FROM_EMAIL)
except ValidationError:
    raise ImproperlyConfigured("DJANGO_DEFAULT_FROM_EMAIL must be the verified sender email address.") from None
EMAIL_TIMEOUT = 10
