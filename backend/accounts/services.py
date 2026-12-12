import logging
from smtplib import SMTPException

from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.http import Http404
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from organization.models import DepartmentMembership
from organization.services import change_user_role, deactivate_membership

from .models import Role, User


logger = logging.getLogger(__name__)
STAFF_ROLES = (Role.OFFICER, Role.FIELD_WORKER, Role.ADMINISTRATOR)


class AccountToken(PasswordResetTokenGenerator):
    def __init__(self, purpose):
        super().__init__()
        self.key_salt = f"accounts.{purpose}"

    def _make_hash_value(self, user, timestamp):
        return f"{super()._make_hash_value(user, timestamp)}:{user.role}:{user.is_active}"


VERIFY = AccountToken("verify-email")
INVITE = AccountToken("accept-invitation")
RESET = AccountToken("password-reset")


def _queue_email(user, generator, subject, endpoint):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = generator.make_token(user)
    body = (
        f"To continue in Urban Affairs, use the account form that submits to {endpoint}.\n"
        f"Account ID: {uid}\nOne-time token: {token}\n"
        "If you did not expect this email, you can ignore it."
    )

    def deliver():
        try:
            send_mail(f"Urban Affairs – {subject}", body, None, [user.email])
        except (OSError, SMTPException):
            logger.warning("Urban Affairs account email delivery failed.")

    transaction.on_commit(deliver)


def register_citizen(email):
    with transaction.atomic():
        user, _ = User.objects.get_or_create(
            email=email, defaults={"is_active": False, "password": make_password(None)}
        )
        user = User.objects.select_for_update().get(pk=user.pk)
        if user.role == Role.CITIZEN and not user.is_active and not user.has_usable_password():
            _queue_email(user, VERIFY, "Verify your email", "/api/v1/auth/verify-email/")


def request_password_reset(email):
    user = User.objects.filter(email=email, is_active=True).first()
    if user and user.has_usable_password():
        _queue_email(user, RESET, "Reset your password", "/api/v1/auth/password-reset/confirm/")


def consume_token(uid, token, password, generator):
    invalid = ValidationError({"token": "The token is invalid or expired."})
    try:
        user_id = urlsafe_base64_decode(uid).decode("ascii")
        if not user_id.isdecimal() or len(user_id) > 19 or not 0 < int(user_id) <= 2**63 - 1:
            raise ValueError
    except (ValueError, UnicodeError, OverflowError) as error:
        raise invalid from error

    with transaction.atomic():
        user = User.objects.select_for_update().filter(pk=int(user_id)).first()
        if user is None or not generator.check_token(user, token):
            raise invalid
        if generator is RESET:
            if not user.is_active or not user.has_usable_password():
                raise invalid
        elif (
            user.is_active or user.has_usable_password()
            or (generator is VERIFY and user.role != Role.CITIZEN)
            or (generator is INVITE and user.role not in STAFF_ROLES)
        ):
            raise invalid

        try:
            validate_password(password, user)
        except ValidationError as error:
            raise ValidationError({"password": error.messages}) from error
        user.set_password(password)
        user.is_active = True
        user.save(update_fields=["password", "is_active"])


def _lock_active_administrators(actor):
    active_ids = list(
        User.objects.select_for_update().filter(role=Role.ADMINISTRATOR, is_active=True)
        .order_by("pk").values_list("pk", flat=True)
    )
    if actor.pk not in active_ids:
        raise PermissionDenied("An active Administrator is required.")
    return active_ids


def invite_staff(actor, email, role):
    if role not in STAFF_ROLES:
        raise ValidationError({"role": "Choose a staff role."})
    with transaction.atomic():
        _lock_active_administrators(actor)
        user, _ = User.objects.get_or_create(
            email=email, defaults={"role": role, "is_active": False, "password": make_password(None)}
        )
        user = User.objects.select_for_update().get(pk=user.pk)
        if user.is_active or user.has_usable_password() or user.role != role or user.is_staff or user.is_superuser:
            raise ValidationError({"email": "An account already uses this email address."})
        _queue_email(user, INVITE, "Staff invitation", "/api/v1/auth/invitations/accept/")


def _staff_target(user_id, active_ids, *, removes_admin):
    user = User.objects.select_for_update().filter(pk=user_id).first()
    if user is None or user.role not in STAFF_ROLES:
        raise Http404
    if removes_admin and active_ids == [user.pk]:
        raise ValidationError("The last active Administrator cannot be removed or deactivated.")
    if user.is_staff or user.is_superuser:
        raise PermissionDenied("Django privilege-bearing accounts are managed outside this API.")
    return user


def set_staff_role(actor, user_id, role):
    with transaction.atomic():
        active_ids = _lock_active_administrators(actor)
        user = _staff_target(user_id, active_ids, removes_admin=role != Role.ADMINISTRATOR)
        return change_user_role(user, role, actor=actor)


def deactivate_staff(actor, user_id):
    with transaction.atomic():
        active_ids = _lock_active_administrators(actor)
        user = _staff_target(user_id, active_ids, removes_admin=True)
        membership = DepartmentMembership.objects.filter(user=user, periods__ended_at__isnull=True).first()
        if membership:
            deactivate_membership(membership, actor=actor, reason="Field Worker account deactivated.")
        elif user.role == Role.FIELD_WORKER and user.is_active:
            from grievances.fieldwork import interrupt_open_assignment

            interrupt_open_assignment(user, reason="Field Worker account deactivated.", actor=actor)
        if user.is_active:
            user.is_active = False
            user.save(update_fields=["is_active"])
        elif not user.has_usable_password():
            # Revoke pending invitation tokens without enabling login.
            user.set_unusable_password()
            user.save(update_fields=["password"])
        return user
