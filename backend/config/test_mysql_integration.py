"""Offline safety cases. All connection and cursor objects here are fakes."""

from contextlib import contextmanager, redirect_stderr, redirect_stdout
from io import StringIO
import os
from unittest import TestCase
from unittest.mock import MagicMock, patch

from config import mysql_it
from config.mysql_it_backend import base
import run_mysql_integration


SERVER_UUID = "11111111-2222-3333-4444-555555555555"
GOOD_ENV = {
    "URBAN_AFFAIRS_MYSQL_IT": "1",
    "URBAN_AFFAIRS_MYSQL_IT_DATABASE": mysql_it.SCHEMA,
    "URBAN_AFFAIRS_MYSQL_IT_SERVER_UUID": SERVER_UUID,
}
ATTESTED = (
    mysql_it.SCHEMA, mysql_it.IDENTITY, mysql_it.VERSION, mysql_it.PORT, SERVER_UUID,
    "NONE", "InnoDB", 1, 0, 17, mysql_it.COLLATION,
)
USAGE = "GRANT USAGE ON *.* TO `urban_affairs_it`@`127.0.0.1`"
TEMP_GRANT = (
    r"GRANT SELECT, INSERT, UPDATE, CREATE, REFERENCES, INDEX, ALTER ON `urban\_affairs\_org\_it\_16f`.*"
    " TO `urban_affairs_it`@`127.0.0.1`"
)
AUTH = ("CREATE USER 'urban_affairs_it'@'127.0.0.1' IDENTIFIED WITH 'caching_sha2_password' AS '<secret>'",)


class ConfigurationTests(TestCase):
    def test_requires_explicit_opt_in_exact_schema_and_uuid(self):
        for key in GOOD_ENV:
            with self.subTest(key=key), self.assertRaises(mysql_it.IntegrationSafetyError):
                mysql_it.read_target({k: v for k, v in GOOD_ENV.items() if k != key})
        for invalid in ("urban_affairs_dev", "urban_affairs_test", "Urban_affairs_org_it_16f", " urban_affairs_org_it_16f"):
            with self.subTest(schema=invalid), self.assertRaises(mysql_it.IntegrationSafetyError):
                mysql_it.read_target({**GOOD_ENV, "URBAN_AFFAIRS_MYSQL_IT_DATABASE": invalid})
        for invalid in ("yes", "true", "0"):
            with self.subTest(opt_in=invalid), self.assertRaises(mysql_it.IntegrationSafetyError):
                mysql_it.read_target({**GOOD_ENV, "URBAN_AFFAIRS_MYSQL_IT": invalid})
        with self.assertRaises(mysql_it.IntegrationSafetyError):
            mysql_it.read_target({**GOOD_ENV, "URBAN_AFFAIRS_MYSQL_IT_SERVER_UUID": "not-a-uuid"})

    def test_invalid_configuration_is_rejected_before_the_password_prompt(self):
        prompt = MagicMock()
        with self.assertRaises(mysql_it.IntegrationSafetyError):
            mysql_it.configure({}, prompt)
        prompt.assert_not_called()

    def test_dedicated_process_credential_is_consumed_and_excluded_from_repr(self):
        environment = {**GOOD_ENV, mysql_it.PASSWORD_ENV: "synthetic-unit-value"}
        prompt = MagicMock()
        with patch.object(mysql_it, "_configuration", None):
            mysql_it.configure(environment, prompt)
            self.assertEqual(mysql_it.configuration().password, "synthetic-unit-value")
            self.assertNotIn("synthetic-unit-value", repr(mysql_it.configuration()))
        self.assertNotIn(mysql_it.PASSWORD_ENV, environment)
        prompt.assert_not_called()

    def test_does_not_use_generic_mysql_credentials(self):
        with patch.object(mysql_it, "_configuration", None):
            prompt = MagicMock(return_value="")
            with self.assertRaises(mysql_it.IntegrationSafetyError):
                mysql_it.configure({**GOOD_ENV, "MYSQL_PASSWORD": "ignored-unit-value"}, prompt)
            prompt.assert_called_once_with()
            with self.assertRaises(mysql_it.IntegrationSafetyError):
                mysql_it.configuration()

    def test_entrypoint_rejects_command_line_secrets_without_echoing_them(self):
        stderr = StringIO()
        with (
            patch("sys.argv", ["run_mysql_integration.py", "synthetic-argument"]),
            patch.object(run_mysql_integration, "run") as run,
            redirect_stderr(stderr),
        ):
            self.assertEqual(run_mysql_integration.main(), 2)
        run.assert_not_called()
        self.assertNotIn("synthetic-argument", stderr.getvalue())

    def test_entrypoint_rejects_existing_local_settings_before_prompting(self):
        with (
            patch("sys.argv", ["run_mysql_integration.py"]),
            patch.dict(os.environ, {"DJANGO_SETTINGS_MODULE": "config.settings.local"}),
            patch.object(run_mysql_integration, "configure") as configure,
            patch.object(run_mysql_integration, "run") as run,
            redirect_stderr(StringIO()),
        ):
            self.assertEqual(run_mysql_integration.main(), 1)
        configure.assert_not_called()
        run.assert_not_called()


class AttestationTests(TestCase):
    def fake_connection(self, row=ATTESTED, auth=AUTH, grants=(USAGE, TEMP_GRANT)):
        connection = MagicMock()
        cursor = connection.cursor.return_value.__enter__.return_value
        cursor.fetchone.side_effect = [row, auth]
        cursor.fetchall.return_value = tuple((grant,) for grant in grants)
        return connection, cursor

    def test_happy_path_and_literal_underscore_grants(self):
        with_wildcards_disabled = (*ATTESTED[:8], 1, *ATTESTED[9:])
        for row, grant in ((ATTESTED, TEMP_GRANT), (with_wildcards_disabled, TEMP_GRANT.replace(r"\_", "_"))):
            with self.subTest(partial_revokes=row[8]):
                connection, cursor = self.fake_connection(row, grants=(USAGE, grant))
                self.assertEqual(mysql_it.attest(connection, SERVER_UUID), 17)
                self.assertEqual(cursor.execute.call_count, 5)

    def test_identity_and_missing_schema_fail_before_session_changes(self):
        for position, other in enumerate((
            "urban_affairs_dev", "urban_affairs_migrator@127.0.0.1", "8.0.40", 3307,
            "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "unexpected-role", "MyISAM", 0,
            0, "invalid-id", "utf8mb4_bin",
        )):
            if position == 8:
                continue
            with self.subTest(field=position):
                connection, cursor = self.fake_connection((*ATTESTED[:position], other, *ATTESTED[position + 1:]))
                with self.assertRaises(mysql_it.IntegrationSafetyError):
                    mysql_it.attest(connection, SERVER_UUID)
                cursor.execute.assert_called_once()
        connection, cursor = self.fake_connection(None)
        with self.assertRaises(mysql_it.IntegrationSafetyError):
            mysql_it.attest(connection, SERVER_UUID)
        cursor.execute.assert_called_once()

    def test_rejects_other_plugin_broader_grants_or_grant_option(self):
        cases = (
            (("CREATE USER IDENTIFIED WITH 'mysql_native_password'",), (USAGE, TEMP_GRANT)),
            (AUTH, (USAGE, TEMP_GRANT, "GRANT SELECT ON *.*")),
            (AUTH, (USAGE, TEMP_GRANT.replace(r"\_", "_"))),
            (AUTH, (USAGE, TEMP_GRANT + " WITH GRANT OPTION")),
        )
        for auth, grants in cases:
            with self.subTest(auth=auth, grants=grants):
                connection, cursor = self.fake_connection(auth=auth, grants=grants)
                with self.assertRaises(mysql_it.IntegrationSafetyError):
                    mysql_it.attest(connection, SERVER_UUID)
                self.assertTrue(all(not call.args[0].startswith("SET") for call in cursor.execute.call_args_list))

    def test_backend_attests_each_socket_and_closes_an_untrusted_one(self):
        wrapper = base.DatabaseWrapper({"NAME": mysql_it.SCHEMA}, alias="default")
        params = {"database": mysql_it.SCHEMA, "user": mysql_it.ACCOUNT, "host": mysql_it.HOST,
                  "port": mysql_it.PORT, "multi_statements": False, "password": "synthetic-unit-value"}
        first, second = MagicMock(), MagicMock()
        with (
            patch.object(base, "configuration", return_value=mysql_it.Configuration(SERVER_UUID, params["password"])),
            patch.object(base.MySQLDatabaseWrapper, "get_new_connection", side_effect=[first, second]) as connector,
            patch.object(base, "attest", side_effect=[17, mysql_it.IntegrationSafetyError("rejected")]) as attest,
        ):
            with self.assertRaises(mysql_it.IntegrationSafetyError):
                wrapper.get_new_connection({**params, "db": "urban_affairs_dev"})
            with self.assertRaises(mysql_it.IntegrationSafetyError):
                wrapper.get_new_connection({**params, "client_flag": base.CLIENT.MULTI_STATEMENTS})
            connector.assert_not_called()
            self.assertIs(wrapper.get_new_connection(params), first)
            self.assertEqual(wrapper.attested_connection_id, 17)
            with self.assertRaises(mysql_it.IntegrationSafetyError):
                wrapper.get_new_connection(params)
            self.assertIsNone(wrapper.attested_connection_id)
            self.assertEqual(attest.call_count, 2)
            second.close.assert_called_once_with()

    def test_authentication_requires_the_actual_unambiguous_plugin_declaration(self):
        comment = AUTH[0].replace("caching_sha2_password", "mysql_native_password") + (
            " COMMENT \"IDENTIFIED WITH 'caching_sha2_password' \""
        )
        for definition in (
            comment,
            AUTH[0] + " AND IDENTIFIED WITH 'mysql_native_password'",
            AUTH[0].replace("127.0.0.1", "localhost"),
            AUTH[0].replace("'caching_sha2_password'", "'caching_sha2_password"),
            AUTH[0] + " unexpected-clause",
        ):
            with self.subTest(definition=definition), self.assertRaises(mysql_it.IntegrationSafetyError):
                mysql_it.attest(self.fake_connection(auth=(definition,))[0], SERVER_UUID)
        self.assertTrue(mysql_it.expected_authentication((
            AUTH[0] + " REQUIRE NONE PASSWORD EXPIRE DEFAULT ACCOUNT UNLOCK PASSWORD HISTORY DEFAULT"
            " PASSWORD REUSE INTERVAL DEFAULT PASSWORD REQUIRE CURRENT DEFAULT",
        )))


class SqlGuardTests(TestCase):
    def test_rejects_administration_teardown_and_multi_statements_even_during_migrations(self):
        sql = (
            "DROP DATABASE `urban_affairs_org_it_16f`", "DROP TABLE `organization_department`",
            "CREATE DATABASE `urban_affairs_org_it_16f`", "CREATE USER it", "DROP USER it",
            "GRANT SELECT ON a.* TO it", "REVOKE SELECT ON a.* FROM it",
            "TRUNCATE TABLE `organization_department`", "DELETE FROM `accounts_user`",
            "USE urban_affairs_dev", "SELECT 1; SELECT 2",
            "ALTER TABLE `organization_department` DROP COLUMN `code`",
        )
        execute = MagicMock()
        connection = object()
        with base.forward_migration_sql(connection):
            for statement in sql:
                with self.subTest(statement=statement), self.assertRaises(mysql_it.IntegrationSafetyError):
                    base.guard_sql(execute, statement, None, False, {"connection": connection})
        execute.assert_not_called()

    def test_forward_schema_statements_require_migration_scope(self):
        execute = MagicMock()
        connection = object()
        context = {"connection": connection}
        statement = "ALTER TABLE `django_content_type` DROP COLUMN `name`"
        with base.forward_migration_sql(connection):
            for reviewed in mysql_it.REVIEWED_DDL:
                base.guard_sql(execute, reviewed, None, False, context)
            with self.assertRaises(mysql_it.IntegrationSafetyError):
                base.guard_sql(execute, statement, None, False, {})
            with self.assertRaises(mysql_it.IntegrationSafetyError):
                base.guard_sql(execute, statement, ("unexpected value",), False, context)
        self.assertEqual(execute.call_count, len(mysql_it.REVIEWED_DDL))
        with self.assertRaises(mysql_it.IntegrationSafetyError):
            base.guard_sql(execute, statement, None, False, context)

    def test_rejects_variants_comments_and_unreviewed_ddl(self):
        removal = "ALTER TABLE `django_content_type` DROP COLUMN `name`"
        variants = (
            removal.replace("DROP", "drop"), removal.replace("DROP", "DrOp"),
            removal.replace("`name`", "`model`"),
            removal.replace("DROP", "/* comment */ DROP"),
            removal.replace("DROP", "DR/**/OP"),
            removal.replace("DROP COLUMN", "/*!80000 DROP COLUMN */"),
            "/* ordinary comment */ " + removal, removal + " -- enclosing comment",
            removal + "; SELECT 1", "CREATE TABLE `organization_department` (`id` bigint)",
            "ALTER TABLE `organization_department` ADD COLUMN `unexpected` int",
            "CREATE INDEX `unexpected` ON `organization_department` (`name`)",
        )
        execute = MagicMock()
        connection = object()
        with base.forward_migration_sql(connection):
            for statement in variants:
                with self.subTest(statement=statement), self.assertRaises(mysql_it.IntegrationSafetyError):
                    base.guard_sql(execute, statement, None, False, {"connection": connection})
        execute.assert_not_called()

    def test_procedure_calls_are_blocked_without_using_the_driver(self):
        cursor = MagicMock()
        with self.assertRaises(mysql_it.IntegrationSafetyError):
            base.IntegrationCursor(cursor).callproc("unreviewed")
        cursor.callproc.assert_not_called()


class MigrationReviewTests(TestCase):
    def reviewed_file_inventory(self):
        from pathlib import Path

        original_glob = Path.glob
        reviewed = {key for key, *_ in mysql_it.REVIEWED_MIGRATIONS}

        def historical_glob(directory, pattern):
            return (path for path in original_glob(directory, pattern)
                    if path.stem == "__init__" or (directory.parent.name, path.stem) in reviewed)

        return patch.object(Path, "glob", historical_glob)

    def offline_executor(self):
        from django.db.migrations.executor import MigrationExecutor
        from django.db.migrations.loader import MigrationLoader

        executor = MigrationExecutor.__new__(MigrationExecutor)
        loader = MigrationLoader(None, load=False)
        load_disk = loader.load_disk
        reviewed = {key for key, *_ in mysql_it.REVIEWED_MIGRATIONS}

        def load_reviewed_files():
            load_disk()
            loader.disk_migrations = {key: migration for key, migration in loader.disk_migrations.items()
                                      if key in reviewed}

        with patch.object(loader, "load_disk", load_reviewed_files):
            loader.build_graph()
        executor.loader = loader
        return executor

    def test_reviewed_fingerprints_and_actual_django_plan(self):
        with self.reviewed_file_inventory():
            run_mysql_integration.verify_migration_files()
        _, plan, expected = run_mysql_integration.verify_migration_plan(self.offline_executor())
        self.assertEqual(len(plan), 17)
        self.assertEqual(len(expected), 17)

    def test_mysql_schema_editor_renders_exact_reviewed_ddl(self):
        from types import SimpleNamespace

        from MySQLdb import _mysql
        from django.db import connections
        from django.db.backends.mysql.base import DatabaseWrapper, django_conversions
        from django.db.migrations.recorder import MigrationRecorder

        executor = self.offline_executor()
        _, plan, _ = run_mysql_integration.verify_migration_plan(executor)
        alias = "offline_ddl_review"
        connection = DatabaseWrapper({"NAME": alias, "OPTIONS": {}}, alias=alias)
        connection.__dict__["mysql_server_data"] = {
            "version": mysql_it.VERSION, "default_storage_engine": "InnoDB", "sql_mode": "STRICT_TRANS_TABLES",
            "lower_case_table_names": 1, "has_zoneinfo_database": True, "sql_auto_is_null": False,
        }
        # Supply only the in-process driver escaping used by Django's real quote_value().
        encoders = {key: converter for key, converter in django_conversions.items() if type(key) is not int}
        connection.connection = SimpleNamespace(escape=_mysql.escape, encoders=encoders)
        connections[alias] = connection
        self.addCleanup(connections.__delitem__, alias)
        executor.loader.connection = connection
        schema_editor = connection.schema_editor

        def collect_only(*args, **kwargs):
            self.assertIs(kwargs.get("collect_sql"), True)
            editor = schema_editor(*args, **kwargs)
            # The fresh-schema preview has no pre-existing indexes to introspect.
            editor._constraint_names = lambda *args, **kwargs: []
            return editor

        with (
            patch.object(connection, "ensure_connection", return_value=None),
            patch.object(connection, "cursor", return_value=None),
            patch.object(connection, "schema_editor", side_effect=collect_only),
            patch.object(connection.introspection, "get_storage_engine", return_value="InnoDB"),
        ):
            with connection.schema_editor(collect_sql=True, atomic=False) as recorder:
                recorder.create_model(MigrationRecorder.Migration)
            compiled = recorder.collected_sql + executor.loader.collect_sql(plan)

        statements = [sql.strip().removesuffix(";") for sql in compiled if not sql.lstrip().startswith("--")]
        self.assertEqual(len(statements), 40)
        self.assertEqual(len(set(statements)), 40)
        self.assertSetEqual(set(statements), mysql_it.REVIEWED_DDL)

        accounts_ddl, = (sql for sql in statements if sql.startswith("CREATE TABLE `accounts_user` "))
        self.assertIn("CHECK ((`is_superuser` = b'0' OR (`is_staff` = b'1' AND CAST(HEX(`role`) AS BINARY)", accounts_ddl)
        old_ddl = accounts_ddl.replace("`is_superuser` = b'0'", "`is_superuser` = 0").replace(
            "`is_staff` = b'1'", "`is_staff` = 1"
        )
        self.assertNotIn(old_ddl, mysql_it.REVIEWED_DDL)
        collation_unsafe_ddl = accounts_ddl.replace(
            "CAST(HEX(`role`) AS BINARY)", "HEX(`role`)"
        )
        self.assertNotIn(collation_unsafe_ddl, mysql_it.REVIEWED_DDL)
        execute = MagicMock()
        context = {"connection": connection}
        with base.forward_migration_sql(connection):
            for sql in statements:
                base.guard_sql(execute, sql, None, False, context)
            for unreviewed in (
                old_ddl, collation_unsafe_ddl,
                accounts_ddl.replace("`is_staff` = b'1'", "`is_staff` = b'0'"),
            ):
                with self.assertRaises(mysql_it.IntegrationSafetyError):
                    base.guard_sql(execute, unreviewed, None, False, context)
        self.assertEqual(execute.call_count, 40)

    def test_changed_version_and_source_are_rejected(self):
        with patch("django.get_version", return_value="5.2.99"):
            with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "Django version"):
                run_mysql_integration.verify_migration_files()
        from pathlib import Path

        read = Path.read_bytes

        def changed(path):
            content = read(path)
            if path.parent.parent.name == "organization" and path.name == "0001_initial.py":
                return content + b"\n# different input"
            return content

        with self.reviewed_file_inventory(), patch.object(Path, "read_bytes", changed):
            with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "Unreviewed migration source"):
                run_mysql_integration.verify_migration_files()

    def test_historical_harness_rejects_current_migration_files(self):
        with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "Unexpected migration sources for organization"):
            run_mysql_integration.verify_migration_files()

    def test_rejects_extra_migrations_changed_operations_and_dependency_or_order(self):
        key = ("organization", "0001_initial")
        executor = self.offline_executor()
        executor.loader.disk_migrations[("organization", "0002_extra")] = object()
        with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "fresh-schema graph"):
            run_mysql_integration.verify_migration_plan(executor)
        executor = self.offline_executor()
        executor.loader.disk_migrations[key].operations.append(object())
        with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "operations or dependencies"):
            run_mysql_integration.verify_migration_plan(executor)
        executor = self.offline_executor()
        executor.loader.graph.node_map[key].parents.clear()
        with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "operations or dependencies"):
            run_mysql_integration.verify_migration_plan(executor)
        executor = self.offline_executor()
        plan = executor.migration_plan(executor.loader.graph.leaf_nodes())
        with patch.object(executor, "migration_plan", return_value=list(reversed(plan))):
            with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "migration order"):
                run_mysql_integration.verify_migration_plan(executor)

    def test_reports_partial_history_indexes_constraints_and_unconfirmed_session(self):
        connection = MagicMock()
        cursor = connection.cursor.return_value.__enter__.return_value
        cursor.fetchall.side_effect = [
            (("django_migrations", "InnoDB"), ("organization_department", "InnoDB")),
            (("accounts", "0001_initial"),),
            (("organization_department", "code", "UNIQUE", "YES"),),
            (("organization_department", "code", 0, 1, "code"),),
        ]
        output = StringIO()
        with redirect_stdout(output):
            run_mysql_integration.report_retained(
                connection, mysql_it.UnconfirmedSessions("Cleanup unsafe: contender connection ID 27.")
            )
        for expected in ("unsafe", "contender connection ID 27", "organization_department",
                         "accounts.0001_initial", "partial or unexpected",
                         "Constraint: organization_department.code", "Index: organization_department.code"):
            self.assertIn(expected, output.getvalue())


class RaceControlTests(TestCase):
    def test_timeout_cancels_and_wakes_the_other_worker(self):
        from organization import mysql_integration as suite

        control = suite.RaceControl()
        with patch.object(suite, "WAIT_SECONDS", 0):
            with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "Timed out"):
                control.wait(control.lock_confirmed, "the lock")
            self.assertTrue(control.release_holder.is_set())
            with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "cancelled"):
                control.wait(control.release_holder, "permission to commit")

    def test_transaction_commit_deliberate_rollback_and_cancellation(self):
        from organization import mysql_integration as suite

        for scenario, expected in (("commit", "commit"), ("rollback", "rollback"), ("cancel", "rollback")):
            with self.subTest(scenario=scenario):
                actions = []
                mock_tx = MagicMock()
                mock_tx.set_rollback.side_effect = lambda flag: actions.append("rollback")

                @contextmanager
                def atomic():
                    try:
                        yield
                    except mysql_it.IntegrationSafetyError:
                        actions.append("rollback")
                        raise
                    else:
                        if not actions:
                            actions.append("commit")

                mock_tx.atomic = atomic
                control = suite.RaceControl()
                with patch.object(suite, "transaction", mock_tx):
                    try:
                        with suite.race_transaction(control, rollback=scenario == "rollback"):
                            if scenario == "cancel":
                                control.cancel()
                    except mysql_it.IntegrationSafetyError:
                        self.assertEqual(scenario, "cancel")
                self.assertEqual(actions, [expected])

    def test_contention_acknowledgement_requires_mysql_error_then_replays_after_release(self):
        from django.db import OperationalError
        from organization import mysql_integration as suite

        control = suite.RaceControl()
        sql = "SELECT `accounts_user`.`id` FROM `accounts_user` FOR UPDATE"
        execute = MagicMock(side_effect=[OperationalError(3572, "synthetic contention"), "replayed"])

        def holder_finishes(event, description):
            self.assertTrue(control.lock_confirmed.is_set())
            self.assertIs(event, control.holder_finished)
            self.assertEqual(execute.call_count, 1)
            event.set()

        with patch.object(control, "wait", side_effect=holder_finishes):
            self.assertEqual(suite.probe_user_lock(control, execute, sql, None, False, {}), "replayed")
        self.assertEqual([call.args[0] for call in execute.call_args_list], [sql + " NOWAIT", sql])
        control = suite.RaceControl()
        with self.assertRaisesRegex(mysql_it.IntegrationSafetyError, "did not report contention"):
            suite.probe_user_lock(control, MagicMock(), sql, None, False, {})
        self.assertFalse(control.lock_confirmed.is_set())

    def test_unconfirmed_worker_is_reported_even_if_controller_already_failed(self):
        from organization import mysql_integration as suite

        control = suite.RaceControl()
        worker = MagicMock()
        worker.name, worker.connection_id = "contender", 27
        worker.is_alive.return_value = True
        with self.assertRaisesRegex(mysql_it.UnconfirmedSessions, "contender .*27"):
            suite.finish((worker,), control, propagate=False)
        self.assertTrue(control.cancelled.is_set())

    def test_interrupt_during_join_withholds_cleanup_clearance(self):
        from organization import mysql_integration as suite

        control = suite.RaceControl()
        worker = MagicMock()
        worker.name, worker.connection_id = "holder", 31
        worker.join.side_effect = KeyboardInterrupt
        worker.is_alive.return_value = True
        with self.assertRaisesRegex(mysql_it.UnconfirmedSessions, "holder .*31"):
            suite.finish((worker,), control)
        self.assertTrue(control.cancelled.is_set())

    def test_worker_closes_its_connection_after_failure(self):
        from organization import mysql_integration as suite

        db = MagicMock(attested_connection_id=18)
        connection_map = MagicMock()
        connection_map.__getitem__.return_value.connection = None
        control = suite.RaceControl()
        worker = suite.Worker("holder", MagicMock(side_effect=RuntimeError("synthetic failure")), control)
        with patch.object(suite, "attested_connection", return_value=db), patch.object(suite, "connections", connection_map):
            worker.run()
        connection_map.close_all.assert_called_once_with()
        self.assertTrue(worker.closed)
        self.assertEqual(worker.connection_id, 18)
        self.assertTrue(control.cancelled.is_set())
