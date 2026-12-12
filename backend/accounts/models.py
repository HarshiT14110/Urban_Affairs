from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models.lookups import Exact, In

from .managers import UserManager


class Role(models.TextChoices):
    CITIZEN = "citizen", "Citizen"
    OFFICER = "officer", "Officer"
    FIELD_WORKER = "field_worker", "Field Worker"
    ADMINISTRATOR = "administrator", "Administrator"


# HEX compares role bytes even under a case-insensitive MySQL collation.
_role_bytes = models.Func("role", function="HEX", output_field=models.CharField())
_role_codes = {value: value.encode("ascii").hex().upper() for value in Role.values}


class User(AbstractUser):
    username = None
    email = models.EmailField(unique=True, db_collation="utf8mb4_0900_as_ci")
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.CITIZEN)

    objects = UserManager()

    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS = []

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=In(_role_bytes, list(_role_codes.values())),
                name="accounts_user_valid_role",
            ),
            models.CheckConstraint(
                condition=models.Q(is_superuser=False)
                | (
                    models.Q(is_staff=True)
                    & Exact(_role_bytes, _role_codes[Role.ADMINISTRATOR])
                ),
                name="accounts_user_superuser_requires_admin_staff",
            ),
        ]

    def save(self, *args, **kwargs):
        self.email = self.__class__.objects.normalize_email(self.email)
        return super().save(*args, **kwargs)
