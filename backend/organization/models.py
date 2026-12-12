from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models, router, transaction
from django.db.models.lookups import In
from django.utils import timezone

from accounts.models import Role


OPERATIONAL_ROLES = (Role.OFFICER, Role.FIELD_WORKER)


def validate_operational_role(role):
    if role not in OPERATIONAL_ROLES:
        raise ValidationError({"user": "Only Officers and Field Workers can hold department memberships."})


class ProtectedWrites(models.QuerySet):
    def _check_fields(self, fields):
        if self.model.protected_fields.intersection(fields):
            raise ValidationError("Use the organization services to change protected fields.")

    def update(self, **kwargs):
        self._check_fields(kwargs)
        return super().update(**kwargs)

    def bulk_update(self, objs, fields, batch_size=None):
        self._check_fields(fields)
        return super().bulk_update(objs, fields, batch_size)

    def bulk_create(self, objs, batch_size=None, ignore_conflicts=False, update_conflicts=False,
                    update_fields=None, unique_fields=None):
        if not issubclass(self.model, CodedRecord) or ignore_conflicts or update_conflicts:
            raise ValidationError("Use the organization services for these inserts.")
        records = list(objs)
        using = self._db or router.db_for_write(self.model)
        with transaction.atomic(using=using):
            for record in records:
                record.save(using=using, force_insert=True)
        return records

    def delete(self):
        if getattr(self.model, "retain_history", False):
            raise ValidationError("These historical records cannot be deleted.")
        return super().delete()


class CodedRecord(models.Model):
    code = models.SlugField(max_length=40, unique=True)
    name = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = ProtectedWrites.as_manager()
    protected_fields = {"code", "id", "pk"}

    class Meta:
        abstract = True

    def __str__(self):
        return self.name

    def _validate_code(self, stored=None):
        field = self._meta.get_field("code")
        try:
            self.code = field.clean((self.code or "").strip().lower(), self)
        except ValidationError as error:
            raise ValidationError({"code": error}) from error
        if stored is not None and stored.code != self.code:
            raise ValidationError({"code": "The code cannot change after creation."})

    def clean(self):
        super().clean()
        stored = None
        if self.pk is not None:
            stored = type(self).objects.using(self._state.db).filter(pk=self.pk).first()
        self._validate_code(stored)
        self._validate_record(self._state.db)

    def _validate_record(self, using, stored=None, update_fields=None, lock=False):
        pass

    def save(self, *, force_insert=False, force_update=False, using=None, update_fields=None):
        if update_fields is not None and not update_fields:
            return
        using = using or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=using):
            stored = None
            if self.pk is not None:
                stored = type(self).objects.using(using).select_for_update().filter(pk=self.pk).first()
            self._validate_code(stored)
            self._validate_record(using, stored, update_fields, lock=True)
            # An explicit unused primary key must insert, even if another writer inserts first.
            return super().save(
                using=using, update_fields=update_fields, force_update=force_update,
                force_insert=force_insert or (stored is None and not force_update and update_fields is None),
            )


class StateOrUnionTerritory(CodedRecord):
    class Kind(models.TextChoices):
        STATE = "state", "State"
        UNION_TERRITORY = "union_territory", "Union Territory"

    kind = models.CharField(max_length=15, choices=Kind.choices)


class OperatingJurisdiction(CodedRecord):
    region = models.ForeignKey(StateOrUnionTerritory, on_delete=models.PROTECT)
    locality_code = models.SlugField(max_length=40)
    authority_code = models.SlugField(max_length=40)

    protected_fields = CodedRecord.protected_fields | {"region", "region_id", "locality_code", "authority_code"}

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["region", "locality_code", "authority_code"], name="org_unique_operating_scope")
        ]

    def _validate_record(self, using, stored=None, update_fields=None, lock=False):
        for field in ("locality_code", "authority_code"):
            if stored is None or update_fields is None or field in update_fields:
                setattr(self, field, self._meta.get_field(field).clean(getattr(self, field).strip().lower(), self))
        if stored and (self.region_id, self.locality_code, self.authority_code) != (
            stored.region_id, stored.locality_code, stored.authority_code
        ):
            raise ValidationError("A jurisdiction's identity cannot change.")


class ServiceAreaKind(CodedRecord):
    jurisdiction = models.ForeignKey(OperatingJurisdiction, on_delete=models.PROTECT, related_name="area_kinds")
    rank = models.PositiveSmallIntegerField(help_text="Roots have rank zero. A parent must have a lower rank.")

    protected_fields = CodedRecord.protected_fields | {"jurisdiction", "jurisdiction_id", "rank"}

    def _validate_record(self, using, stored=None, update_fields=None, lock=False):
        if stored and (stored.jurisdiction_id, stored.rank) != (self.jurisdiction_id, self.rank):
            raise ValidationError("An area type's jurisdiction and rank cannot change.")


class ServiceAreaParentRule(models.Model):
    child_kind = models.ForeignKey(ServiceAreaKind, on_delete=models.PROTECT, related_name="parent_rules")
    parent_kind = models.ForeignKey(ServiceAreaKind, on_delete=models.PROTECT)

    objects = ProtectedWrites.as_manager()
    protected_fields = {"id", "pk", "child_kind", "child_kind_id", "parent_kind", "parent_kind_id"}
    retain_history = True

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["child_kind", "parent_kind"], name="org_unique_area_parent_rule"),
            models.CheckConstraint(condition=~models.Q(child_kind=models.F("parent_kind")),
                                   name="org_area_rule_distinct_kinds"),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding or kwargs.get("force_update") or kwargs.get("update_fields") is not None:
            raise ValidationError("Area parent rules cannot be rewritten.")
        if self.child_kind.jurisdiction_id != self.parent_kind.jurisdiction_id:
            raise ValidationError("Both area types must belong to the same jurisdiction.")
        if self.parent_kind.rank >= self.child_kind.rank:
            raise ValidationError("The parent type must have a lower rank.")
        kwargs["force_insert"] = True
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Area parent rules cannot be deleted.")


class Department(CodedRecord):
    description = models.TextField(blank=True)
    jurisdiction = models.ForeignKey(
        OperatingJurisdiction, on_delete=models.PROTECT, null=True, blank=True, related_name="departments"
    )
    protected_fields = CodedRecord.protected_fields | {"jurisdiction", "jurisdiction_id"}

    def _validate_record(self, using, stored=None, update_fields=None, lock=False):
        if stored and stored.jurisdiction_id is not None and stored.jurisdiction_id != self.jurisdiction_id:
            raise ValidationError({"jurisdiction": "An assigned department cannot change jurisdiction."})


class AreaType(models.TextChoices):
    CITY = "city", "City"
    ZONE = "zone", "Zone"
    WARD = "ward", "Ward"
    CUSTOM = "custom", "Configured"


_PARENT_TYPES = {
    AreaType.CITY: (),
    AreaType.ZONE: (AreaType.CITY,),
    AreaType.WARD: (AreaType.CITY, AreaType.ZONE),
}


class ServiceArea(CodedRecord):
    area_type = models.CharField(max_length=8, choices=AreaType.choices)
    parent = models.ForeignKey(
        "self", on_delete=models.PROTECT, related_name="children", null=True, blank=True
    )
    jurisdiction = models.ForeignKey(
        OperatingJurisdiction, on_delete=models.PROTECT, null=True, blank=True, related_name="service_areas"
    )
    kind = models.ForeignKey(ServiceAreaKind, on_delete=models.PROTECT, null=True, blank=True)

    protected_fields = CodedRecord.protected_fields | {
        "area_type", "parent", "parent_id", "jurisdiction", "jurisdiction_id", "kind", "kind_id",
    }

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=In(
                    models.Func("area_type", function="HEX", output_field=models.CharField()),
                    [value.encode("ascii").hex().upper() for value in AreaType.values],
                ),
                name="organization_servicearea_valid_type",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(area_type=AreaType.CITY, parent__isnull=True)
                    | models.Q(area_type__in=[AreaType.ZONE, AreaType.WARD], parent__isnull=False)
                    | models.Q(area_type=AreaType.CUSTOM)
                ),
                name="organization_servicearea_parent_required_by_type",
            ),
            models.CheckConstraint(
                condition=(models.Q(area_type=AreaType.CUSTOM, kind__isnull=False, jurisdiction__isnull=False)
                           | (~models.Q(area_type=AreaType.CUSTOM) & models.Q(kind__isnull=True))),
                name="org_area_configured_kind_required",
            ),
        ]

    def _validate_record(self, using, stored=None, update_fields=None, lock=False):
        area_type, parent_id = self.area_type, self.parent_id
        jurisdiction_id, kind_id = self.jurisdiction_id, self.kind_id
        if stored is not None and update_fields is not None:
            if "area_type" not in update_fields:
                area_type = stored.area_type
            if not {"parent", "parent_id"}.intersection(update_fields):
                parent_id = stored.parent_id
            if not {"jurisdiction", "jurisdiction_id"}.intersection(update_fields):
                jurisdiction_id = stored.jurisdiction_id
            if not {"kind", "kind_id"}.intersection(update_fields):
                kind_id = stored.kind_id

        if stored and stored.jurisdiction_id is not None and stored.jurisdiction_id != jurisdiction_id:
            raise ValidationError({"jurisdiction": "An assigned area cannot change jurisdiction."})
        if area_type not in AreaType.values:
            raise ValidationError({"area_type": "Choose a valid area type."})
        if parent_id is not None and parent_id == self.pk:
            raise ValidationError({"parent": "An area cannot be its own parent."})

        areas = type(self).objects.using(using)
        if lock:
            areas = areas.select_for_update()
        parent = areas.filter(pk=parent_id).first() if parent_id is not None else None
        if parent_id is not None and (parent is None or parent.jurisdiction_id != jurisdiction_id):
            raise ValidationError({"parent": "The parent must belong to the same jurisdiction."})
        children = areas.filter(parent_id=self.pk) if self.pk is not None else areas.none()
        if children.filter(jurisdiction__isnull=False).exclude(jurisdiction_id=jurisdiction_id).exists():
            raise ValidationError({"jurisdiction": "This jurisdiction is incompatible with existing child areas."})
        if area_type == AreaType.CUSTOM:
            self._validate_configured_kind(using, jurisdiction_id, kind_id, parent, children)
            return
        if kind_id is not None:
            raise ValidationError({"kind": "Use a configured area type when supplying a kind."})
        if area_type == AreaType.CITY:
            if parent_id is not None:
                raise ValidationError({"parent": "Cities are roots and cannot have a parent."})
        else:
            parent_type = parent.area_type if parent is not None else None
            if parent_type not in _PARENT_TYPES[area_type]:
                raise ValidationError({"parent": "Zones belong under cities, and wards under cities or zones."})

        # Every allowed edge descends in rank. Checking both directions prevents cycles.
        if self.pk is not None:
            allowed = [child for child, parents in _PARENT_TYPES.items() if area_type in parents]
            if children.exclude(area_type__in=allowed).exists():
                raise ValidationError({"area_type": "This type is incompatible with existing child areas."})

    def _validate_configured_kind(self, using, jurisdiction_id, kind_id, parent, children):
        kinds = ServiceAreaKind.objects.using(using)
        kind = kinds.filter(pk=kind_id, jurisdiction_id=jurisdiction_id).first()
        if kind is None:
            raise ValidationError({"kind": "Select an area type in this jurisdiction."})
        rules = ServiceAreaParentRule.objects.using(using)
        if parent is None:
            valid = kind.rank == 0
        else:
            valid = rules.filter(child_kind=kind, parent_kind_id=parent.kind_id).exists()
        if not valid:
            raise ValidationError({"parent": "This parent relationship is not configured."})
        allowed = rules.filter(parent_kind=kind).values("child_kind_id")
        if children.exclude(kind_id__in=allowed).exists():
            raise ValidationError({"kind": "This area type is incompatible with existing children."})


class DepartmentMembership(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="department_memberships"
    )
    department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="memberships"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    objects = ProtectedWrites.as_manager()
    protected_fields = {"user", "user_id", "department", "department_id", "created_at", "pk", "id"}
    retain_history = True

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "department"], name="organization_membership_user_department_unique"
            ),
        ]

    @property
    def is_active(self):
        return self.periods.filter(ended_at__isnull=True).exists()

    def save(self, *, force_insert=False, force_update=False, using=None, update_fields=None):
        # A relationship is created once. Its operational state is derived from its periods.
        if force_update or update_fields is not None or not self._state.adding:
            raise ValidationError("A membership's user and department cannot change.")
        using = using or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=using):
            user_model = self._meta.get_field("user").remote_field.model
            role = (
                user_model.objects.using(using).select_for_update()
                .filter(pk=self.user_id).values_list("role", flat=True).first()
            )
            validate_operational_role(role)
            return super().save(force_insert=True, using=using)

    def delete(self, using=None, keep_parents=False):
        raise ValidationError("Membership history cannot be deleted.")

    def deactivate(self):
        from .services import deactivate_membership

        return deactivate_membership(self)

    def reactivate(self):
        from .services import activate_membership

        return activate_membership(self.user, self.department)


class MembershipPeriod(models.Model):
    membership = models.ForeignKey(
        DepartmentMembership, on_delete=models.PROTECT, related_name="periods"
    )
    # Copy the relationship's user on creation so a single-table index can enforce the active slot.
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="department_membership_periods"
    )
    started_at = models.DateTimeField(default=timezone.now)
    ended_at = models.DateTimeField(null=True, blank=True)
    active_user_key = models.GeneratedField(
        expression=models.Case(models.When(ended_at__isnull=True, then=models.F("user_id"))),
        output_field=models.BigIntegerField(),
        db_persist=False,
        null=True,
    )

    objects = ProtectedWrites.as_manager()
    protected_fields = {
        "id", "pk", "user", "user_id", "membership", "membership_id",
        "started_at", "ended_at", "active_user_key",
    }
    retain_history = True

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["active_user_key"], name="organization_membershipperiod_one_active_per_user"
            ),
            models.CheckConstraint(
                condition=models.Q(ended_at__isnull=True) | models.Q(ended_at__gte=models.F("started_at")),
                name="organization_membershipperiod_end_after_start",
            ),
        ]

    def clean(self):
        super().clean()
        self._validate_period(self._state.db)

    def _validate_period(self, using, *, lock=False):
        if not self.membership_id or self.membership.user_id != self.user_id:
            raise ValidationError({"user": "The period must belong to the membership's user."})
        if self.started_at is None or (self.ended_at is not None and self.ended_at < self.started_at):
            raise ValidationError({"ended_at": "A period cannot end before it starts."})
        periods = (
            type(self).objects.using(using).filter(membership_id=self.membership_id)
            .exclude(pk=self.pk)
            .filter(models.Q(ended_at__isnull=True) | models.Q(ended_at__gt=self.started_at))
        )
        if self.ended_at is not None:
            periods = periods.filter(started_at__lt=self.ended_at)
        if lock:
            periods = periods.select_for_update()
        if periods.exists():
            raise ValidationError("Membership periods cannot overlap.")

    def save(self, *args, **kwargs):
        raise ValidationError("Use the organization services to open or close a membership period.")

    def _open(self, using):
        self._validate_period(using, lock=True)
        super().save(force_insert=True, using=using)

    def _close(self, using, ended_at):
        self.ended_at = ended_at
        self._validate_period(using, lock=True)
        super().save(update_fields=["ended_at"], using=using)

    def delete(self, using=None, keep_parents=False):
        raise ValidationError("Membership history cannot be deleted.")
