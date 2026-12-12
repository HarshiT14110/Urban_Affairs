import os
from runpy import run_module
from secrets import token_urlsafe
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

import manage

from .settings import base
from .test_runner import ModelSchemaTestRunner


class TestCommandSafetyTests(SimpleTestCase):
    def test_plain_test_command_selects_isolated_settings(self):
        with (
            patch.dict(os.environ, {}, clear=True),
            patch("sys.argv", ["manage.py", "test"]),
            patch("manage.execute_from_command_line") as dispatch,
        ):
            manage.main()
            self.assertEqual(os.environ["DJANGO_SETTINGS_MODULE"], "config.settings.test")

        dispatch.assert_called_once_with(["manage.py", "test"])
        self.assertEqual(settings.DATABASES["default"]["ENGINE"], "django.db.backends.sqlite3")
        self.assertEqual(settings.DATABASES["default"]["NAME"], ":memory:")

    def test_mysql_settings_are_rejected_before_django_dispatch(self):
        cases = (
            (["--settings=config.settings.local"], {}),
            (["--settings", "config.settings.local"], {}),
            (["--setting=config.settings.local"], {}),
            ([], {"DJANGO_SETTINGS_MODULE": "config.settings.local"}),
        )
        for arguments, environment in cases:
            with (
                self.subTest(arguments=arguments, environment=environment),
                patch.dict(os.environ, environment, clear=True),
                patch("sys.argv", ["manage.py", "test", *arguments]),
                patch("manage.execute_from_command_line") as dispatch,
            ):
                with self.assertRaisesMessage(SystemExit, "Tests require config.settings.test"):
                    manage.main()
                dispatch.assert_not_called()

    def test_alternate_runner_is_rejected_before_django_dispatch(self):
        with (
            patch.dict(os.environ, {}, clear=True),
            patch("sys.argv", ["manage.py", "test", "--testrunner=django.test.runner.DiscoverRunner"]),
            patch("manage.execute_from_command_line") as dispatch,
        ):
            with self.assertRaisesMessage(SystemExit, "Tests must use the configured"):
                manage.main()
            dispatch.assert_not_called()

    def test_runner_rejects_unsafe_databases_before_obtaining_a_connection(self):
        sqlite = {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}
        for databases in (
            {"default": {"ENGINE": "django.db.backends.mysql", "NAME": "dev"}},
            {"default": {**sqlite, "NAME": "test.sqlite3"}},
            {"default": sqlite, "other": sqlite},
        ):
            with self.subTest(databases=databases):
                connections = MagicMock()
                connections.databases = databases
                with patch("config.test_runner.connections", connections):
                    with self.assertRaisesMessage(RuntimeError, "require an in-memory SQLite"):
                        ModelSchemaTestRunner().setup_databases()
                connections.__getitem__.assert_not_called()


class LocalSettingsTests(SimpleTestCase):
    def test_missing_values_are_reported_by_name_without_secrets(self):
        secret = token_urlsafe(48)
        with (
            patch.dict(os.environ, {"MYSQL_PASSWORD": secret, "MYSQL_USER": " "}, clear=True),
            patch.object(base, "SECRET_KEY", ""),
        ):
            with self.assertRaises(ImproperlyConfigured) as error:
                run_module("config.settings.local")

        message = str(error.exception)
        for name in ("DJANGO_SECRET_KEY", "MYSQL_DATABASE", "MYSQL_USER"):
            self.assertIn(name, message)
        self.assertNotIn("MYSQL_PASSWORD", message)
        self.assertNotIn(secret, message)
