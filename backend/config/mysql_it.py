"""Closed configuration and connection checks for the disposable MySQL harness."""

from dataclasses import dataclass, field
import re
from uuid import UUID


SCHEMA = "urban_affairs_org_it_16f"
HOST = "127.0.0.1"
PORT = 3306
ACCOUNT = "urban_affairs_it"
IDENTITY = f"{ACCOUNT}@{HOST}"
VERSION = "8.0.39"
COLLATION = "utf8mb4_0900_ai_ci"
ENGINE = "config.mysql_it_backend"
SETTINGS = "config.settings.mysql_integration"
PASSWORD_ENV = "URBAN_AFFAIRS_MYSQL_IT_PASSWORD"
PRIVILEGES = {"CREATE", "ALTER", "INDEX", "REFERENCES", "SELECT", "INSERT", "UPDATE"}
TABLES = frozenset({
    "accounts_user", "accounts_user_groups", "accounts_user_user_permissions",
    "auth_group", "auth_group_permissions", "auth_permission", "django_content_type",
    "django_migrations", "django_session", "organization_department",
    "organization_departmentmembership", "organization_membershipperiod", "organization_servicearea",
})

# Django 5.2.20 and the checked-in migration graph reviewed for MySQL 8.0.39.
# Each row records the key, newline-normalized SHA-256, resolved parents, and operation order.
REVIEWED_DJANGO = "5.2.20"
REVIEWED_MIGRATIONS = (
    (('contenttypes', '0001_initial'), '35ed8489a147e0b42a15c21b5d4f0e8940de6f73fb326e9d6dea91b4d0b953cc', (), ('CreateModel', 'AlterUniqueTogether')),
    (('contenttypes', '0002_remove_content_type_name'), '7d36494075750f0ed3c0f68d0cb1548eba59cc593f52f691f6cc37a043083766', (('contenttypes', '0001_initial'),), ('AlterModelOptions', 'AlterField', 'RunPython', 'RemoveField')),
    (('auth', '0001_initial'), '845cff319606332f49ef20ce165d1a17e522c426c5e56d7616133e9e4eaba5ef', (('contenttypes', '0001_initial'),), ('CreateModel', 'CreateModel', 'CreateModel')),
    (('auth', '0002_alter_permission_name_max_length'), 'feaf97e0e8f7d148bec3db9bab2349c5e15888117c1ff2829deff63ef9e16cff', (('auth', '0001_initial'),), ('AlterField',)),
    (('auth', '0003_alter_user_email_max_length'), '9d5657b4db9872dc26c2d634c2f5911a3d69ab1d8552af4c6d633bc4001dfabf', (('auth', '0002_alter_permission_name_max_length'),), ('AlterField',)),
    (('auth', '0004_alter_user_username_opts'), '9538db342c9a9bec4ca12b3137fb80772c4ea4afb861e8647a2962b1ea58344a', (('auth', '0003_alter_user_email_max_length'),), ('AlterField',)),
    (('auth', '0005_alter_user_last_login_null'), '79f60a35dc000fdd427bc05c85233ae5b9c4ada078ff0688fc9f78604bf7eaee', (('auth', '0004_alter_user_username_opts'),), ('AlterField',)),
    (('auth', '0006_require_contenttypes_0002'), '00cb16e3405f14b62dbeffa15c68c9030291e4ddd513d733648ba460d6c5e781', (('auth', '0005_alter_user_last_login_null'), ('contenttypes', '0002_remove_content_type_name')), ()),
    (('auth', '0007_alter_validators_add_error_messages'), '115db87dc327530fb5e1964ba3d03f9746492f90600406947be39f54f6cc042f', (('auth', '0006_require_contenttypes_0002'),), ('AlterField',)),
    (('auth', '0008_alter_user_username_max_length'), '02857f65f7d648147a5d12596b200a83e29145391d3f986ceb84b3b865a2c351', (('auth', '0007_alter_validators_add_error_messages'),), ('AlterField',)),
    (('auth', '0009_alter_user_last_name_max_length'), '19a89500e7f108a7397da9b1733181f92105f758663b3685b60f5c2da384d76e', (('auth', '0008_alter_user_username_max_length'),), ('AlterField',)),
    (('auth', '0010_alter_group_name_max_length'), '0963ed6498ac0b3a8430b6ca34c1b4a4b1d5f55b43d3db902f15a03ff74b14cd', (('auth', '0009_alter_user_last_name_max_length'),), ('AlterField',)),
    (('auth', '0011_update_proxy_permissions'), '85a5dde708dc4b6111e1bc71ce723ecfba7b1f8aedecfd130900ff7782765436', (('auth', '0010_alter_group_name_max_length'), ('contenttypes', '0002_remove_content_type_name')), ('RunPython',)),
    (('auth', '0012_alter_user_first_name_max_length'), '6cefbc9f80903763ff8492a537a22836ef69f2227e19d402509b8099d2baecb0', (('auth', '0011_update_proxy_permissions'),), ('AlterField',)),
    (('accounts', '0001_initial'), 'a83f80b0d6dbb9452b486fda78f370b2933a00150a5a7f03c5dbea34f786f892', (('auth', '0012_alter_user_first_name_max_length'),), ('CreateModel',)),
    (('organization', '0001_initial'), 'eca55894ff6367882999c15fbf1c09f3bd300ec6f8cb20c0684dab02c25c6ca0', (('accounts', '0001_initial'),), ('CreateModel', 'CreateModel', 'CreateModel', 'CreateModel', 'AddConstraint', 'AddConstraint', 'AddConstraint', 'AddConstraint', 'AddConstraint')),
    (('sessions', '0001_initial'), '2aa438e2393ee5135c4dda94bfde65fd49e8300f1c3f93bed25ae3a09f2f69b9', (), ('CreateModel',)),
)
REVIEWED_DDL = frozenset("""
CREATE TABLE `django_migrations` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `app` varchar(255) NOT NULL, `name` varchar(255) NOT NULL, `applied` datetime(6) NOT NULL)
CREATE TABLE `django_content_type` (`id` integer AUTO_INCREMENT NOT NULL PRIMARY KEY, `name` varchar(100) NOT NULL, `app_label` varchar(100) NOT NULL, `model` varchar(100) NOT NULL)
ALTER TABLE `django_content_type` ADD CONSTRAINT `django_content_type_app_label_model_76bd3d3b_uniq` UNIQUE (`app_label`, `model`)
ALTER TABLE `django_content_type` MODIFY `name` varchar(100) NULL
ALTER TABLE `django_content_type` DROP COLUMN `name`
CREATE TABLE `auth_permission` (`id` integer AUTO_INCREMENT NOT NULL PRIMARY KEY, `name` varchar(50) NOT NULL, `content_type_id` integer NOT NULL, `codename` varchar(100) NOT NULL)
CREATE TABLE `auth_group` (`id` integer AUTO_INCREMENT NOT NULL PRIMARY KEY, `name` varchar(80) NOT NULL UNIQUE)
CREATE TABLE `auth_group_permissions` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `group_id` integer NOT NULL, `permission_id` integer NOT NULL)
ALTER TABLE `auth_permission` ADD CONSTRAINT `auth_permission_content_type_id_codename_01ab375a_uniq` UNIQUE (`content_type_id`, `codename`)
ALTER TABLE `auth_permission` ADD CONSTRAINT `auth_permission_content_type_id_2f476e4b_fk_django_co` FOREIGN KEY (`content_type_id`) REFERENCES `django_content_type` (`id`)
ALTER TABLE `auth_group_permissions` ADD CONSTRAINT `auth_group_permissions_group_id_permission_id_0cd325b0_uniq` UNIQUE (`group_id`, `permission_id`)
ALTER TABLE `auth_group_permissions` ADD CONSTRAINT `auth_group_permissions_group_id_b120cbf9_fk_auth_group_id` FOREIGN KEY (`group_id`) REFERENCES `auth_group` (`id`)
ALTER TABLE `auth_group_permissions` ADD CONSTRAINT `auth_group_permissio_permission_id_84c5c92e_fk_auth_perm` FOREIGN KEY (`permission_id`) REFERENCES `auth_permission` (`id`)
ALTER TABLE `auth_permission` MODIFY `name` varchar(255) NOT NULL
ALTER TABLE `auth_group` MODIFY `name` varchar(150) NOT NULL
CREATE TABLE `accounts_user` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `password` varchar(128) NOT NULL, `last_login` datetime(6) NULL, `is_superuser` bool NOT NULL, `first_name` varchar(150) NOT NULL, `last_name` varchar(150) NOT NULL, `is_staff` bool NOT NULL, `is_active` bool NOT NULL, `date_joined` datetime(6) NOT NULL, `email` varchar(254) COLLATE `utf8mb4_0900_as_ci` NOT NULL UNIQUE, `role` varchar(20) NOT NULL, CONSTRAINT `accounts_user_valid_role` CHECK (CAST(HEX(`role`) AS BINARY) IN ('636974697A656E', '6F666669636572', '6669656C645F776F726B6572', '61646D696E6973747261746F72')), CONSTRAINT `accounts_user_superuser_requires_admin_staff` CHECK ((`is_superuser` = b'0' OR (`is_staff` = b'1' AND CAST(HEX(`role`) AS BINARY) = '61646D696E6973747261746F72'))))
CREATE TABLE `accounts_user_groups` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `user_id` bigint NOT NULL, `group_id` integer NOT NULL)
CREATE TABLE `accounts_user_user_permissions` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `user_id` bigint NOT NULL, `permission_id` integer NOT NULL)
ALTER TABLE `accounts_user_groups` ADD CONSTRAINT `accounts_user_groups_user_id_group_id_59c0b32f_uniq` UNIQUE (`user_id`, `group_id`)
ALTER TABLE `accounts_user_groups` ADD CONSTRAINT `accounts_user_groups_user_id_52b62117_fk_accounts_user_id` FOREIGN KEY (`user_id`) REFERENCES `accounts_user` (`id`)
ALTER TABLE `accounts_user_groups` ADD CONSTRAINT `accounts_user_groups_group_id_bd11a704_fk_auth_group_id` FOREIGN KEY (`group_id`) REFERENCES `auth_group` (`id`)
ALTER TABLE `accounts_user_user_permissions` ADD CONSTRAINT `accounts_user_user_permi_user_id_permission_id_2ab516c2_uniq` UNIQUE (`user_id`, `permission_id`)
ALTER TABLE `accounts_user_user_permissions` ADD CONSTRAINT `accounts_user_user_p_user_id_e4f0a161_fk_accounts_` FOREIGN KEY (`user_id`) REFERENCES `accounts_user` (`id`)
ALTER TABLE `accounts_user_user_permissions` ADD CONSTRAINT `accounts_user_user_p_permission_id_113bb443_fk_auth_perm` FOREIGN KEY (`permission_id`) REFERENCES `auth_permission` (`id`)
CREATE TABLE `organization_department` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `code` varchar(40) NOT NULL UNIQUE, `name` varchar(120) NOT NULL, `is_active` bool NOT NULL, `created_at` datetime(6) NOT NULL, `updated_at` datetime(6) NOT NULL, `description` longtext NOT NULL)
CREATE TABLE `organization_departmentmembership` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `created_at` datetime(6) NOT NULL, `department_id` bigint NOT NULL, `user_id` bigint NOT NULL)
CREATE TABLE `organization_membershipperiod` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `started_at` datetime(6) NOT NULL, `ended_at` datetime(6) NULL, `active_user_key` bigint GENERATED ALWAYS AS (CASE WHEN `ended_at` IS NULL THEN `user_id` ELSE NULL END) VIRTUAL, `membership_id` bigint NOT NULL, `user_id` bigint NOT NULL)
CREATE TABLE `organization_servicearea` (`id` bigint AUTO_INCREMENT NOT NULL PRIMARY KEY, `code` varchar(40) NOT NULL UNIQUE, `name` varchar(120) NOT NULL, `is_active` bool NOT NULL, `created_at` datetime(6) NOT NULL, `updated_at` datetime(6) NOT NULL, `area_type` varchar(8) NOT NULL, `parent_id` bigint NULL)
ALTER TABLE `organization_departmentmembership` ADD CONSTRAINT `organization_membership_user_department_unique` UNIQUE (`user_id`, `department_id`)
ALTER TABLE `organization_membershipperiod` ADD CONSTRAINT `organization_membershipperiod_one_active_per_user` UNIQUE (`active_user_key`)
ALTER TABLE `organization_membershipperiod` ADD CONSTRAINT `organization_membershipperiod_end_after_start` CHECK ((`ended_at` IS NULL OR `ended_at` >= (`started_at`)))
ALTER TABLE `organization_servicearea` ADD CONSTRAINT `organization_servicearea_valid_type` CHECK (CAST(HEX(`area_type`) AS BINARY) IN ('63697479', '7A6F6E65', '77617264'))
ALTER TABLE `organization_servicearea` ADD CONSTRAINT `organization_servicearea_parent_required_by_type` CHECK (((`area_type` = 'city' AND `parent_id` IS NULL) OR (`area_type` IN ('zone', 'ward') AND `parent_id` IS NOT NULL)))
ALTER TABLE `organization_departmentmembership` ADD CONSTRAINT `organization_departm_department_id_35b59a2f_fk_organizat` FOREIGN KEY (`department_id`) REFERENCES `organization_department` (`id`)
ALTER TABLE `organization_departmentmembership` ADD CONSTRAINT `organization_departm_user_id_54a80717_fk_accounts_` FOREIGN KEY (`user_id`) REFERENCES `accounts_user` (`id`)
ALTER TABLE `organization_membershipperiod` ADD CONSTRAINT `organization_members_membership_id_f9849c50_fk_organizat` FOREIGN KEY (`membership_id`) REFERENCES `organization_departmentmembership` (`id`)
ALTER TABLE `organization_membershipperiod` ADD CONSTRAINT `organization_members_user_id_3465c668_fk_accounts_` FOREIGN KEY (`user_id`) REFERENCES `accounts_user` (`id`)
ALTER TABLE `organization_servicearea` ADD CONSTRAINT `organization_service_parent_id_29ce5e9d_fk_organizat` FOREIGN KEY (`parent_id`) REFERENCES `organization_servicearea` (`id`)
CREATE TABLE `django_session` (`session_key` varchar(40) NOT NULL PRIMARY KEY, `session_data` longtext NOT NULL, `expire_date` datetime(6) NOT NULL)
CREATE INDEX `django_session_expire_date_a5c62663` ON `django_session` (`expire_date`)
""".strip().splitlines())

_ACCOUNT_DEFINITION = re.compile(
    r"CREATE\s+USER\s+(?P<user_quote>['`])urban_affairs_it(?P=user_quote)"
    r"@(?P<host_quote>['`])127\.0\.0\.1(?P=host_quote)\s+"
    r"IDENTIFIED\s+WITH\s+(?P<plugin_quote>['`])(?P<plugin>[a-z0-9_]+)(?P=plugin_quote)"
    r"\s+AS\s+(?:'<secret>'|<secret>)"
    r"(?:\s+REQUIRE NONE\s+PASSWORD EXPIRE DEFAULT\s+ACCOUNT UNLOCK"
    r"(?:\s+PASSWORD HISTORY DEFAULT)?(?:\s+PASSWORD REUSE INTERVAL DEFAULT)?"
    r"(?:\s+PASSWORD REQUIRE CURRENT DEFAULT)?)?"
)


def expected_authentication(account_ddl):
    if not account_ddl or len(account_ddl) != 1 or not isinstance(account_ddl[0], str):
        return False
    declaration = _ACCOUNT_DEFINITION.fullmatch(account_ddl[0].strip())
    return declaration is not None and declaration["plugin"] == "caching_sha2_password"


class IntegrationSafetyError(RuntimeError):
    pass


class UnconfirmedSessions(IntegrationSafetyError):
    pass


def require(condition, message):
    if not condition:
        raise IntegrationSafetyError(message)


def read_target(environment):
    require(environment.get("URBAN_AFFAIRS_MYSQL_IT") == "1", "Explicit MySQL integration opt-in is required.")
    require(environment.get("URBAN_AFFAIRS_MYSQL_IT_DATABASE") == SCHEMA, "The exact disposable schema is required.")
    supplied_uuid = environment.get("URBAN_AFFAIRS_MYSQL_IT_SERVER_UUID", "")
    try:
        canonical_uuid = str(UUID(supplied_uuid))
    except ValueError:
        raise IntegrationSafetyError("A valid administrator-supplied server UUID is required.") from None
    require(supplied_uuid.lower() == canonical_uuid, "Supply the server UUID in hyphenated form.")
    return canonical_uuid


@dataclass(frozen=True)
class Configuration:
    server_uuid: str
    password: str = field(repr=False)


_configuration = None


def configure(environment, prompt):
    global _configuration
    server_uuid = read_target(environment)
    password = environment.pop(PASSWORD_ENV, None)
    if password is None:
        password = prompt()
    require(bool(password and password.strip()), "The dedicated integration account password is required.")
    _configuration = Configuration(server_uuid, password)


def configuration():
    require(_configuration is not None, "Use run_mysql_integration.py to initialize integration settings.")
    return _configuration


def attest(raw_connection, server_uuid):
    """Run fixed metadata queries before returning a physical connection to Django."""
    with raw_connection.cursor() as cursor:
        cursor.execute(
            """SELECT DATABASE(), CURRENT_USER(), VERSION(), @@port, @@server_uuid,
                      CURRENT_ROLE(), @@default_storage_engine, @@foreign_key_checks,
                      @@GLOBAL.partial_revokes, CONNECTION_ID(), DEFAULT_COLLATION_NAME
               FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = DATABASE()"""
        )
        row = cursor.fetchone()
        require(row is not None and len(row) == 11, "MySQL attestation failed: target schema metadata is missing.")
        expected = (SCHEMA, IDENTITY, VERSION, PORT, server_uuid, "NONE", "InnoDB", 1)
        for position, label in enumerate(
            ("schema", "account", "version", "port", "server UUID", "active role", "engine", "foreign-key checks")
        ):
            require(row[position] == expected[position], f"MySQL attestation failed: {label}.")
        require(row[10] == COLLATION and isinstance(row[9], int), "MySQL attestation failed: collation or connection ID.")

        cursor.execute("SHOW GRANTS FOR CURRENT_USER()")
        grants = {grant for (grant,) in cursor.fetchall()}
        grantee = "`urban_affairs_it`@`127.0.0.1`"
        scope = SCHEMA if row[8] else SCHEMA.replace("_", r"\_")
        usage = f"GRANT USAGE ON *.* TO {grantee}"
        prefix, suffix = "GRANT ", f" ON `{scope}`.* TO {grantee}"
        scoped = [grant for grant in grants if grant.startswith(prefix) and grant.endswith(suffix)]
        require(
            len(scoped) == 1 and grants == {usage, scoped[0]}
            and set(scoped[0][len(prefix):-len(suffix)].split(", ")) == PRIVILEGES,
            "MySQL attestation failed: dedicated account grants.",
        )
        cursor.execute("SHOW CREATE USER CURRENT_USER()")
        account_ddl = cursor.fetchone()
        require(
            expected_authentication(account_ddl),
            "MySQL attestation failed: authentication plugin.",
        )
        cursor.execute("SET SESSION innodb_lock_wait_timeout = 8")
        cursor.execute("SET SESSION sql_auto_is_null = 0")
    return row[9]
