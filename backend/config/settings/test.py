from secrets import token_urlsafe

from .base import *


SECRET_KEY = token_urlsafe(48)

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    },
}

