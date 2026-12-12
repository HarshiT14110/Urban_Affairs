from django.apps import AppConfig


class OrganizationConfig(AppConfig):
    name = "organization"

    def ready(self):
        from django.conf import settings
        from django.db.models.signals import pre_save

        from .services import protect_account_role

        pre_save.connect(
            protect_account_role,
            sender=settings.AUTH_USER_MODEL,
            dispatch_uid="organization.protect_account_role",
        )
