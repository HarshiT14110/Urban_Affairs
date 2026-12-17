from importlib import import_module

from django.db import connection, models
from django.db.backends.mysql.base import DatabaseWrapper
from django.db.migrations.writer import MigrationWriter
from django.test import SimpleTestCase

from accounts.expressions import HexBytes
from accounts.models import User


class HexBytesTests(SimpleTestCase):
    def test_mysql_compilation_is_explicitly_binary(self):
        mysql = DatabaseWrapper({"NAME": "offline_only", "OPTIONS": {}}, alias="offline_only")
        compiler = User.objects.all().query.get_compiler(connection=mysql)
        sql, params = compiler.compile(HexBytes(models.Value("officer")))
        self.assertEqual(sql, "CAST(HEX(%s) AS BINARY)")
        self.assertEqual(params, ["officer"])
        self.assertIsNone(mysql.connection)

    def test_sqlite_keeps_its_existing_hex_expression(self):
        compiler = User.objects.all().query.get_compiler(connection=connection)
        sql, params = compiler.compile(HexBytes(models.Value("officer")))
        self.assertEqual(sql, "HEX(%s)")
        self.assertEqual(params, ["officer"])

    def test_expression_serializes_for_historical_migrations(self):
        expression = HexBytes("role")
        path, args, kwargs = expression.deconstruct()
        self.assertEqual(path, "accounts.expressions.HexBytes")
        restored = getattr(import_module(path.rsplit(".", 1)[0]), "HexBytes")(*args, **kwargs)
        self.assertEqual(restored.deconstruct(), expression.deconstruct())
        source, imports = MigrationWriter.serialize(expression)
        self.assertEqual(source, "accounts.expressions.HexBytes('role')")
        self.assertIn("import accounts.expressions", imports)
