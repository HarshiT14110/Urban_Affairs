from io import StringIO
from secrets import token_urlsafe
from unittest.mock import patch

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import Permission
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase

from accounts.models import Role


User = get_user_model()


class UserTests(TestCase):
    def setUp(self):
        self.password = token_urlsafe(24)

    def test_model_uses_four_roles_and_email_without_username(self):
        self.assertEqual(User.USERNAME_FIELD, "email")
        self.assertEqual(User.REQUIRED_FIELDS, [])
        self.assertNotIn("username", {field.name for field in User._meta.get_fields()})
        self.assertEqual(
            [value for value, label in User._meta.get_field("role").choices],
            ["citizen", "officer", "field_worker", "administrator"],
        )

    def test_create_user_normalizes_email_and_hashes_password(self):
        user = User.objects.create_user("  Citizen@EXAMPLE.COM  ", self.password)
        user.refresh_from_db()

        self.assertEqual(user.email, "citizen@example.com")
        self.assertTrue(user.check_password(self.password))
        self.assertNotEqual(user.password, self.password)
        self.assertEqual(user.role, Role.CITIZEN)
        self.assertTrue(user.is_active)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_create_user_requires_email(self):
        with self.assertRaisesMessage(ValueError, "An email address is required."):
            User.objects.create_user("  ", self.password)

    def test_email_is_unique_after_normalization(self):
        User.objects.create_user("citizen@example.com", self.password)
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.create_user(" CITIZEN@EXAMPLE.COM ", self.password)

    def test_email_field_declares_the_approved_collation_and_uniqueness(self):
        email = User._meta.get_field("email")
        self.assertEqual(email.db_collation, "utf8mb4_0900_as_ci")
        self.assertTrue(email.unique)

    def test_email_constraint_rejects_case_variants_when_save_is_bypassed(self):
        User.objects.create_user("citizen@example.com")
        other = User.objects.create_user("other@example.com")

        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.filter(pk=other.pk).update(email="CITIZEN@EXAMPLE.COM")

    def test_email_identity_preserves_accent_distinctions(self):
        unaccented = User.objects.create_user("jose@example.com")
        accented = User.objects.create_user("  JOSÉ@EXAMPLE.COM  ")

        self.assertEqual(unaccented.email, "jose@example.com")
        self.assertEqual(accented.email, "josé@example.com")
        self.assertEqual(User.objects.get_by_natural_key("JOSÉ@example.com"), accented)

    def test_regular_model_save_normalizes_email(self):
        user = User.objects.create_user("citizen@example.com", self.password)
        user.email = "  New@EXAMPLE.COM  "
        user.save(update_fields=["email"])
        user.refresh_from_db()
        self.assertEqual(user.email, "new@example.com")

    def test_authentication_is_case_insensitive_and_denies_inactive_accounts(self):
        user = User.objects.create_user("officer@example.com", self.password, role=Role.OFFICER)
        self.assertEqual(authenticate(email=" OFFICER@Example.com ", password=self.password), user)

        user.is_active = False
        user.save(update_fields=["is_active"])
        self.assertIsNone(authenticate(email=user.email, password=self.password))

    def test_model_supports_django_permissions(self):
        user = User.objects.create_user("officer@example.com", self.password, role=Role.OFFICER)
        permission = Permission.objects.create(
            content_type=ContentType.objects.get_for_model(User),
            codename="review_example",
            name="Can review example",
        )
        user.user_permissions.add(permission)

        self.assertTrue(user.has_perm("accounts.review_example"))
        self.assertFalse(user.has_perm("accounts.delete_user"))
        self.assertFalse(user.is_staff)

    def test_role_constraint_accepts_all_four_canonical_values(self):
        user = User.objects.create_user("citizen@example.com")
        for role in Role.values:
            with self.subTest(role=role):
                User._base_manager.filter(pk=user.pk).update(role=role)
                user.refresh_from_db()
                self.assertEqual(user.role, role)

    def test_role_constraint_rejects_noncanonical_values_on_bulk_update(self):
        user = User.objects.create_user("citizen@example.com")
        for role in ("unknown", "Officer", "FIELD_WORKER", "administrator ", "offícer"):
            with self.subTest(role=role), self.assertRaises(IntegrityError), transaction.atomic():
                User._base_manager.filter(pk=user.pk).update(role=role)

    def test_createsuperuser_command_uses_email_and_grants_django_flags(self):
        with patch.dict("os.environ", {"DJANGO_SUPERUSER_PASSWORD": self.password}):
            call_command(
                "createsuperuser",
                email="ADMIN@EXAMPLE.COM",
                interactive=False,
                stdout=StringIO(),
            )

        user = User.objects.get(email="admin@example.com")
        self.assertEqual(user.role, Role.ADMINISTRATOR)
        self.assertTrue(user.is_active)
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)
        self.assertTrue(user.check_password(self.password))

    def test_create_superuser_rejects_inconsistent_privileges(self):
        for fields in ({"is_staff": False}, {"is_superuser": False}, {"role": Role.OFFICER}):
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                User.objects.create_superuser("admin@example.com", self.password, **fields)

    def test_create_user_cannot_create_a_superuser(self):
        with self.assertRaisesMessage(ValueError, "Use create_superuser()"):
            User.objects.create_user(
                "admin@example.com",
                self.password,
                role=Role.ADMINISTRATOR,
                is_staff=True,
                is_superuser=True,
            )

    def test_ordinary_administrator_does_not_receive_django_superuser_privileges(self):
        user = User.objects.create_user("admin@example.com", self.password, role=Role.ADMINISTRATOR)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_database_rejects_superuser_with_a_non_administrator_role(self):
        for role in (Role.OFFICER, "Administrator"):
            with self.subTest(role=role):
                user = User(email="officer@example.com", role=role, is_staff=True, is_superuser=True)
                user.set_unusable_password()
                with self.assertRaises(IntegrityError), transaction.atomic():
                    user.save()

    def test_database_rejects_removing_staff_flag_from_superuser(self):
        user = User.objects.create_superuser("admin@example.com", self.password)
        user.is_staff = False
        with self.assertRaises(IntegrityError), transaction.atomic():
            user.save(update_fields=["is_staff"])

    def test_database_rejects_changing_superuser_role_via_bulk_update(self):
        user = User.objects.create_superuser("admin@example.com", self.password)
        with self.assertRaises(IntegrityError), transaction.atomic():
            User._base_manager.filter(pk=user.pk).update(role=Role.FIELD_WORKER)
