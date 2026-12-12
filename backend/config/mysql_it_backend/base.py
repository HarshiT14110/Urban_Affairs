"""Attest each new socket before Django can initialize or use it."""

from contextlib import contextmanager
from contextvars import ContextVar
import re

from MySQLdb.constants import CLIENT
from django.db.backends.mysql.base import DatabaseWrapper as MySQLDatabaseWrapper
from django.db.backends.mysql.base import CursorWrapper

from config.mysql_it import (
    ACCOUNT, HOST, PORT, REVIEWED_DDL, SCHEMA, TABLES, IntegrationSafetyError,
    attest, configuration, require,
)


_migration_sql = ContextVar("mysql_it_migration_sql", default=None)


@contextmanager
def forward_migration_sql(connection):
    token = _migration_sql.set(connection)
    try:
        yield
    finally:
        _migration_sql.reset(token)


def guard_sql(execute, sql, params, many, context):
    require(isinstance(sql, str), "The integration connection requires a text SQL statement.")
    statement = sql.strip().removesuffix(";")
    require(not re.search(r";|/\*|\*/|--|#|\x00", statement),
            "The integration connection rejected comments or multiple SQL statements.")
    # Parameter values still go through the driver. DDL must be the complete reviewed text.
    if (_migration_sql.get() is not None and _migration_sql.get() is context.get("connection")
            and not many and not params and statement in REVIEWED_DDL):
        return execute(sql, params, many, context)
    if re.match(r"^SELECT\s", statement) and not re.search(r"\bINTO\b", statement, re.IGNORECASE):
        return execute(sql, params, many, context)
    index_read = re.fullmatch(r"SHOW INDEX FROM `(\w+)`", statement)
    if statement == "SHOW FULL TABLES" or (index_read and index_read[1] in TABLES):
        return execute(sql, params, many, context)
    if statement == "SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED":
        return execute(sql, params, many, context)
    if re.fullmatch(r"(?:SAVEPOINT|RELEASE SAVEPOINT|ROLLBACK TO SAVEPOINT) `s[0-9]+_x[0-9]+`", statement):
        return execute(sql, params, many, context)
    data_write = re.match(r"^(?:INSERT INTO|UPDATE) `(\w+)`[ (]", statement)
    if data_write and data_write[1] in TABLES:
        return execute(sql, params, many, context)
    raise IntegrationSafetyError("The integration connection rejected SQL outside the approved scope.")


class IntegrationCursor(CursorWrapper):
    def callproc(self, *args, **kwargs):
        raise IntegrationSafetyError("Stored procedures are disabled for the integration connection.")


class DatabaseWrapper(MySQLDatabaseWrapper):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.execute_wrappers.append(guard_sql)
        self.attested_connection_id = None

    def get_new_connection(self, conn_params):
        self.attested_connection_id = None
        expected = {"database": SCHEMA, "user": ACCOUNT, "host": HOST, "port": PORT, "multi_statements": False}
        require(
            all(conn_params.get(key) == value for key, value in expected.items())
            and not (conn_params.get("client_flag", 0) & CLIENT.MULTI_STATEMENTS)
            and not {"db", "passwd", "unix_socket", "read_default_file", "read_default_group",
                     "init_command", "cursorclass"}.intersection(conn_params)
            and conn_params.get("password") == configuration().password,
            "The integration backend rejected altered connection parameters.",
        )
        connection = super().get_new_connection(conn_params)
        try:
            self.attested_connection_id = attest(connection, configuration().server_uuid)
        except BaseException:
            connection.close()
            raise
        return connection

    def create_cursor(self, name=None):
        return IntegrationCursor(self.connection.cursor())

    def is_usable(self):
        # Do not let the driver reconnect behind get_new_connection().
        return self.connection is not None and self.attested_connection_id is not None
