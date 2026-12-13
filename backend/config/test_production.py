import json
import os
from importlib import import_module, reload
from pathlib import Path
from runpy import run_module
from secrets import token_urlsafe
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.error import URLError

from django.core.exceptions import ImproperlyConfigured
from django.core.mail import EmailMessage, send_mail
from django.test import Client, RequestFactory, SimpleTestCase, override_settings

from .brevo import EmailBackend, EmailDeliveryError


def environment():
    return {"DJANGO_SECRET_KEY": token_urlsafe(48), "DJANGO_ALLOWED_HOSTS": "demo.example.test",
            "DJANGO_CSRF_TRUSTED_ORIGINS": "https://demo.example.test",
            "DATABASE_URL": "mysql://runtime:fixture%21@database:3306/project",
            "MYSQL_SSL_CA": "/etc/secrets/azure-mysql-ca.pem",
            "BREVO_API_KEY": "unit-test-placeholder", "DJANGO_DEFAULT_FROM_EMAIL": "sender@example.test"}


class ProductionSettingsTests(SimpleTestCase):
    def load(self, values):
        # Configuration mapping is offline; invalid-bundle tests below use the
        # real SSL parser. No driver connection is made by either path.
        with patch.dict(os.environ, values, clear=True), patch("ssl.create_default_context") as validate_ca:
            config = run_module("config.settings.production")
            validate_ca.assert_called_once_with(cafile=values["MYSQL_SSL_CA"])
            return config

    def test_valid_settings_are_secure_and_decode_database_url(self):
        config = self.load(environment())
        self.assertFalse(config["DEBUG"])
        for key in ("SESSION_COOKIE_SECURE", "SESSION_COOKIE_HTTPONLY", "CSRF_COOKIE_SECURE", "SECURE_SSL_REDIRECT"):
            self.assertTrue(config[key])
        database = config["DATABASES"]["default"]
        self.assertEqual(database["ENGINE"], "django.db.backends.mysql")
        self.assertEqual(database["PASSWORD"], "fixture!")
        self.assertEqual(database["NAME"], "project")
        self.assertEqual(config["SECURE_PROXY_SSL_HEADER"], ("HTTP_X_FORWARDED_PROTO", "https"))

    def test_required_fields_fail_closed(self):
        for key in ("DJANGO_SECRET_KEY", "DJANGO_ALLOWED_HOSTS", "DJANGO_CSRF_TRUSTED_ORIGINS", "MYSQL_SSL_CA", "BREVO_API_KEY", "DJANGO_DEFAULT_FROM_EMAIL"):
            values = environment()
            del values[key]
            with self.subTest(key=key), self.assertRaises(ImproperlyConfigured):
                self.load(values)

    def test_unsafe_hosts_origins_and_keys_are_rejected(self):
        for key, value in (("DJANGO_ALLOWED_HOSTS", "*"), ("DJANGO_ALLOWED_HOSTS", ".example.test"),
                           ("DJANGO_CSRF_TRUSTED_ORIGINS", "http://demo.example.test"),
                           ("DJANGO_CSRF_TRUSTED_ORIGINS", "https://different.example.test"),
                           ("DJANGO_CSRF_TRUSTED_ORIGINS", "https://demo.example.test/path"),
                           ("DJANGO_SECRET_KEY", "short"), ("DJANGO_DEFAULT_FROM_EMAIL", "invalid")):
            with self.subTest(key=key, value=value), self.assertRaises(ImproperlyConfigured):
                self.load({**environment(), key: value})

    def test_bad_database_urls_are_rejected_without_disclosing_credentials(self):
        for url in ("postgres://user:private-value@host/db", "mysql://user:private-value@host/",
                    "mysql://root:private-value@host/db", "mysql://user:private-value@host:bad/db",
                    "mysql://user:private-value@host/db?ssl=false"):
            with self.subTest(url=url):
                with self.assertRaises(ImproperlyConfigured) as caught:
                    self.load({**environment(), "DATABASE_URL": url})
                self.assertNotIn("private-value", str(caught.exception))

    def test_separate_database_fields_and_verified_tls(self):
        values = environment()
        del values["DATABASE_URL"]
        values.update(MYSQL_DATABASE="project", MYSQL_USER="runtime", MYSQL_PASSWORD="fixture",
                      MYSQL_HOST="database", MYSQL_SSL_CA="/certificates/ca.pem")
        database = self.load(values)["DATABASES"]["default"]
        self.assertEqual(database["OPTIONS"]["ssl_mode"], "VERIFY_IDENTITY")
        self.assertEqual(database["NAME"], "project")

    def test_ambiguous_database_configuration_is_rejected(self):
        with self.assertRaises(ImproperlyConfigured):
            self.load({**environment(), "MYSQL_USER": "another"})

    def test_database_url_also_requires_verified_tls(self):
        options = self.load(environment())["DATABASES"]["default"]["OPTIONS"]
        self.assertEqual(options["ssl_mode"], "VERIFY_IDENTITY")
        self.assertEqual(options["ssl"], {"ca": environment()["MYSQL_SSL_CA"]})

    def test_invalid_ca_bundles_fail_early_without_exposing_values(self):
        with TemporaryDirectory() as directory:
            invalid = Path(directory) / "invalid.pem"
            invalid.write_text("not a certificate", encoding="ascii")
            for path in (str(Path(directory) / "missing.pem"), directory, str(invalid), " "):
                with self.subTest(path=path), patch.dict(os.environ, {**environment(), "MYSQL_SSL_CA": path}, clear=True):
                    with self.assertRaises(ImproperlyConfigured) as caught:
                        run_module("config.settings.production")
                    self.assertIn("MYSQL_SSL_CA", str(caught.exception))
                    self.assertNotIn("fixture", str(caught.exception))
                    self.assertNotIn("not a certificate", str(caught.exception))

    def test_azure_fields_reach_the_django_mysql_driver_without_connecting(self):
        from django.db.backends.mysql.base import DatabaseWrapper

        values = environment()
        del values["DATABASE_URL"]
        values.update(MYSQL_DATABASE="urban_affairs", MYSQL_USER="urban_app", MYSQL_PASSWORD="fixture",
                      MYSQL_HOST="urban-affairs-db.mysql.database.azure.com", MYSQL_PORT="3306")
        database = self.load(values)["DATABASES"]["default"]
        with patch("MySQLdb.connect", side_effect=AssertionError("No live connections permitted")) as connect:
            parameters = DatabaseWrapper(database, alias="offline_config_check").get_connection_params()
        connect.assert_not_called()
        self.assertEqual(parameters["host"], values["MYSQL_HOST"])
        self.assertEqual(parameters["database"], "urban_affairs")
        self.assertEqual(parameters["user"], "urban_app")
        self.assertEqual(parameters["password"], "fixture")
        self.assertEqual(parameters["port"], 3306)
        self.assertEqual(parameters["ssl_mode"], "VERIFY_IDENTITY")
        self.assertEqual(parameters["ssl"], {"ca": values["MYSQL_SSL_CA"]})


@override_settings(ROOT_URLCONF="config.production_urls", ALLOWED_HOSTS=["testserver"])
class FrontendServingTests(SimpleTestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "index.html").write_text("<html>production shell</html>", encoding="utf8")
        (self.root / "assets").mkdir()
        (self.root / "assets" / "app.js").write_text("window.fixture = true;", encoding="utf8")
        self.override = override_settings(FRONTEND_ROOT=self.root)
        self.override.enable()
        self.addCleanup(self.override.disable)

    def test_portal_refreshes_receive_the_frontend_shell(self):
        for path in ("/", "/citizen/dashboard", "/officer/dashboard", "/field-worker/tasks", "/super-admin/dashboard"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response["Cache-Control"], "no-cache")
                self.assertIn(b"production shell", b"".join(response.streaming_content))
                response.close()

    def test_api_and_missing_assets_never_receive_the_shell(self):
        for path in ("/api", "/api/missing", "/api/v1/missing/", "/assets/missing.js", "/missing.css"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 404)
                self.assertNotIn(b"production shell", response.content)

    def test_frontend_rejects_write_requests(self):
        self.assertEqual(self.client.post("/citizen/dashboard").status_code, 405)

    def test_existing_csrf_endpoint_and_anonymous_write_protection(self):
        client = Client(enforce_csrf_checks=True)
        self.assertIn("csrf_token", client.get("/api/v1/auth/csrf/").json())
        self.assertEqual(client.post("/api/v1/auth/login/", data={}, content_type="application/json").status_code, 403)


class ProductionWSGIStackTests(SimpleTestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        (root / "index.html").write_text("<html>production shell</html>", encoding="utf8")
        (root / "assets").mkdir()
        (root / "assets" / "app.js").write_text("window.fixture = true;", encoding="utf8")
        # Accidental files in the reserved namespace must never shadow APIs.
        for relative in ("api/fixture", "api/v1/auth/csrf/index.html"):
            filename = root / relative
            filename.parent.mkdir(parents=True, exist_ok=True)
            filename.write_text("must not be served", encoding="utf8")
        with patch.dict(os.environ, environment(), clear=True), patch("ssl.create_default_context"):
            config = run_module("config.settings.production")
        keys = (
            "MIDDLEWARE", "ROOT_URLCONF", "DEBUG", "ALLOWED_HOSTS",
            "CSRF_TRUSTED_ORIGINS", "SECURE_PROXY_SSL_HEADER", "SECURE_SSL_REDIRECT",
            "SECURE_CONTENT_TYPE_NOSNIFF", "SECURE_HSTS_SECONDS", "X_FRAME_OPTIONS",
            "SESSION_COOKIE_SECURE", "SESSION_COOKIE_HTTPONLY", "CSRF_COOKIE_SECURE",
            "WHITENOISE_AUTOREFRESH", "WHITENOISE_USE_FINDERS", "WHITENOISE_MAX_AGE",
            "WHITENOISE_ADD_HEADERS_FUNCTION",
        )
        override = override_settings(**{key: config[key] for key in keys},
                                     FRONTEND_ROOT=root, WHITENOISE_ROOT=root)
        override.enable()
        self.addCleanup(override.disable)
        # Real WSGIHandler, real middleware and real URL/view dispatch. The test
        # settings retain the SQLite-only guard; these requests need no database.
        self.application = reload(import_module("config.production_wsgi")).application

    def request(self, path, *, proto="https", host="demo.example.test", method="GET"):
        environ = RequestFactory().generic(method, path, HTTP_HOST=host).environ
        if proto is not None:
            environ["HTTP_X_FORWARDED_PROTO"] = proto
        captured = {}

        def start_response(status, headers, exc_info=None):
            captured.update(status=int(status.split()[0]), headers=dict(headers))

        result = self.application(environ, start_response)
        try:
            captured["body"] = b"".join(result)
        finally:
            result.close()
        return captured

    def assert_security_headers(self, response):
        headers = response["headers"]
        self.assertEqual(headers["Strict-Transport-Security"], "max-age=3600")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(headers["X-Frame-Options"], "DENY")

    def test_http_redirects_static_html_spa_and_api_paths(self):
        for path in ("/assets/app.js", "/index.html", "/officer/dashboard", "/api/v1/auth/csrf/", "/api/missing"):
            with self.subTest(path=path):
                response = self.request(path, proto=None)
                self.assertEqual(response["status"], 301)
                self.assertEqual(response["headers"]["Location"], "https://demo.example.test" + path)

    def test_forwarded_http_still_redirects(self):
        self.assertEqual(self.request("/assets/app.js", proto="http")["status"], 301)

    def test_forwarded_https_serves_static_with_security_headers(self):
        response = self.request("/assets/app.js")
        self.assertEqual(response["status"], 200)
        self.assertIn(b"window.fixture", response["body"])
        self.assert_security_headers(response)

    def test_entry_documents_and_all_portal_refreshes_revalidate(self):
        for path in ("/index.html", "/", "/citizen/dashboard", "/officer/dashboard",
                     "/field-worker/tasks", "/super-admin/dashboard"):
            with self.subTest(path=path):
                response = self.request(path)
                self.assertEqual(response["status"], 200)
                self.assertIn(b"production shell", response["body"])
                self.assertEqual(response["headers"]["Cache-Control"], "no-cache")
                self.assert_security_headers(response)

    def test_unknown_api_paths_are_json_even_when_a_static_file_exists(self):
        for path in ("/api", "/api/fixture", "/api/v1/missing/", "/api/v1/auth/csrf/index.html"):
            with self.subTest(path=path):
                response = self.request(path)
                self.assertEqual(response["status"], 404)
                self.assertEqual(json.loads(response["body"]), {"detail": "Not found."})
                self.assertEqual(response["headers"]["Cache-Control"], "private, no-store")
                self.assert_security_headers(response)

    def test_real_csrf_endpoint_retains_secure_cookie_and_private_cache(self):
        response = self.request("/api/v1/auth/csrf/")
        self.assertEqual(response["status"], 200)
        self.assertIn("csrf_token", json.loads(response["body"]))
        self.assertIn("Secure", response["headers"]["Set-Cookie"])
        self.assertEqual(response["headers"]["Cache-Control"], "private, no-store")
        self.assert_security_headers(response)

    def test_static_requests_with_unapproved_hosts_are_rejected(self):
        self.assertEqual(self.request("/assets/app.js", host="unapproved.example")["status"], 400)

    def test_missing_assets_and_head_requests(self):
        self.assertEqual(self.request("/assets/missing.js")["status"], 404)
        response = self.request("/assets/app.js", method="HEAD")
        self.assertEqual(response["status"], 200)
        self.assertEqual(response["body"], b"")
        self.assert_security_headers(response)


@override_settings(BREVO_API_KEY="unit-test-placeholder", EMAIL_TIMEOUT=10,
                   DEFAULT_FROM_EMAIL="sender@example.test", EMAIL_BACKEND="config.brevo.EmailBackend")
class BrevoBackendTests(SimpleTestCase):
    def test_existing_send_mail_contract_uses_https_and_plain_text(self):
        with patch("config.brevo.HTTPSConnection") as factory:
            connection = factory.return_value
            connection.getresponse.return_value.status = 201
            self.assertEqual(send_mail("Verify", "Account ID: fixture\nOne-time token: fixture", None,
                                       ["citizen@example.test"]), 1)
        factory.assert_called_once_with("api.brevo.com", timeout=10)
        args, kwargs = connection.request.call_args
        self.assertEqual(args, ("POST", "/v3/smtp/email"))
        self.assertEqual(json.loads(kwargs["body"])["to"], [{"email": "citizen@example.test"}])
        self.assertIn("One-time token", json.loads(kwargs["body"])["textContent"])
        connection.close.assert_called_once()

    def test_provider_failure_is_sanitized_and_connection_is_closed(self):
        with patch("config.brevo.HTTPSConnection") as factory:
            connection = factory.return_value
            connection.getresponse.return_value.status = 400
            with self.assertRaisesMessage(EmailDeliveryError, "Account email delivery failed."):
                send_mail("Reset", "private token", None, ["citizen@example.test"])
            connection.getresponse.return_value.read.assert_not_called()
            connection.close.assert_called_once()

    def test_network_failure_is_sanitized(self):
        with patch("config.brevo.HTTPSConnection") as factory:
            factory.return_value.request.side_effect = URLError("sensitive driver detail")
            with self.assertRaises(EmailDeliveryError) as caught:
                send_mail("Reset", "private token", None, ["citizen@example.test"])
        self.assertNotIn("sensitive", str(caught.exception))
        self.assertIsNone(caught.exception.__cause__)

    def test_fail_silently_and_no_recipient(self):
        with patch("config.brevo.HTTPSConnection") as factory:
            factory.return_value.request.side_effect = TimeoutError()
            self.assertEqual(send_mail("Reset", "private token", None, ["citizen@example.test"], fail_silently=True), 0)
            self.assertEqual(EmailBackend().send_messages([EmailMessage("Subject", "body", to=[])]), 0)

    def test_invalid_recipient_is_rejected_before_network_access(self):
        with patch("config.brevo.HTTPSConnection") as factory:
            with self.assertRaises(EmailDeliveryError):
                send_mail("Reset", "private token", None, ["invalid"])
        factory.assert_not_called()
