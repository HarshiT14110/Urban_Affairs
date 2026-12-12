"""Live organization cases for the isolated MySQL entry point."""

from contextlib import contextmanager
from datetime import timedelta
from functools import partial
from threading import Event, Thread
from time import monotonic
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, OperationalError, connections, transaction

from accounts.models import Role
from config.mysql_it import ENGINE, IntegrationSafetyError, UnconfirmedSessions, require
from organization.models import AreaType, DepartmentMembership, MembershipPeriod, ServiceArea
from organization.services import (
    activate_membership, change_user_role, create_department, create_service_area, update_service_area,
)


ACTIVE_INDEX = "organization_membershipperiod_one_active_per_user"
WAIT_SECONDS = 12


def attested_connection():
    connection = connections["default"]
    require(connection.settings_dict["ENGINE"] == ENGINE, "The live cases require the attesting MySQL backend.")
    connection.ensure_connection()
    require(isinstance(connection.attested_connection_id, int), "The physical connection was not attested.")
    return connection


@contextmanager
def rejected(exception, message, code=None):
    try:
        with transaction.atomic():
            yield
    except exception as error:
        require(
            message in str(error)
            and (code is None or (error.args and error.args[0] == code)),
            "The operation failed for a reason other than the expected constraint or validation.",
        )
    else:
        raise IntegrationSafetyError("An invalid integration operation was accepted.")


def user(role):
    return get_user_model().objects.create_user(f"{uuid4().hex}@example.invalid", role=role)


def department():
    return create_department(code=f"it-{uuid4().hex}", name="Synthetic department")


def area(area_type, parent=None):
    return create_service_area(code=f"it-{uuid4().hex}", name=area_type.label, area_type=area_type, parent=parent)


def period_rows(staff_id):
    return list(
        MembershipPeriod.objects.filter(user_id=staff_id).order_by("pk")
        .values_list("pk", "membership__department_id", "started_at", "ended_at", "active_user_key")
    )


def case_generated_index(connection):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT EXTRA, IS_NULLABLE, COLUMN_TYPE, GENERATION_EXPRESSION FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'organization_membershipperiod'
                 AND COLUMN_NAME = 'active_user_key'"""
        )
        row = cursor.fetchone()
        require(row is not None and row[:3] == ("VIRTUAL GENERATED", "YES", "bigint"), "Invalid live generated column metadata.")
        expression = row[3].translate(str.maketrans("", "", "`()")).lower()
        require(" ".join(expression.split()) == "case when ended_at is null then user_id else null end",
                "Invalid live generated column expression.")
        cursor.execute(
            """SELECT NON_UNIQUE, COLUMN_NAME FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'organization_membershipperiod'
                 AND INDEX_NAME = %s""", [ACTIVE_INDEX],
        )
        require(cursor.fetchall() == ((0, "active_user_key"),), "The live generated-key unique index is missing.")

    staff = user(Role.OFFICER)
    first = activate_membership(staff, department())
    second = DepartmentMembership.objects.create(user=staff, department=department())
    # Deliberately bypass the service to test the real unique index with two valid relationships.
    with rejected(IntegrityError, ACTIVE_INDEX, code=1062):
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO `organization_membershipperiod` (membership_id, user_id, started_at) VALUES (%s, %s, %s)",
                [second.pk, staff.pk, connection.ops.adapt_datetimefield_value(first.periods.get().started_at)],
            )
    require(len(period_rows(staff.pk)) == 1, "The database retained a duplicate open period.")


def case_history(connection):
    staff = user(Role.FIELD_WORKER)
    membership = activate_membership(staff, department())
    membership.deactivate()
    earlier = period_rows(staff.pk)
    membership.reactivate()
    membership.deactivate()
    closed = period_rows(staff.pk)
    membership.reactivate()
    rows = period_rows(staff.pk)
    require(
        len(rows) == 3 and len(closed) == 2 and closed[:1] == earlier and rows[:2] == closed
        and all(row[3] is not None and row[4] is None for row in closed)
        and closed[0][3] <= closed[1][2] and closed[1][3] <= rows[2][2]
        and rows[2][3:] == (None, staff.pk),
        "Membership reactivation did not preserve history and the one active period.",
    )
    with rejected(IntegrityError, "organization_membershipperiod_end_after_start", code=3819):
        MembershipPeriod._base_manager.filter(pk=rows[2][0]).update(ended_at=rows[2][2] - timedelta(seconds=1))


def case_hierarchy(connection):
    city = area(AreaType.CITY)
    zone = area(AreaType.ZONE, city)
    ward = area(AreaType.WARD, zone)
    direct_ward = area(AreaType.WARD, city)
    require((ward.parent_id, direct_ward.parent_id) == (zone.pk, city.pk), "A valid hierarchy was not persisted.")
    for kind, parent, message in (
        (AreaType.ZONE, None, "Zones belong"),
        (AreaType.WARD, None, "Zones belong"),
        (AreaType.CITY, zone, "Cities are roots"),
        (AreaType.ZONE, ward, "Zones belong"),
        (AreaType.WARD, ward, "Zones belong"),
    ):
        with rejected(ValidationError, message):
            area(kind, parent)
    with rejected(ValidationError, "own parent"):
        update_service_area(zone, name=zone.name, area_type=AreaType.ZONE, parent=zone, is_active=True)
    with rejected(ValidationError, "Zones belong"):
        update_service_area(zone, name=zone.name, area_type=AreaType.WARD, parent=ward, is_active=True)
    with rejected(ValidationError, "incompatible with existing child"):
        update_service_area(zone, name=zone.name, area_type=AreaType.WARD, parent=city, is_active=True)
    with rejected(IntegrityError, "organization_servicearea_valid_type", code=3819):
        ServiceArea._base_manager.filter(pk=ward.pk).update(area_type="Ward")
    with rejected(IntegrityError, "organization_servicearea_parent_required_by_type", code=3819):
        ServiceArea._base_manager.filter(pk=zone.pk).update(parent_id=None)


def case_roles(connection):
    unit = department()
    for role in (Role.OFFICER, Role.FIELD_WORKER):
        staff = user(role)
        require(activate_membership(staff, unit).is_active, "An eligible role could not activate a membership.")
    for role in (Role.CITIZEN, Role.ADMINISTRATOR):
        staff = user(role)
        with rejected(ValidationError, "Only Officers"):
            activate_membership(staff, unit)
        require(
            not DepartmentMembership.objects.filter(user=staff).exists() and not period_rows(staff.pk),
            "An ineligible role left an operational relationship or period.",
        )


def case_role_closure(connection):
    unit = department()
    for role in (Role.CITIZEN, Role.ADMINISTRATOR):
        staff = user(Role.OFFICER)
        membership = activate_membership(staff, unit)
        membership.deactivate()
        old = period_rows(staff.pk)
        membership.reactivate()
        active = period_rows(staff.pk)[1]
        change_user_role(staff, role)
        staff.refresh_from_db()
        rows = period_rows(staff.pk)
        require(
            staff.role == role and len(rows) == 2 and rows[:1] == old
            and rows[1][:3] == active[:3] and rows[1][3] is not None and rows[1][4] is None,
            "Role change did not close the active period while preserving history.",
        )
        with rejected(ValidationError, "Only Officers"):
            membership.reactivate()


class RaceControl:
    def __init__(self):
        self.cancelled = Event()
        self.holder_active = Event()
        self.lock_confirmed = Event()
        self.release_holder = Event()
        self.holder_finished = Event()

    def cancel(self):
        self.cancelled.set()
        for event in (self.holder_active, self.lock_confirmed, self.release_holder, self.holder_finished):
            event.set()

    def check(self):
        require(not self.cancelled.is_set(), "The concurrency case was cancelled.")

    def wait(self, event, description):
        if not event.wait(WAIT_SECONDS):
            self.cancel()
            raise IntegrationSafetyError(f"Timed out waiting for {description}.")
        self.check()


@contextmanager
def race_transaction(control, *, rollback=False):
    with transaction.atomic():
        control.check()
        yield
        control.check()
        if rollback:
            transaction.set_rollback(True)


class Worker(Thread):
    def __init__(self, name, task, control):
        super().__init__(name=name, daemon=True)
        self.task = task
        self.control = control
        self.connection_id = None
        self.closed = False
        self.result = None
        self.failure = None

    def run(self):
        try:
            connection = attested_connection()
            self.connection_id = connection.attested_connection_id
            self.control.check()
            self.result = self.task(connection)
        except BaseException as failure:
            self.failure = failure
            self.control.cancel()
        finally:
            try:
                connections.close_all()
                self.closed = connections["default"].connection is None
            except Exception:
                self.closed = False
            if not self.closed:
                self.control.cancel()


def finish(workers, control, *, propagate=True):
    deadline = monotonic() + WAIT_SECONDS * 2
    interrupted = False
    try:
        for worker in workers:
            worker.join(timeout=max(0, deadline - monotonic()))
    except KeyboardInterrupt:
        control.cancel()
        interrupted = True
    unresolved = [
        f"{worker.name} (MySQL connection ID {worker.connection_id or 'unknown'})"
        for worker in workers if worker.is_alive() or not worker.closed
    ]
    if unresolved:
        control.cancel()
        raise UnconfirmedSessions("Unsafe for administrator cleanup. Unconfirmed sessions: " + ", ".join(unresolved))
    if interrupted:
        raise KeyboardInterrupt
    if propagate:
        for worker in workers:
            if worker.failure is not None:
                raise worker.failure
    return {worker.name: worker.result for worker in workers}


def probe_user_lock(control, execute, sql, params, many, context):
    if ("FROM `accounts_user`" not in sql or not sql.endswith(" FOR UPDATE")
            or control.lock_confirmed.is_set()):
        return execute(sql, params, many, context)
    require(not many, "The contender locking read must be a single statement.")
    # Send the service's own locking read to MySQL with NOWAIT. A server rejection
    # proves contention while the holder is still inside its transaction.
    try:
        execute(f"{sql} NOWAIT", params, many, context)
    except OperationalError as error:
        if not error.args or error.args[0] != 3572:
            raise
    else:
        raise IntegrationSafetyError("MySQL did not report contention on the contender's locking read.")
    control.lock_confirmed.set()
    control.wait(control.holder_finished, "the holder transaction outcome")
    return execute(sql, params, many, context)


def race(controller, scenario):
    with transaction.atomic():
        staff = user(Role.OFFICER)
        first, second = department(), department()
        activate_membership(staff, first).deactivate()
        old_history = period_rows(staff.pk)
    control = RaceControl()
    user_model = get_user_model()

    def first_task(connection):
        with race_transaction(control, rollback=scenario == "rollback"):
            membership = activate_membership(user_model.objects.get(pk=staff.pk), first)
            period_id = membership.periods.get(ended_at__isnull=True).pk
            control.holder_active.set()
            control.wait(control.release_holder, "the contender's confirmed MySQL lock attempt")
        control.holder_finished.set()
        return connection.attested_connection_id, period_id

    def contender_task(connection):
        control.wait(control.holder_active, "the holder's active transaction")
        with race_transaction(control):
            with connection.execute_wrapper(partial(probe_user_lock, control)):
                account = user_model.objects.get(pk=staff.pk)
                if scenario == "downgrade":
                    change_user_role(account, Role.CITIZEN)
                elif scenario == "rollback":
                    activate_membership(account, second)
                else:
                    with rejected(ValidationError, "already has an active department membership"):
                        activate_membership(account, second)
        return connection.attested_connection_id

    workers = []
    try:
        for worker in (Worker("holder", first_task, control), Worker("contender", contender_task, control)):
            worker.start()
            workers.append(worker)
        control.wait(control.lock_confirmed, "MySQL's contender lock rejection")
        control.release_holder.set()
    except BaseException:
        control.cancel()
        finish(workers, control, propagate=False)
        raise
    values = finish(workers, control)

    first_id, first_period_id = values["holder"]
    contender_id = values["contender"]
    require(len({first_id, contender_id, controller.attested_connection_id}) == 3,
            "The users of the test connections did not have distinct physical MySQL sessions.")

    def inspect(connection):
        return (
            connection.attested_connection_id, user_model.objects.get(pk=staff.pk).role,
            period_rows(staff.pk), DepartmentMembership.objects.filter(user_id=staff.pk).count(),
        )

    observer = Worker("fresh observer", inspect, control)
    observer.start()
    fresh_id, role, rows, memberships = finish((observer,), control)["fresh observer"]
    require(fresh_id not in {first_id, contender_id, controller.attested_connection_id},
            "Final concurrency state was not read from a fresh physical MySQL session.")
    require(len(rows) == 2 and rows[:1] == old_history, "A concurrent operation damaged or duplicated period history.")
    current = rows[1]
    if scenario == "downgrade":
        require(role == Role.CITIZEN and memberships == 1 and current[:2] == (first_period_id, first.pk)
                and current[3] is not None and current[4] is None,
                "A role downgrade left inconsistent membership history.")
    elif scenario == "rollback":
        require(role == Role.OFFICER and memberships == 2 and current[0] != first_period_id
                and current[1] == second.pk and current[3:] == (None, staff.pk),
                "The contender did not become the sole active member after rollback.")
    else:
        require(role == Role.OFFICER and memberships == 1 and current[:2] == (first_period_id, first.pk)
                and current[3:] == (None, staff.pk),
                "Competing committed activations did not preserve the holder's single active period.")
    print(f"MySQL confirmed contention. Holder: {first_id}; contender: {contender_id}; observer: {fresh_id}.", flush=True)


def run_cases(connection):
    attested_connection()
    for case in (case_generated_index, case_history, case_hierarchy, case_roles, case_role_closure):
        print(f"Running {case.__name__}", flush=True)
        with transaction.atomic():
            case(connection)
            transaction.set_rollback(True)
        print(f"PASS {case.__name__}", flush=True)
    for scenario in ("commit", "rollback", "downgrade"):
        print(f"Running concurrency: {scenario}", flush=True)
        race(connection, scenario)
        print(f"PASS concurrency: {scenario}", flush=True)
