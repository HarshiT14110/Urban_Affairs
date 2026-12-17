from django.db import models


class HexBytes(models.Func):
    """Compare HEX output bytewise, independent of MySQL CHECK collations."""

    function = "HEX"
    output_field = models.CharField()
    arity = 1

    def as_mysql(self, compiler, connection, **extra_context):
        return super().as_sql(
            compiler, connection, template="CAST(%(function)s(%(expressions)s) AS BINARY)",
            **extra_context,
        )
