"""Explicit, temporary provisioning of the first Administrator superuser."""

from contextlib import contextmanager
from hashlib import sha256
import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import connections, models, transaction
from django.views.decorators.debug import sensitive_variables

from accounts.models import Role


class BootstrapRefused(CommandError):
    """A bootstrap failure with a fixed, safe-to-log message."""


@contextmanager
def bootstrap_lock(connection):
    # An empty users table has no row to lock. Serialize MySQL bootstraps across
    # processes without a new table, migration, or connection to another schema.
    if connection.vendor == "sqlite":
        if connection.settings_dict["NAME"] != ":memory:":
            raise BootstrapRefused("SQLite bootstrap is permitted only for in-memory tests.")
        yield
        return
    if connection.vendor != "mysql":
        raise BootstrapRefused("Administrator bootstrap requires MySQL or isolated SQLite tests.")
    name = "urban_affairs.bootstrap_admin." + sha256(
        str(connection.settings_dict["NAME"]).encode()
    ).hexdigest()[:32]
    with connection.cursor() as cursor:
        cursor.execute("SELECT GET_LOCK(%s, %s)", [name, 10])
        if cursor.fetchone() != (1,):
            raise BootstrapRefused("Administrator bootstrap lock unavailable; startup stopped.")
    try:
        yield
    finally:
        with connection.cursor() as cursor:
            cursor.execute("SELECT RELEASE_LOCK(%s)", [name])
            if cursor.fetchone() != (1,):
                raise BootstrapRefused("Administrator bootstrap lock release failed; startup stopped.")


class Command(BaseCommand):
    help = "Create the first Administrator superuser only with explicit bootstrap environment variables."
    requires_system_checks = []

    @sensitive_variables("password")
    def handle(self, *args, **options):
        enabled = os.environ.get("BOOTSTRAP_ADMIN_ENABLED", "false")
        if enabled in ("", "false"):
            self.stdout.write("Administrator bootstrap disabled.")
            return
        if enabled != "true":
            raise BootstrapRefused("BOOTSTRAP_ADMIN_ENABLED must be exactly true or false.")

        email = os.environ.get("BOOTSTRAP_ADMIN_EMAIL", "")
        password = os.environ.get("BOOTSTRAP_ADMIN_PASSWORD", "")
        if not email.strip() or not password.strip():
            raise BootstrapRefused("BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD are required.")

        try:
            User = get_user_model()
            email = User.objects.normalize_email(email)
            candidate = User(
                email=email, role=Role.ADMINISTRATOR, is_active=True,
                is_staff=True, is_superuser=True,
            )
            try:
                User._meta.get_field("email").clean(email, candidate)
            except ValidationError:
                raise BootstrapRefused("BOOTSTRAP_ADMIN_EMAIL must be a valid email address.") from None
            try:
                validate_password(password, candidate)
            except ValidationError:
                raise BootstrapRefused(
                    "BOOTSTRAP_ADMIN_PASSWORD does not satisfy the configured password validators."
                ) from None

            with bootstrap_lock(connections["default"]), transaction.atomic(using="default"):
                users = User.objects.db_manager("default")
                if users.filter(email=email).exists():
                    raise BootstrapRefused(
                        "An account already exists for BOOTSTRAP_ADMIN_EMAIL; no account changed."
                    )
                if users.filter(models.Q(role=Role.ADMINISTRATOR) | models.Q(is_superuser=True)).exists():
                    raise BootstrapRefused(
                        "An Administrator or superuser already exists; bootstrap refused."
                    )
                users.create_superuser(
                    email=email, password=password, role=Role.ADMINISTRATOR,
                    is_active=True, is_staff=True, is_superuser=True,
                )
        except BootstrapRefused:
            raise
        except Exception:
            # Driver/custom validator errors can contain sensitive inputs. Do not
            # forward them or their chained tracebacks to the deployment log.
            raise BootstrapRefused(
                "Administrator bootstrap failed; startup stopped. Check configuration and database access."
            ) from None
        finally:
            password = None

        self.stdout.write("Administrator bootstrap created one active Administrator superuser.")
