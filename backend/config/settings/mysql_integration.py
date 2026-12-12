"""Settings usable only from the dedicated integration entry point."""

import os
from secrets import token_urlsafe

from config.mysql_it import ACCOUNT, ENGINE, HOST, PORT, SCHEMA, configuration, read_target, require

from .base import *


target_uuid = read_target(os.environ)
configured = configuration()
require(configured.server_uuid == target_uuid, "The configured integration server UUID changed.")

SECRET_KEY = token_urlsafe(48)
DATABASES = {
    "default": {
        "ENGINE": ENGINE,
        "NAME": SCHEMA,
        "HOST": HOST,
        "PORT": str(PORT),
        "USER": ACCOUNT,
        "PASSWORD": configured.password,
        "OPTIONS": {
            "charset": "utf8mb4",
            "isolation_level": "read committed",
            "multi_statements": False,
            "connect_timeout": 5,
            "read_timeout": 15,
            "write_timeout": 15,
        },
    }
}
