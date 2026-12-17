"""Optional one-time bootstrap, then replace this process with Gunicorn."""

import os
import sys


BOOTSTRAP_VARIABLES = (
    "BOOTSTRAP_ADMIN_EMAIL", "BOOTSTRAP_ADMIN_PASSWORD", "BOOTSTRAP_ADMIN_ENABLED",
)
GUNICORN = ["gunicorn", "--config", "gunicorn.conf.py", "config.production_wsgi:application"]


def bootstrap_administrator():
    import django
    from django.core.management import call_command
    from django.db import connections

    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.production")
    try:
        django.setup()
        from accounts.management.commands.bootstrap_admin import BootstrapRefused

        try:
            call_command("bootstrap_admin")
        except BootstrapRefused as error:
            sys.stderr.write(str(error) + "\n")
            raise
    finally:
        connections.close_all()


def main():
    try:
        enabled = os.environ.get("BOOTSTRAP_ADMIN_ENABLED", "false")
        if enabled == "true":
            bootstrap_administrator()
        elif enabled not in ("", "false"):
            raise ValueError("Invalid bootstrap flag")
    except Exception:
        # The command reports safe validation errors. Never print arbitrary
        # exception details, credentials, or settings in the startup wrapper.
        sys.stderr.write("Administrator bootstrap did not complete; Gunicorn was not started.\n")
        return 1
    finally:
        for name in BOOTSTRAP_VARIABLES:
            os.environ.pop(name, None)

    os.execvp(GUNICORN[0], GUNICORN)


if __name__ == "__main__":
    raise SystemExit(main())
