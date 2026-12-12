"""Organization write operations. Raw SQL and privileged ORM operations bypass these rules."""

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, OperationalError, router, transaction
from django.utils import timezone

from accounts.models import Role

from .models import (
    OPERATIONAL_ROLES,
    Department,
    DepartmentMembership,
    MembershipPeriod,
    ServiceArea,
    validate_operational_role,
)


def create_department(*, code, name, description="", is_active=True, jurisdiction=None):
    return Department.objects.create(code=code, name=name, description=description, is_active=is_active,
                                     jurisdiction=jurisdiction)


def update_department(department, *, name, description, is_active, jurisdiction=None):
    department.name = name
    department.description = description
    department.is_active = is_active
    if jurisdiction is not None:
        department.jurisdiction = jurisdiction
    department.save(update_fields=["name", "description", "is_active", "jurisdiction", "updated_at"])
    return department


def create_service_area(*, code, name, area_type, parent=None, is_active=True, jurisdiction=None, kind=None):
    return ServiceArea.objects.create(
        code=code, name=name, area_type=area_type, parent=parent, is_active=is_active,
        jurisdiction=jurisdiction, kind=kind,
    )


def update_service_area(area, *, name, area_type, parent, is_active, jurisdiction=None, kind=None):
    area.name = name
    area.area_type = area_type
    area.parent = parent
    area.is_active = is_active
    if jurisdiction is not None:
        area.jurisdiction = jurisdiction
    area.kind = kind
    area.save(update_fields=["name", "area_type", "parent", "is_active", "jurisdiction", "kind", "updated_at"])
    return area


def _lock_user(user_id, using):
    return get_user_model().objects.using(using).select_for_update().get(pk=user_id)


def _active_periods(user_id, using):
    return (
        MembershipPeriod.objects.using(using).select_for_update()
        .filter(active_user_key=user_id)
    )


def current_departments(user):
    return MembershipPeriod.objects.filter(active_user_key=user.pk).values("membership__department_id")


def activate_membership(user, department):
    """Open a new period, or return the relationship if it is already active."""
    using = router.db_for_write(DepartmentMembership, instance=user)
    try:
        with transaction.atomic(using=using):
            locked_user = _lock_user(user.pk, using)
            validate_operational_role(locked_user.role)
            active = _active_periods(user.pk, using).first()
            if active is not None:
                if active.membership.department_id == department.pk:
                    return active.membership
                raise ValidationError("This user already has an active department membership.")

            membership, _ = DepartmentMembership.objects.using(using).select_for_update().get_or_create(
                user=locked_user, department=department
            )
            MembershipPeriod(membership=membership, user=locked_user)._open(using)
            return membership
    except IntegrityError as error:
        if any(key in str(error) for key in (
            "organization_membershipperiod_one_active_per_user",
            "organization_membershipperiod.active_user_key",
        )):
            raise ValidationError("This user already has an active department membership.") from error
        raise
    except OperationalError as error:
        if error.args and (error.args[0] in (1205, 1213) or "database is locked" in str(error)):
            raise ValidationError("A concurrent membership change is in progress. Retry activation.") from error
        raise


def deactivate_membership(membership, *, actor=None, reason="Department membership ended."):
    """Close the current period, leaving all previous periods intact."""
    using = router.db_for_write(DepartmentMembership, instance=membership)
    with transaction.atomic(using=using):
        locked = DepartmentMembership.objects.using(using).get(pk=membership.pk)
        user = _lock_user(locked.user_id, using)
        active = _active_periods(locked.user_id, using).filter(membership=locked).first()
        if active is not None:
            active._close(using, timezone.now())
            if user.role == Role.FIELD_WORKER:
                from grievances.fieldwork import interrupt_open_assignment

                interrupt_open_assignment(user, reason=reason, actor=actor)
    return active


def activate_operational_membership(user, department):
    """Apply the API's active-account and active-department preconditions under lock."""
    using = router.db_for_write(DepartmentMembership, instance=user)
    with transaction.atomic(using=using):
        staff = _lock_user(user.pk, using)
        department = Department.objects.using(using).select_for_update().get(pk=department.pk)
        if not staff.is_active:
            raise ValidationError({"user": "Only active accounts can be assigned to a department."})
        if not department.is_active:
            raise ValidationError({"department": "Activate the department before assigning staff."})
        if department.jurisdiction_id and not (
            department.jurisdiction.is_active and department.jurisdiction.region.is_active
        ):
            raise ValidationError({"department": "Choose a department in an active jurisdiction and region."})
        return activate_membership(staff, department)


def change_user_role(user, role, *, actor=None):
    """Change the role and close an operational period if the new role is ineligible."""
    if role not in Role.values:
        raise ValidationError({"role": "Choose one of the four application roles."})

    using = router.db_for_write(type(user), instance=user)
    with transaction.atomic(using=using):
        locked = _lock_user(user.pk, using)
        if locked.is_superuser and role != Role.ADMINISTRATOR:
            raise ValidationError({"role": "A superuser must have the administrator role."})

        if role not in OPERATIONAL_ROLES:
            active = _active_periods(locked.pk, using).first()
            if active is not None:
                active._close(using, timezone.now())

        if locked.role == Role.FIELD_WORKER and role != Role.FIELD_WORKER:
            from grievances.fieldwork import interrupt_open_assignment

            interrupt_open_assignment(locked, reason="Field Worker role ended.", actor=actor)

        # This is the coordinated role write. The default account manager guards direct writes.
        type(locked)._base_manager.using(using).filter(pk=locked.pk).update(role=role)
    locked.role = role
    return locked


def protect_account_role(sender, instance, raw, update_fields, **kwargs):
    if raw:
        return
    if update_fields is not None:
        if "role" in update_fields:
            raise ValidationError("Use change_user_role() to change an account role.")
    elif instance.pk is not None:
        # A full save can overwrite the role from a stale instance during activation.
        raise ValidationError("Specify update_fields for account edits and use change_user_role() for roles.")
