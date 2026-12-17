from io import StringIO
import os
from secrets import token_urlsafe
import traceback
from unittest.mock import MagicMock, patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase

from accounts.management.commands.bootstrap_admin import BootstrapRefused, bootstrap_lock
from accounts.managers import UserManager
from accounts.models import Role, User
import start_production


class BootstrapAdminTests(TestCase):
    def setUp(self):
        self.password = token_urlsafe(36)
        self.environment = {
            "BOOTSTRAP_ADMIN_ENABLED": "true",
            "BOOTSTRAP_ADMIN_EMAIL": "  Owner@EXAMPLE.test  ",
            "BOOTSTRAP_ADMIN_PASSWORD": self.password,
        }
        self.output, self.errors = StringIO(), StringIO()

    def run_command(self, **changes):
        with patch.dict(os.environ, {**self.environment, **changes}, clear=True):
            call_command("bootstrap_admin", stdout=self.output, stderr=self.errors)

    def test_creates_one_normalized_active_administrator_using_password_hashing(self):
        self.run_command()
        user = User.objects.get()
        self.assertEqual(user.email, "owner@example.test")
        self.assertEqual(user.role, Role.ADMINISTRATOR)
        self.assertTrue(user.is_active)
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)
        self.assertTrue(user.check_password(self.password))
        self.assertNotEqual(user.password, self.password)
        self.assertNotIn(self.password, self.output.getvalue() + self.errors.getvalue())
        self.assertNotIn(user.password, self.output.getvalue() + self.errors.getvalue())

    def test_disabled_does_not_query_database_or_require_credentials(self):
        for enabled in ("", "false"):
            with self.subTest(enabled=enabled), self.assertNumQueries(0):
                self.run_command(BOOTSTRAP_ADMIN_ENABLED=enabled, BOOTSTRAP_ADMIN_EMAIL="", BOOTSTRAP_ADMIN_PASSWORD="")

    def test_missing_flag_disables_bootstrap(self):
        with patch.dict(os.environ, {}, clear=True), self.assertNumQueries(0):
            call_command("bootstrap_admin", stdout=self.output)

    def test_nonliteral_true_is_rejected_without_database_access(self):
        for enabled in ("TRUE", "True", "1", " true", "true "):
            with self.subTest(enabled=enabled), self.assertNumQueries(0):
                with self.assertRaises(BootstrapRefused):
                    self.run_command(BOOTSTRAP_ADMIN_ENABLED=enabled)

    def test_missing_credentials_are_rejected(self):
        for key in ("BOOTSTRAP_ADMIN_EMAIL", "BOOTSTRAP_ADMIN_PASSWORD"):
            with self.subTest(key=key), self.assertNumQueries(0):
                with self.assertRaises(BootstrapRefused):
                    self.run_command(**{key: " "})

    def test_invalid_or_overlong_email_is_rejected(self):
        for email in ("not-an-address", "x" * 250 + "@example.test"):
            with self.subTest(email=email), self.assertNumQueries(0):
                with self.assertRaisesMessage(BootstrapRefused, "valid email"):
                    self.run_command(BOOTSTRAP_ADMIN_EMAIL=email)
        self.assertFalse(User.objects.exists())

    def test_configured_password_validators_are_enforced(self):
        for password in ("short", "password", "12345678901234567890"):
            with self.subTest(password=password), self.assertNumQueries(0):
                with self.assertRaisesMessage(BootstrapRefused, "password validators"):
                    self.run_command(BOOTSTRAP_ADMIN_PASSWORD=password)
        self.assertFalse(User.objects.exists())

    def test_password_is_not_trimmed(self):
        password = "  " + self.password + "  "
        self.run_command(BOOTSTRAP_ADMIN_PASSWORD=password)
        user = User.objects.get()
        self.assertTrue(user.check_password(password))
        self.assertFalse(user.check_password(self.password))

    def test_existing_email_is_never_promoted_reset_or_modified(self):
        user = User.objects.create_user("owner@example.test", token_urlsafe(36), is_active=False)
        before = User.objects.values().get(pk=user.pk)
        with self.assertRaisesMessage(BootstrapRefused, "already exists for BOOTSTRAP_ADMIN_EMAIL"):
            self.run_command()
        self.assertEqual(User.objects.values().get(pk=user.pk), before)
        self.assertEqual(User.objects.count(), 1)

    def test_existing_administrator_blocks_another_bootstrap_even_if_inactive(self):
        User.objects.create_user("administrator@example.test", role=Role.ADMINISTRATOR, is_active=False)
        with self.assertRaisesMessage(BootstrapRefused, "Administrator or superuser already exists"):
            self.run_command()
        self.assertEqual(User.objects.count(), 1)

    def test_repeated_runs_and_different_email_cannot_create_second_administrator(self):
        self.run_command()
        before = User.objects.values().get()
        for email in ("OWNER@EXAMPLE.TEST", "another@example.test"):
            with self.subTest(email=email), self.assertRaises(BootstrapRefused):
                self.run_command(BOOTSTRAP_ADMIN_EMAIL=email)
        self.assertEqual(User.objects.values().get(), before)

    def test_failure_after_insert_rolls_back_and_redacts_exception(self):
        create = UserManager.create_superuser

        def failing_create(manager, *args, **kwargs):
            create(manager, *args, **kwargs)
            raise RuntimeError(self.password)

        with patch.object(UserManager, "create_superuser", failing_create):
            with self.assertRaises(BootstrapRefused) as caught:
                self.run_command()
        self.assertFalse(User.objects.exists())
        self.assertNotIn(self.password, "".join(traceback.format_exception(caught.exception)))
        self.assertNotIn(self.password, self.output.getvalue() + self.errors.getvalue())

    def test_arbitrary_command_error_from_dependency_is_also_redacted(self):
        with patch.object(UserManager, "create_superuser", side_effect=CommandError(self.password)):
            with self.assertRaises(BootstrapRefused) as caught:
                self.run_command()
        self.assertNotIn(self.password, "".join(traceback.format_exception(caught.exception)))
        self.assertFalse(User.objects.exists())


class BootstrapLockTests(SimpleTestCase):
    def connection(self, rows):
        connection = MagicMock(vendor="mysql", settings_dict={"NAME": "isolated-test"})
        cursor = connection.cursor.return_value.__enter__.return_value
        cursor.fetchone.side_effect = rows
        return connection, cursor

    def test_mysql_lock_has_bounded_wait_and_is_released(self):
        connection, cursor = self.connection([(1,), (1,)])
        with bootstrap_lock(connection):
            pass
        self.assertEqual(cursor.execute.call_args_list[0].args[0], "SELECT GET_LOCK(%s, %s)")
        name, timeout = cursor.execute.call_args_list[0].args[1]
        self.assertLessEqual(len(name), 64)
        self.assertEqual(timeout, 10)
        cursor.execute.assert_called_with("SELECT RELEASE_LOCK(%s)", [name])

    def test_busy_or_failed_mysql_lock_prevents_creation(self):
        for result in ((0,), (None,)):
            connection, cursor = self.connection([result])
            with self.subTest(result=result), self.assertRaises(BootstrapRefused):
                with bootstrap_lock(connection):
                    self.fail("Entered bootstrap without owning the lock")
            self.assertEqual(cursor.execute.call_count, 1)

    def test_mysql_lock_is_released_when_creation_fails(self):
        connection, cursor = self.connection([(1,), (1,)])
        with self.assertRaises(ValueError):
            with bootstrap_lock(connection):
                raise ValueError("test failure")
        self.assertEqual(cursor.execute.call_count, 2)

    def test_release_failure_does_not_report_success(self):
        connection, _ = self.connection([(1,), (0,)])
        with self.assertRaisesMessage(BootstrapRefused, "release failed"):
            with bootstrap_lock(connection):
                pass

    def test_file_backed_sqlite_is_rejected(self):
        connection = MagicMock(vendor="sqlite", settings_dict={"NAME": "not-an-in-memory-test"})
        with self.assertRaises(BootstrapRefused):
            with bootstrap_lock(connection):
                self.fail("File-backed SQLite was accepted")

    def test_unreviewed_database_backend_is_rejected(self):
        connection = MagicMock(vendor="postgresql")
        with self.assertRaises(BootstrapRefused):
            with bootstrap_lock(connection):
                self.fail("Unreviewed database backend was accepted")


class ProductionStartupTests(SimpleTestCase):
    def run_startup(self, enabled=None, failure=None):
        environment = {
            "BOOTSTRAP_ADMIN_EMAIL": "owner@example.test",
            "BOOTSTRAP_ADMIN_PASSWORD": token_urlsafe(36),
            "PRESERVED_VARIABLE": "unchanged",
        }
        if enabled is not None:
            environment["BOOTSTRAP_ADMIN_ENABLED"] = enabled
        observed = {}
        events = []

        def provision():
            events.append("bootstrap")
            if failure:
                raise failure

        def execute(*args):
            events.append("gunicorn")
            observed["variables_removed"] = all(key not in os.environ for key in start_production.BOOTSTRAP_VARIABLES)
            observed["other_preserved"] = os.environ["PRESERVED_VARIABLE"] == "unchanged"

        errors = StringIO()
        with (
            patch.dict(os.environ, environment, clear=True),
            patch.object(start_production, "bootstrap_administrator", side_effect=provision) as bootstrap,
            patch.object(start_production.os, "execvp", side_effect=execute) as execvp,
            patch("sys.stderr", errors),
        ):
            result = start_production.main()
            self.assertTrue(all(key not in os.environ for key in start_production.BOOTSTRAP_VARIABLES))
        observed["order"] = events
        return result, bootstrap, execvp, observed, errors.getvalue()

    def test_unset_or_false_starts_existing_gunicorn_without_bootstrap(self):
        for flag in (None, "", "false"):
            result, bootstrap, execute, observed, _ = self.run_startup(flag)
            self.assertIsNone(result)
            bootstrap.assert_not_called()
            execute.assert_called_once_with("gunicorn", start_production.GUNICORN)
            self.assertEqual(observed, {
                "variables_removed": True, "other_preserved": True, "order": ["gunicorn"],
            })

    def test_enabled_bootstrap_completes_before_gunicorn(self):
        result, bootstrap, execute, observed, _ = self.run_startup("true")
        self.assertIsNone(result)
        bootstrap.assert_called_once_with()
        execute.assert_called_once_with("gunicorn", start_production.GUNICORN)
        self.assertTrue(observed["variables_removed"])
        self.assertEqual(observed["order"], ["bootstrap", "gunicorn"])

    def test_bootstrap_failure_stops_startup_without_sensitive_exception_output(self):
        secret = token_urlsafe(36)
        result, _, execute, _, errors = self.run_startup("true", failure=RuntimeError(secret))
        self.assertEqual(result, 1)
        execute.assert_not_called()
        self.assertNotIn(secret, errors)
        self.assertIn("Gunicorn was not started", errors)

    def test_invalid_flag_stops_startup(self):
        result, bootstrap, execute, _, _ = self.run_startup("TRUE")
        self.assertEqual(result, 1)
        bootstrap.assert_not_called()
        execute.assert_not_called()

    def test_django_command_runs_and_database_connection_is_closed(self):
        with (
            patch("django.setup") as setup,
            patch("django.core.management.call_command") as command,
            patch("django.db.connections.close_all") as close,
        ):
            start_production.bootstrap_administrator()
        setup.assert_called_once_with()
        command.assert_called_once_with("bootstrap_admin")
        close.assert_called_once_with()

    def test_safe_command_refusal_is_reported_and_connection_closed(self):
        errors = StringIO()
        with (
            patch("django.setup"),
            patch("django.core.management.call_command", side_effect=BootstrapRefused("Existing account; no changes.")),
            patch("django.db.connections.close_all") as close,
            patch("sys.stderr", errors),
        ):
            with self.assertRaises(BootstrapRefused):
                start_production.bootstrap_administrator()
        close.assert_called_once_with()
        self.assertIn("Existing account; no changes.", errors.getvalue())
