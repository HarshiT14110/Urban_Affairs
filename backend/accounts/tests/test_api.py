from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import Role, User
from accounts.services import RESET, VERIFY
from organization.models import Department
from organization.services import activate_membership


API = "/api/v1/"
PASSWORD = "Example!Civic-4820-passphrase"
NEW_PASSWORD = "Different!Civic-1592-passphrase"


def token_data(password=PASSWORD):
    body = mail.outbox[-1].body.splitlines()
    return {
        "uid": next(line.split(": ", 1)[1] for line in body if line.startswith("Account ID: ")),
        "token": next(line.split(": ", 1)[1] for line in body if line.startswith("One-time token: ")),
        "password": password,
    }


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
)
class AuthApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.citizen = User.objects.create_user("existing@example.com", PASSWORD)

    def setUp(self):
        cache.clear()
        mail.outbox = []
        self.browser = APIClient(enforce_csrf_checks=True)
        self.csrf = self.browser.get(API + "auth/csrf/").json()["csrf_token"]

    def post(self, path, data, client=None):
        return (client or self.browser).post(API + path, data, format="json", HTTP_X_CSRFTOKEN=self.csrf)

    def test_citizen_registers_verifies_then_logs_in_and_token_cannot_be_reused(self):
        with self.captureOnCommitCallbacks(execute=True):
            registration = self.post("auth/register/", {"email": "  New@EXAMPLE.com  "})
        self.assertEqual(registration.status_code, 202)
        user = User.objects.get(email="new@example.com")
        self.assertEqual(user.role, Role.CITIZEN)
        self.assertFalse(user.is_active)
        self.assertFalse(user.has_usable_password())
        self.assertEqual(mail.outbox[-1].to, [user.email])
        credentials = {"email": user.email, "password": PASSWORD}
        self.assertEqual(self.post("auth/login/", credentials).status_code, 401)
        token = token_data()
        self.assertEqual(self.post("auth/verify-email/", {**token, "password": "password"}).status_code, 400)
        self.assertEqual(self.post("auth/verify-email/", token).status_code, 204)
        self.assertEqual(self.post("auth/verify-email/", token).status_code, 400)
        login = self.post("auth/login/", {"email": "NEW@example.com", "password": PASSWORD})
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()["role"], Role.CITIZEN)

    def test_duplicate_and_role_injection_leave_existing_account_unchanged(self):
        with self.captureOnCommitCallbacks(execute=True):
            existing = self.post("auth/register/", {"email": " EXISTING@Example.COM "})
            pending = self.post("auth/register/", {"email": "new@example.com"})
        self.assertEqual(existing.status_code, 202)
        self.assertEqual(existing.json(), pending.json())
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(User.objects.filter(email=self.citizen.email).count(), 1)
        self.assertEqual(self.post("auth/register/", {"email": "a@example.com", "role": "administrator"}).status_code, 400)
        self.citizen.refresh_from_db()
        self.assertTrue(self.citizen.is_active)
        self.assertTrue(self.citizen.check_password(PASSWORD))

    def test_password_reset_generic_response_one_time_token_and_session_invalidation(self):
        self.assertEqual(self.post("auth/login/", {"email": self.citizen.email, "password": PASSWORD}).status_code, 200)
        original_session = self.browser.cookies[settings.SESSION_COOKIE_NAME].value
        resetter = APIClient(enforce_csrf_checks=True)
        self.csrf = resetter.get(API + "auth/csrf/").json()["csrf_token"]
        with self.captureOnCommitCallbacks(execute=True):
            known = self.post("auth/password-reset/", {"email": self.citizen.email}, resetter)
            unknown = self.post("auth/password-reset/", {"email": "missing@example.com"}, resetter)
        self.assertEqual(known.status_code, 202)
        self.assertEqual(known.json(), unknown.json())
        self.assertEqual(len(mail.outbox), 1)
        payload = token_data(NEW_PASSWORD)
        self.assertEqual(self.post("auth/verify-email/", payload, resetter).status_code, 400)
        self.assertEqual(self.post("auth/password-reset/confirm/", payload, resetter).status_code, 204)
        self.assertEqual(self.post("auth/password-reset/confirm/", payload, resetter).status_code, 400)
        self.assertEqual(self.browser.cookies[settings.SESSION_COOKIE_NAME].value, original_session)
        self.assertEqual(self.browser.get(API + "auth/me/").status_code, 403)
        self.assertEqual(self.post("auth/login/", {"email": self.citizen.email, "password": PASSWORD}, resetter).status_code, 401)
        self.assertEqual(self.post("auth/login/", {"email": self.citizen.email, "password": NEW_PASSWORD}, resetter).status_code, 200)

    @override_settings(PASSWORD_RESET_TIMEOUT=1)
    def test_expired_and_malformed_tokens_are_rejected(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.post("auth/register/", {"email": "expire@example.com"})
        with patch.object(VERIFY, "_now", return_value=VERIFY._now() + timedelta(seconds=2)):
            self.assertEqual(self.post("auth/verify-email/", token_data()).status_code, 400)
        self.assertEqual(self.post("auth/verify-email/", {**token_data(), "uid": "invalid"}).status_code, 400)
        self.assertFalse(User.objects.get(email="expire@example.com").is_active)

    @override_settings(PASSWORD_RESET_TIMEOUT=1)
    def test_password_reset_confirmation_rejects_invalid_expired_and_weak_input(self):
        now = RESET._now()
        with patch.object(RESET, "_now", return_value=now), self.captureOnCommitCallbacks(execute=True):
            self.post("auth/password-reset/", {"email": self.citizen.email})
        payload = token_data(NEW_PASSWORD)
        path = "auth/password-reset/confirm/"
        with patch.object(RESET, "_now", return_value=now):
            invalid = self.post(path, {**payload, "token": "invalid"})
            weak = self.post(path, {**payload, "password": "12345678"})
        with patch.object(RESET, "_now", return_value=now + timedelta(seconds=2)):
            expired = self.post(path, payload)
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(expired.status_code, 400)
        self.assertEqual(invalid.json(), expired.json())
        self.assertIn("token", expired.json())
        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.json())
        self.citizen.refresh_from_db()
        self.assertTrue(self.citizen.check_password(PASSWORD))

    def test_public_writes_require_csrf_and_login_rotates_token_and_session(self):
        credentials = {"email": self.citizen.email, "password": PASSWORD}
        for path in ("auth/login/", "auth/register/", "auth/password-reset/",
                     "auth/password-reset/confirm/", "auth/verify-email/"):
            with self.subTest(path=path):
                response = self.browser.post(API + path, {}, format="json")
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json(), {"detail": "CSRF verification failed."})
        self.assertEqual(self.browser.get(API + "auth/me/").status_code, 403)
        old_csrf = self.csrf
        login = self.post("auth/login/", credentials)
        session_cookie = login.cookies[settings.SESSION_COOKIE_NAME]
        self.assertTrue(session_cookie["httponly"])
        self.assertTrue(session_cookie["secure"])
        self.assertEqual(session_cookie["samesite"], "Lax")
        self.assertEqual(session_cookie["max-age"], "")
        self.assertEqual(self.post("auth/logout/", {}).status_code, 403)
        self.csrf = self.browser.get(API + "auth/csrf/").json()["csrf_token"]
        self.assertNotEqual(self.csrf, old_csrf)
        self.assertEqual(self.post("auth/logout/", {}).status_code, 204)
        self.assertEqual(self.browser.get(API + "auth/me/").status_code, 403)

    def test_remember_me_has_existing_bounded_expiry_and_profile_only_allows_names(self):
        response = self.post("auth/login/", {"email": self.citizen.email, "password": PASSWORD, "remember_me": True})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.cookies[settings.SESSION_COOKIE_NAME]["max-age"], settings.SESSION_COOKIE_AGE)
        self.csrf = self.browser.get(API + "auth/csrf/").json()["csrf_token"]
        path = API + "auth/me/"
        self.assertEqual(self.browser.patch(path, {"role": "officer"}, format="json", HTTP_X_CSRFTOKEN=self.csrf).status_code, 400)
        self.assertEqual(self.browser.patch(path, {"email": "other@example.com"}, format="json", HTTP_X_CSRFTOKEN=self.csrf).status_code, 400)
        response = self.browser.patch(path, {"first_name": "Asha"}, format="json", HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["first_name"], "Asha")
        self.assertNotIn("is_superuser", response.json())

    def test_citizen_profile_has_no_cross_account_target(self):
        other = User.objects.create_user("other@example.com", first_name="Other")
        self.assertEqual(self.post("auth/login/", {"email": self.citizen.email, "password": PASSWORD}).status_code, 200)
        self.csrf = self.browser.get(API + "auth/csrf/").json()["csrf_token"]
        path = API + "auth/me/"
        self.assertEqual(self.browser.get(path, {"id": other.pk}).json()["id"], self.citizen.pk)
        self.assertEqual(self.browser.get(f"{path}{other.pk}/").status_code, 404)
        for field, value in {"id": other.pk, "is_active": False, "is_staff": True, "is_superuser": True,
                             "membership": 1, "email_verified": True}.items():
            with self.subTest(field=field):
                result = self.browser.patch(path, {field: value, "first_name": "Changed"}, format="json",
                                            HTTP_X_CSRFTOKEN=self.csrf)
                self.assertEqual(result.status_code, 400)
        self.assertEqual(self.browser.get(path).json()["first_name"], "")
        other.refresh_from_db()
        self.assertEqual(other.first_name, "Other")


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class StaffApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user("admin@example.com", role=Role.ADMINISTRATOR)
        cls.officer = User.objects.create_user("officer@example.com", role=Role.OFFICER)
        cls.citizen = User.objects.create_user("citizen@example.com")
        cls.worker = User.objects.create_user("worker@example.com", role=Role.FIELD_WORKER)
        cls.department = Department.objects.create(code="roads", name="Roads")

    def setUp(self):
        cache.clear()
        mail.outbox = []
        self.client = APIClient()

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def test_all_four_roles_can_update_own_names_without_changing_security_or_membership(self):
        for user in (self.citizen, self.officer, self.worker, self.admin):
            with self.subTest(role=user.role):
                if user.role in (Role.OFFICER, Role.FIELD_WORKER):
                    activate_membership(user, self.department)
                periods = list(user.department_membership_periods.values_list(
                    "pk", "membership_id", "started_at", "ended_at",
                ))
                identity = (user.email, user.password, user.role, user.is_active, user.is_staff, user.is_superuser)
                self.authenticate(user)
                self.assertEqual(self.client.get(API + "auth/me/").json()["first_name"], "")
                result = self.client.patch(API + "auth/me/", {
                    "first_name": "  Updated  ", "last_name": "Person",
                }, format="json")
                self.assertEqual(result.status_code, 200, result.data)
                self.assertEqual((result.data["first_name"], result.data["last_name"]), ("Updated", "Person"))
                user.refresh_from_db()
                self.assertEqual(user.get_full_name(), "Updated Person")
                self.assertEqual(identity, (user.email, user.password, user.role, user.is_active,
                                            user.is_staff, user.is_superuser))
                self.assertEqual(periods, list(user.department_membership_periods.values_list(
                    "pk", "membership_id", "started_at", "ended_at",
                )))
                self.assertEqual(self.client.patch(API + "auth/me/", {
                    "role": Role.CITIZEN, "is_superuser": True,
                }, format="json").status_code, 400)

    def test_staff_management_rejects_unauthenticated_and_all_other_roles(self):
        for user in (None, self.citizen, self.officer, self.worker):
            with self.subTest(user=user):
                self.authenticate(user)
                self.assertEqual(self.client.get(API + "staff/").status_code, 403)
                self.assertEqual(self.client.post(API + "staff/invitations/", {}).status_code, 403)
                self.assertEqual(self.client.post(API + f"staff/{self.officer.pk}/role/", {}).status_code, 403)
                self.assertEqual(self.client.post(API + f"staff/{self.officer.pk}/deactivate/", {}).status_code, 403)

    def test_administrator_invites_staff_without_public_escalation_or_duplicate(self):
        self.authenticate(self.admin)
        invite = API + "staff/invitations/"
        self.assertEqual(self.client.post(invite, {"email": self.citizen.email, "role": Role.OFFICER}).status_code, 400)
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(invite, {"email": " NEW@Example.com ", "role": Role.OFFICER})
        self.assertEqual(response.status_code, 202)
        pending = User.objects.get(email="new@example.com")
        self.assertFalse(pending.is_active)
        self.assertFalse(pending.is_staff)
        self.assertFalse(pending.has_usable_password())
        payload = token_data()
        self.authenticate(None)
        self.assertEqual(self.client.post(API + "auth/verify-email/", payload, format="json").status_code, 400)
        self.assertEqual(self.client.post(API + "auth/invitations/accept/", payload, format="json").status_code, 204)
        self.assertEqual(self.client.post(API + "auth/invitations/accept/", payload, format="json").status_code, 400)
        pending.refresh_from_db()
        self.assertEqual(pending.role, Role.OFFICER)
        self.assertTrue(pending.is_active)
        self.assertTrue(pending.check_password(PASSWORD))

    def test_last_administrator_and_django_privileges_are_protected(self):
        self.authenticate(self.admin)
        change = API + f"staff/{self.admin.pk}/role/"
        self.assertEqual(self.client.post(change, {"role": Role.CITIZEN}).status_code, 400)
        self.assertEqual(self.client.post(API + f"staff/{self.admin.pk}/deactivate/", {}).status_code, 400)
        self.assertEqual(self.client.post(change, {"role": "super_admin"}).status_code, 400)
        privileged = User.objects.create_superuser("django-admin@example.com", PASSWORD)
        self.assertEqual(self.client.post(API + f"staff/{privileged.pk}/role/", {"role": Role.OFFICER}).status_code, 403)
        self.assertEqual(self.client.post(API + f"staff/{privileged.pk}/deactivate/", {}).status_code, 403)
        self.assertEqual(self.client.post(change, {"role": Role.ADMINISTRATOR, "is_superuser": True}, format="json").status_code, 400)
        response = self.client.get(API + "staff/")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(self.citizen.pk, {row["id"] for row in response.json()["results"]})
        self.assertNotIn("is_superuser", response.json()["results"][0])

    def test_role_change_and_deactivation_close_periods_using_existing_services(self):
        for staff, action, data in (
            (self.officer, "role", {"role": Role.CITIZEN}), (self.worker, "deactivate", {}),
        ):
            with self.subTest(action=action):
                membership = activate_membership(staff, self.department)
                self.authenticate(self.admin)
                self.assertEqual(self.client.post(API + f"staff/{staff.pk}/{action}/", data).status_code, 200)
                staff.refresh_from_db()
                self.assertIsNotNone(membership.periods.get().ended_at)
                if action == "role":
                    self.assertEqual(staff.role, Role.CITIZEN)
                else:
                    self.assertFalse(staff.is_active)

    def test_administrator_can_step_down_only_after_second_admin_exists(self):
        membership = activate_membership(self.officer, self.department)
        self.authenticate(self.admin)
        self.assertEqual(
            self.client.post(API + f"staff/{self.officer.pk}/role/", {"role": Role.ADMINISTRATOR}).status_code, 200
        )
        self.assertEqual(
            self.client.post(API + f"staff/{self.admin.pk}/role/", {"role": Role.CITIZEN}).status_code, 200
        )
        self.officer.refresh_from_db()
        self.admin.refresh_from_db()
        self.assertEqual((self.officer.role, self.admin.role), (Role.ADMINISTRATOR, Role.CITIZEN))
        self.assertFalse(self.officer.is_staff)
        self.assertFalse(self.officer.is_superuser)
        self.assertIsNotNone(membership.periods.get().ended_at)

    def test_deactivating_a_pending_invitation_invalidates_its_token(self):
        self.authenticate(self.admin)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.client.post(API + "staff/invitations/", {"email": "invite@example.com", "role": Role.FIELD_WORKER}).status_code, 202)
        pending = User.objects.get(email="invite@example.com")
        payload = token_data()
        self.assertEqual(self.client.post(API + f"staff/{pending.pk}/deactivate/", {}).status_code, 200)
        self.authenticate(None)
        self.assertEqual(self.client.post(API + "auth/invitations/accept/", payload, format="json").status_code, 400)
