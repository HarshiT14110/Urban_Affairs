from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, OperationalError, models, transaction
from django.db.models.deletion import ProtectedError
from django.test import TestCase
from django.utils import timezone

from accounts.models import Role
from organization.models import AreaType, Department, DepartmentMembership, MembershipPeriod, ServiceArea
from organization.services import (
    activate_membership,
    change_user_role,
    create_department,
    create_service_area,
    update_department,
    update_service_area,
)


class DepartmentTests(TestCase):
    def test_department_codes_are_normalized_and_unique(self):
        department = Department.objects.create(code="  ROADS  ", name="Roads")
        self.assertEqual(department.code, "roads")
        self.assertTrue(department.is_active)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Department.objects.create(code="Roads", name="Duplicate")

    def test_department_code_is_stable_after_creation(self):
        department = Department.objects.create(code="roads", name="Roads")
        department.name = "Public Roads"
        department.save(update_fields=["name"])
        department.code = "later-code"
        with self.assertRaisesMessage(ValidationError, "The code cannot change"):
            department.save()
        department.refresh_from_db()
        self.assertEqual(department.code, "roads")
        self.assertEqual(department.name, "Public Roads")


class ServiceAreaTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.city = ServiceArea.objects.create(code="city-a", name="City A", area_type=AreaType.CITY)
        cls.zone = ServiceArea.objects.create(
            code="zone-a", name="Zone A", area_type=AreaType.ZONE, parent=cls.city
        )
        cls.ward = ServiceArea.objects.create(
            code="ward-a", name="Ward A", area_type=AreaType.WARD, parent=cls.zone
        )

    def test_valid_hierarchy_allows_wards_directly_under_cities_and_requires_noncity_parents(self):
        ward = ServiceArea.objects.create(
            code="ward-b", name="Ward B", area_type=AreaType.WARD, parent=self.city
        )
        self.assertEqual(ward.parent, self.city)
        self.assertEqual(self.ward.parent, self.zone)
        for area_type in (AreaType.ZONE, AreaType.WARD):
            with self.subTest(area_type=area_type), self.assertRaises(ValidationError):
                ServiceArea.objects.create(code="orphan", name="Orphan", area_type=area_type)

    def test_area_codes_are_unique(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            ServiceArea.objects.create(
                code="WARD-A", name="Duplicate", area_type=AreaType.WARD, parent=self.zone
            )

    def test_an_area_cannot_be_its_own_parent(self):
        self.zone.parent = self.zone
        with self.assertRaisesMessage(ValidationError, "An area cannot be its own parent."):
            self.zone.save()

    def test_invalid_parent_types_and_cycles_are_rejected(self):
        for area, parent in ((self.city, self.ward), (self.zone, self.ward), (self.ward, self.ward)):
            with self.subTest(area=area.code, parent=parent.code):
                area.parent = parent
                with self.assertRaises(ValidationError) as error:
                    area.clean()
                self.assertIn("parent", error.exception.message_dict)

    def test_changing_type_cannot_invalidate_existing_children(self):
        self.zone.area_type = AreaType.WARD
        with self.assertRaisesMessage(ValidationError, "incompatible with existing child areas"):
            self.zone.save()

    def test_partial_type_update_checks_the_stored_parent(self):
        self.ward.area_type = AreaType.ZONE
        self.ward.parent = self.city
        with self.assertRaisesMessage(ValidationError, "Zones belong under cities"):
            self.ward.save(update_fields=["area_type"])
        self.ward.save(update_fields=["area_type", "parent"])
        self.ward.refresh_from_db()
        self.assertEqual((self.ward.area_type, self.ward.parent_id), (AreaType.ZONE, self.city.pk))

    def test_database_rejects_an_invalid_area_type(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            ServiceArea._base_manager.filter(pk=self.ward.pk).update(area_type="Ward")

    def test_database_keeps_cities_at_the_root(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            ServiceArea._base_manager.filter(pk=self.city.pk).update(parent=self.zone)

    def test_parent_deletion_is_protected(self):
        with self.assertRaises(ProtectedError):
            self.city.delete()


class DepartmentMembershipTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.officer = user_model.objects.create_user("officer@example.com", role=Role.OFFICER)
        cls.worker = user_model.objects.create_user("worker@example.com", role=Role.FIELD_WORKER)
        cls.citizen = user_model.objects.create_user("citizen@example.com")
        cls.administrator = user_model.objects.create_user("admin@example.com", role=Role.ADMINISTRATOR)
        cls.roads = Department.objects.create(code="roads", name="Roads")
        cls.water = Department.objects.create(code="water", name="Water")
        cls.parks = Department.objects.create(code="parks", name="Parks")

    def test_only_officers_and_field_workers_can_hold_memberships(self):
        for user in (self.officer, self.worker):
            with self.subTest(role=user.role):
                DepartmentMembership.objects.create(user=user, department=self.roads)
        for user in (self.citizen, self.administrator):
            with self.subTest(role=user.role), self.assertRaisesMessage(ValidationError, "Only Officers"):
                DepartmentMembership.objects.create(user=user, department=self.roads)

    def test_membership_pair_is_unique_even_when_inactive(self):
        membership = activate_membership(self.officer, self.roads)
        membership.deactivate()
        with self.assertRaises(IntegrityError), transaction.atomic():
            DepartmentMembership.objects.create(user=self.officer, department=self.roads)

    def test_each_staff_member_can_have_only_one_active_department(self):
        for user in (self.officer, self.worker):
            with self.subTest(role=user.role):
                activate_membership(user, self.roads)
                with self.assertRaisesMessage(ValidationError, "already has an active"):
                    activate_membership(user, self.water)

    def test_multiple_inactive_memberships_can_coexist_with_an_active_one(self):
        for department in (self.roads, self.water):
            activate_membership(self.officer, department).deactivate()
        current = activate_membership(self.officer, self.parks)
        rows = DepartmentMembership.objects.filter(user=self.officer)
        self.assertEqual(rows.exclude(periods__ended_at__isnull=True).count(), 2)
        self.assertEqual(rows.get(periods__ended_at__isnull=True), current)

    def test_reactivation_reuses_the_original_row(self):
        membership = activate_membership(self.officer, self.roads)
        original_id, created_at = membership.pk, membership.created_at
        membership.deactivate()
        membership.refresh_from_db()
        self.assertFalse(membership.is_active)
        self.assertIsNotNone(membership.periods.get().ended_at)
        membership.reactivate()
        membership.refresh_from_db()
        self.assertTrue(membership.is_active)
        self.assertEqual(membership.periods.count(), 2)
        self.assertEqual((membership.pk, membership.created_at), (original_id, created_at))
        self.assertEqual(DepartmentMembership.objects.filter(user=self.officer).count(), 1)

    def test_reactivation_cannot_take_an_occupied_active_slot(self):
        former = activate_membership(self.officer, self.roads)
        former.deactivate()
        activate_membership(self.officer, self.water)
        with self.assertRaisesMessage(ValidationError, "already has an active"):
            former.reactivate()
        former.refresh_from_db()
        self.assertFalse(former.is_active)
        self.assertIsNotNone(former.periods.get().ended_at)

    def test_reactivation_rechecks_the_users_current_role(self):
        former = activate_membership(self.officer, self.roads)
        former.deactivate()
        change_user_role(self.officer, Role.CITIZEN)
        with self.assertRaisesMessage(ValidationError, "Only Officers"):
            former.reactivate()

    def test_status_and_membership_dates_must_agree(self):
        membership = activate_membership(self.officer, self.roads)
        period = membership.periods.get()
        bad_end = period.started_at - timedelta(seconds=1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            MembershipPeriod._base_manager.filter(pk=period.pk).update(ended_at=bad_end)
        membership.deactivate()
        self.assertFalse(membership.is_active)
        self.assertGreaterEqual(membership.periods.get().ended_at, period.started_at)

    def test_membership_identity_cannot_be_repurposed(self):
        membership = DepartmentMembership.objects.create(user=self.officer, department=self.roads)
        membership.department = self.water
        with self.assertRaisesMessage(ValidationError, "user and department cannot change"):
            membership.save()

    def test_inactive_membership_protects_department_and_user(self):
        activate_membership(self.officer, self.roads).deactivate()
        with self.assertRaises(ProtectedError):
            self.roads.delete()
        with self.assertRaises(ProtectedError):
            self.officer.delete()


class OrganizationWriteProtectionTests(TestCase):
    def test_controlled_services_normalize_codes_and_edit_mutable_fields(self):
        department = create_department(code=" ROADS ", name="Roads")
        update_department(department, name="Public Roads", description="Maintenance", is_active=False)
        city = create_service_area(code=" CITY ", name="City", area_type=AreaType.CITY)
        ward = create_service_area(code=" WARD ", name="Ward", area_type=AreaType.WARD, parent=city)
        update_service_area(ward, name="Central Ward", area_type=AreaType.ZONE, parent=city, is_active=True)
        department.refresh_from_db()
        ward.refresh_from_db()
        self.assertEqual((department.code, department.name, department.is_active), ("roads", "Public Roads", False))
        self.assertEqual((ward.code, ward.name, ward.area_type), ("ward", "Central Ward", AreaType.ZONE))

    def test_code_changes_are_rejected_for_service_areas_and_explicit_primary_keys(self):
        department = Department.objects.create(code="roads", name="Roads")
        city = ServiceArea.objects.create(code="city", name="City", area_type=AreaType.CITY)
        city.code = "new-city"
        with self.assertRaisesMessage(ValidationError, "The code cannot change"):
            city.save()
        for stored in (department, city):
            fields = {"area_type": AreaType.CITY} if isinstance(stored, ServiceArea) else {}
            with self.subTest(model=type(stored).__name__):
                replacement = type(stored)(pk=stored.pk, code="replacement", name=stored.name, **fields)
                with self.assertRaisesMessage(ValidationError, "The code cannot change"):
                    replacement.save()
        department.refresh_from_db()
        city.refresh_from_db()
        self.assertEqual((department.code, city.code), ("roads", "city"))

    def test_bulk_code_updates_and_upserts_are_rejected(self):
        department = Department.objects.create(code="roads", name="Roads")
        area = ServiceArea.objects.create(code="city", name="City", area_type=AreaType.CITY)
        for record in (department, area):
            model = type(record)
            record.code = "different"
            with self.subTest(model=model.__name__):
                with self.assertRaises(ValidationError):
                    model.objects.filter(pk=record.pk).update(code=record.code)
                with self.assertRaises(ValidationError):
                    model.objects.bulk_update([record], ["code"])
                with self.assertRaises(ValidationError):
                    model.objects.bulk_create(
                        [record], update_conflicts=True, update_fields=["code"], unique_fields=["id"]
                    )

    def test_bulk_create_normalizes_both_codes_and_rejects_invalid_rows_atomically(self):
        city, = ServiceArea.objects.bulk_create(
            [ServiceArea(code=" MEGACITY ", name="Megacity", area_type=AreaType.CITY)]
        )
        department, = Department.objects.bulk_create([Department(code=" ROADS ", name="Roads")])
        self.assertEqual((city.code, department.code), ("megacity", "roads"))
        for model, fields in ((Department, {}), (ServiceArea, {"area_type": AreaType.CITY})):
            with self.subTest(model=model.__name__), self.assertRaises(ValidationError):
                model.objects.bulk_create([
                    model(code="valid", name="Valid", **fields),
                    model(code="invalid code!", name="Invalid", **fields),
                ])
            self.assertFalse(model.objects.filter(code="valid").exists())

    def test_bulk_hierarchy_writes_cannot_bypass_the_service(self):
        city = create_service_area(code="city", name="City", area_type=AreaType.CITY)
        zone = create_service_area(code="zone", name="Zone", area_type=AreaType.ZONE, parent=city)
        for invalid_fields in ({"area_type": AreaType.WARD}, {"parent_id": zone.pk}):
            with self.subTest(fields=invalid_fields), self.assertRaises(ValidationError):
                ServiceArea.objects.filter(pk=city.pk).update(**invalid_fields)
        city.parent = zone
        with self.assertRaises(ValidationError):
            ServiceArea.objects.bulk_update([city], ["parent"])
        with self.assertRaises(ValidationError):
            ServiceArea.objects.bulk_create(
                [ServiceArea(code="orphan", name="Orphan", area_type=AreaType.WARD)]
            )

    def test_strict_parent_check_and_service_reject_cycle_attempt(self):
        city = create_service_area(code="city", name="City", area_type=AreaType.CITY)
        zone = create_service_area(code="zone", name="Zone", area_type=AreaType.ZONE, parent=city)
        ward = create_service_area(code="ward", name="Ward", area_type=AreaType.WARD, parent=zone)
        with self.assertRaises(ValidationError):
            update_service_area(zone, name="Zone", area_type=AreaType.WARD, parent=ward, is_active=True)
        with self.assertRaises(IntegrityError), transaction.atomic():
            ServiceArea._base_manager.filter(pk=ward.pk).update(parent_id=None)


class MembershipPeriodTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.officer = get_user_model().objects.create_user("periods@example.com", role=Role.OFFICER)
        cls.roads = Department.objects.create(code="roads", name="Roads")
        cls.water = Department.objects.create(code="water", name="Water")

    def test_multiple_periods_preserve_earlier_rows_exactly(self):
        membership = activate_membership(self.officer, self.roads)
        first_closed = membership.deactivate()
        second = membership.reactivate().periods.get(ended_at__isnull=True)
        second_closed = membership.deactivate()
        third = membership.reactivate().periods.get(ended_at__isnull=True)

        self.assertEqual(second.pk, second_closed.pk)
        self.assertEqual(membership.periods.count(), 3)
        self.assertEqual(
            list(membership.periods.order_by("started_at", "pk").values_list("pk", "started_at", "ended_at")),
            [
                (first_closed.pk, first_closed.started_at, first_closed.ended_at),
                (second_closed.pk, second.started_at, second_closed.ended_at),
                (third.pk, third.started_at, None),
            ],
        )

    def test_replayed_activation_and_deactivation_are_idempotent(self):
        membership = activate_membership(self.officer, self.roads)
        self.assertEqual(activate_membership(self.officer, self.roads), membership)
        self.assertEqual(membership.periods.count(), 1)
        closed = membership.deactivate()
        self.assertIsNone(membership.deactivate())
        self.assertEqual(membership.periods.get().ended_at, closed.ended_at)

    def test_database_enforces_one_open_period_across_memberships(self):
        active = activate_membership(self.officer, self.roads)
        other = DepartmentMembership.objects.create(user=self.officer, department=self.water)
        for membership in (active, other):
            duplicate = MembershipPeriod(membership=membership, user=self.officer)
            with self.subTest(membership=membership.pk), self.assertRaises(IntegrityError), transaction.atomic():
                models.Model.save(duplicate, force_insert=True)
        self.assertEqual(MembershipPeriod.objects.get(active_user_key=self.officer.pk).membership, active)

    def test_activation_handles_concurrent_conflicts_and_rolls_back_relationship(self):
        cases = (
            (IntegrityError("UNIQUE constraint failed: organization_membershipperiod.active_user_key"), "already has an active"),
            (OperationalError("database is locked"), "Retry activation"),
            (OperationalError(1213, "Deadlock found"), "Retry activation"),
        )
        for error, message in cases:
            with self.subTest(error=error):
                with patch.object(MembershipPeriod, "_open", side_effect=error):
                    with self.assertRaisesMessage(ValidationError, message):
                        activate_membership(self.officer, self.roads)
                self.assertFalse(DepartmentMembership.objects.filter(user=self.officer).exists())

    def test_period_validation_rejects_invalid_dates_overlap_and_wrong_user(self):
        membership = activate_membership(self.officer, self.roads)
        closed = membership.deactivate()
        overlapped = MembershipPeriod(
            membership=membership, user=self.officer,
            started_at=closed.started_at - timedelta(seconds=1),
            ended_at=closed.ended_at + timedelta(seconds=1),
        )
        with self.assertRaisesMessage(ValidationError, "cannot overlap"):
            overlapped.clean()
        overlapped.ended_at = overlapped.started_at - timedelta(seconds=1)
        with self.assertRaisesMessage(ValidationError, "cannot end before"):
            overlapped.clean()
        overlapped.user = get_user_model().objects.create_user("different@example.com", role=Role.OFFICER)
        with self.assertRaisesMessage(ValidationError, "membership's user"):
            overlapped.clean()

    def test_adjacent_periods_are_allowed(self):
        membership = activate_membership(self.officer, self.roads)
        closed = membership.deactivate()
        MembershipPeriod(membership=membership, user=self.officer, started_at=closed.ended_at).clean()

    def test_history_cannot_be_deleted_or_edited_through_ordinary_writes(self):
        membership = activate_membership(self.officer, self.roads)
        closed = membership.deactivate()
        actions = (
            membership.delete,
            closed.delete,
            membership.periods.all().delete,
            DepartmentMembership.objects.filter(pk=membership.pk).delete,
            closed.save,
            lambda: membership.periods.update(ended_at=None),
            lambda: MembershipPeriod.objects.bulk_update([closed], ["started_at"]),
            lambda: MembershipPeriod.objects.bulk_create([closed]),
            lambda: DepartmentMembership.objects.filter(pk=membership.pk).update(department=self.water),
        )
        for action in actions:
            with self.subTest(action=action), self.assertRaises(ValidationError):
                action()
        self.assertEqual(membership.periods.count(), 1)
        self.assertIsNotNone(membership.periods.get().ended_at)

    def test_role_changes_close_operational_membership_for_both_ineligible_roles(self):
        for role in (Role.CITIZEN, Role.ADMINISTRATOR):
            with self.subTest(role=role):
                membership = activate_membership(self.officer, self.roads)
                self.assertEqual(change_user_role(self.officer, role).role, role)
                self.assertFalse(membership.is_active)
                self.officer.refresh_from_db()
                self.assertEqual(self.officer.role, role)
                with self.assertRaisesMessage(ValidationError, "Only Officers"):
                    membership.reactivate()
                change_user_role(self.officer, Role.OFFICER)
        self.assertEqual(membership.periods.filter(ended_at__isnull=False).count(), 2)

    def test_switching_to_other_operational_role_keeps_current_period(self):
        membership = activate_membership(self.officer, self.roads)
        active = membership.periods.get()
        change_user_role(self.officer, Role.FIELD_WORKER)
        self.assertEqual(membership.periods.get(ended_at__isnull=True), active)

    def test_role_change_rolls_back_when_closing_the_period_fails(self):
        membership = activate_membership(self.officer, self.roads)
        with patch.object(MembershipPeriod, "_close", side_effect=ValidationError("Closure failed.")):
            with self.assertRaisesMessage(ValidationError, "Closure failed"):
                change_user_role(self.officer, Role.CITIZEN)
        self.officer.refresh_from_db()
        self.assertEqual(self.officer.role, Role.OFFICER)
        self.assertTrue(membership.is_active)

    def test_direct_role_and_stale_account_writes_are_rejected(self):
        membership = activate_membership(self.officer, self.roads)
        user = get_user_model().objects.get(pk=self.officer.pk)
        user.role = Role.CITIZEN
        for action in (
            lambda: user.save(update_fields=["role"]),
            user.save,
            lambda: get_user_model().objects.filter(pk=user.pk).update(role=Role.CITIZEN),
            lambda: get_user_model().objects.bulk_update([user], ["role"]),
            lambda: get_user_model().objects.bulk_create(
                [user], update_conflicts=True, update_fields=["role"], unique_fields=["id"]
            ),
        ):
            with self.subTest(action=action), self.assertRaisesMessage(ValidationError, "change_user_role"):
                action()
        user.first_name = "Updated"
        user.save(update_fields=["first_name"])
        user.refresh_from_db()
        self.assertEqual((user.first_name, user.role), ("Updated", Role.OFFICER))
        self.assertTrue(membership.is_active)
