import os

from django.core.exceptions import ImproperlyConfigured

from .base import *


DEBUG = True

ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,[::1]").split(",")
    if host.strip()
]
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("DJANGO_CSRF_TRUSTED_ORIGINS", "").split(",")
    if origin.strip()
]

# Local development can use HTTP on loopback.
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False

required = {
    "DJANGO_SECRET_KEY": SECRET_KEY,
    "MYSQL_DATABASE": os.getenv("MYSQL_DATABASE", ""),
    "MYSQL_USER": os.getenv("MYSQL_USER", ""),
    "MYSQL_PASSWORD": os.getenv("MYSQL_PASSWORD", ""),
}
missing = [name for name, value in required.items() if not value.strip()]
if missing:
    raise ImproperlyConfigured(
        "Set these environment variables to use local settings: " + ", ".join(missing)
    )

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.mysql",
        "NAME": required["MYSQL_DATABASE"],
        "USER": required["MYSQL_USER"],
        "PASSWORD": required["MYSQL_PASSWORD"],
        "HOST": os.getenv("MYSQL_HOST", "127.0.0.1"),
        "PORT": os.getenv("MYSQL_PORT", "3306"),
        "OPTIONS": {"charset": "utf8mb4"},
    },
}
