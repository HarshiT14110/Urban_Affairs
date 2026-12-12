"""Run the opt-in MySQL integration checks against a freshly provisioned schema."""

import argparse
import getpass
import hashlib
import inspect
import os
from pathlib import Path
import sys
from uuid import uuid4
import warnings

from config.mysql_it import (
    REVIEWED_DJANGO, REVIEWED_MIGRATIONS, SCHEMA, SETTINGS, TABLES,
    IntegrationSafetyError, UnconfirmedSessions, configure, require,
)


def masked_password():
    require(sys.stdin.isatty(), "Use an interactive terminal or inject the process-only password.")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            return getpass.getpass("MySQL password for urban_affairs_it: ")
        except (getpass.GetPassWarning, EOFError, OSError):
            raise IntegrationSafetyError("Cannot obtain the password through a masked prompt.") from None


def inventory(connection):
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES
               WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME"""
        )
        return dict(cursor.fetchall())


def migration_directory(app, django_module):
    project = Path(__file__).resolve().parent
    contrib = Path(django_module.__file__).resolve().parent / "contrib"
    return (project if app in {"accounts", "organization"} else contrib) / app / "migrations"


def migration_fingerprint(path):
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def verify_migration_files():
    import django

    require(django.get_version() == REVIEWED_DJANGO, "The Django version differs from the migration review.")
    for app in {key[0] for key, *_ in REVIEWED_MIGRATIONS}:
        directory = migration_directory(app, django)
        reviewed = {key[1]: digest for key, digest, *_ in REVIEWED_MIGRATIONS if key[0] == app}
        require({path.stem for path in directory.glob("*.py")} == {"__init__", *reviewed},
                f"Unexpected migration sources for {app}.")
        require(not (directory / "__init__.py").read_bytes().strip(), f"Unexpected migration initializer for {app}.")
        for name, digest in reviewed.items():
            require(migration_fingerprint(directory / f"{name}.py") == digest,
                    f"Unreviewed migration source: {app}.{name}.")


def verify_migration_plan(executor):
    import django

    loader = executor.loader
    expected = tuple(key for key, *_ in REVIEWED_MIGRATIONS)
    require(
        set(loader.disk_migrations) == set(expected) and not loader.applied_migrations,
        "The migration graph differs from the reviewed fresh-schema graph.",
    )
    for key, digest, parents, operations in REVIEWED_MIGRATIONS:
        app, name = key
        migration = loader.disk_migrations[key]
        source = Path(inspect.getfile(type(migration))).resolve()
        require(source == (migration_directory(app, django) / f"{name}.py").resolve()
                and migration_fingerprint(source) == digest, f"Unreviewed loaded migration source: {app}.{name}.")
        require(tuple(sorted(node.key for node in loader.graph.node_map[key].parents)) == parents
                and tuple(type(operation).__name__ for operation in migration.operations) == operations,
                f"Unreviewed migration operations or dependencies: {key[0]}.{key[1]}.")
    targets = loader.graph.leaf_nodes()
    plan = executor.migration_plan(targets)
    require(tuple(((item.app_label, item.name), backwards) for item, backwards in plan)
            == tuple((key, False) for key in expected), "Unexpected forward migration order.")
    return targets, plan, expected


def prepare_schema(connection):
    from django.core.management.sql import emit_post_migrate_signal
    from django.db.migrations.executor import MigrationExecutor

    from config.mysql_it_backend.base import forward_migration_sql

    require(not inventory(connection), "The disposable schema must be empty. Retain it for review.")
    verify_migration_files()
    executor = MigrationExecutor(connection)
    targets, plan, expected = verify_migration_plan(executor)
    # Execute the exact plan that was checked, without rediscovery by a management command.
    with forward_migration_sql(connection):
        state = executor.migrate(targets, plan=plan)
    emit_post_migrate_signal(
        verbosity=0, interactive=False, db=connection.alias, apps=state.apps, plan=plan,
    )
    final = MigrationExecutor(connection).loader
    require(set(final.applied_migrations) == set(expected), "The disposable migration history is incomplete.")
    require(inventory(connection) == dict.fromkeys(TABLES, "InnoDB"), "The disposable table inventory is unexpected.")
    print("Setup verified: 17 migrations and 13 InnoDB tables.", flush=True)


def report_retained(connection, failure):
    uncertain = isinstance(failure, UnconfirmedSessions)
    if uncertain:
        print(failure, flush=True)
    else:
        print("No unconfirmed worker session was reported. Retain for administrator review.", flush=True)
    try:
        tables = inventory(connection)
        print("Existing tables:", ", ".join(sorted(tables)) or "(none)", flush=True)
        with connection.cursor() as cursor:
            applied = ()
            if "django_migrations" in tables:
                cursor.execute("SELECT app, name FROM django_migrations ORDER BY id")
                applied = tuple(cursor.fetchall())
            print("Applied migrations:", ", ".join(f"{app}.{name}" for app, name in applied) or "(none)", flush=True)
            expected = {key for key, *_ in REVIEWED_MIGRATIONS}
            print("Migration state:", inventory_status(tables, applied, expected), flush=True)
            cursor.execute(
                """SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE, ENFORCED
                   FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE()
                     AND LEFT(TABLE_NAME, 13) = 'organization_' ORDER BY TABLE_NAME, CONSTRAINT_NAME"""
            )
            for table, name, kind, enforced in cursor.fetchall():
                print(f"Constraint: {table}.{name} ({kind}, enforced={enforced})", flush=True)
            cursor.execute(
                """SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
                   FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()
                     AND LEFT(TABLE_NAME, 13) = 'organization_' ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX"""
            )
            for table, name, non_unique, position, column in cursor.fetchall():
                print(f"Index: {table}.{name} (unique={not non_unique}, column {position}={column})", flush=True)
    except Exception:
        print("The retained schema inventory could not be completed.", flush=True)


def inventory_status(tables, applied, expected):
    if tables == dict.fromkeys(TABLES, "InnoDB") and len(applied) == len(expected) and set(applied) == expected:
        return "all migrations recorded and expected tables present"
    if tables or applied:
        return "partial or unexpected"
    return "empty"


def run():
    import django
    from django.contrib.auth import get_user_model
    from django.db import connections

    from config.mysql_it import ENGINE

    verify_migration_files()
    django.setup()
    require(set(connections) == {"default"}, "Only the integration default connection is permitted.")
    connection = connections["default"]
    require(connection.settings_dict["ENGINE"] == ENGINE, "The integration backend is required.")
    run_id = uuid4().hex
    print(f"Disposable schema: {SCHEMA}. Run ID: {run_id}.", flush=True)
    lock_acquired = False
    try:
        # Cooperating harnesses cannot race through the empty-schema check.
        with connection.cursor() as cursor:
            cursor.execute("SELECT GET_LOCK(%s, 0)", (SCHEMA,))
            lock_acquired = cursor.fetchone() == (1,)
        require(lock_acquired, "Another integration run holds the disposable-schema lock.")
        prepare_schema(connection)
        marker = f"org-it-{run_id}@example.invalid"
        get_user_model().objects.create_user(marker, is_active=False)
        print(f"Ownership marker: {marker}", flush=True)

        from organization.mysql_integration import run_cases

        run_cases(connection)
    except (Exception, KeyboardInterrupt) as failure:
        if lock_acquired:
            report_retained(connection, failure)
        raise
    finally:
        try:
            connections.close_all()
            require(connection.connection is None, "The controller connection did not close.")
        except Exception:
            connection_id = connection.attested_connection_id or "unknown"
            raise UnconfirmedSessions(
                f"Unsafe for administrator cleanup. Unconfirmed controller session (MySQL connection ID {connection_id})."
            ) from None


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    args = sys.argv[1:]
    if args and args not in (["-h"], ["--help"]):
        print("No command-line arguments are accepted. Use --help for usage.", file=sys.stderr)
        return 2
    parser.parse_args(args)
    try:
        require(
            os.environ.get("DJANGO_SETTINGS_MODULE", SETTINGS) == SETTINGS,
            "Unset the existing DJANGO_SETTINGS_MODULE before invoking the integration harness.",
        )
        configure(os.environ, masked_password)
        os.environ["DJANGO_SETTINGS_MODULE"] = SETTINGS
        run()
    except KeyboardInterrupt:
        print("Interrupted. The schema and account were retained for manual review.", file=sys.stderr)
        return 130
    except IntegrationSafetyError as error:
        print(f"Integration run stopped: {error}", file=sys.stderr)
        return 1
    except Exception as error:
        code = error.args[0] if error.args and isinstance(error.args[0], int) else None
        reason = type(error).__name__ if code is None else f"{type(error).__name__}, code {code}"
        print(f"Integration run failed ({reason}). Schema and account retained.", file=sys.stderr)
        return 1
    print("PASS. All harness connections closed. Cleanup requires administrator verification.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
