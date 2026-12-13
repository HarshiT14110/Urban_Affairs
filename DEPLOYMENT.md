# Local production preparation

This configuration targets one EthioDeploy Free web service with its private
MySQL 8.4 addon. Account creation, GitHub authorization, database provisioning and
deployment require a later instruction. The existing development database is
never a deployment target. No production credentials are included.

## Image and runtime

Build from the repository root with `docker build -t urban-affairs:local-production .`.
The Dockerfile builds the unmodified React/Vite app in a Node 24 stage, installs
backend dependencies in a Python 3.12 build stage and copies only the runtime
environment, backend and frontend build into the final image. Native build tools
are excluded from the runtime. The Debian MariaDB client library is the native
MySQL protocol client used by mysqlclient; the database server remains MySQL.
The container runs as UID 10001.

The default command is
`gunicorn --config gunicorn.conf.py config.production_wsgi:application`.
It starts exactly one synchronous worker on `0.0.0.0:$PORT` (default 3000).
Worker recycling bounds accumulated process growth; it is not a hard memory cap.
No command in the Dockerfile or Gunicorn configuration applies migrations.

WhiteNoise runs inside Django's middleware chain immediately after
SecurityMiddleware and serves only the compiled frontend directory. HTTPS
redirection, HSTS and content-type protection therefore apply to static assets
as well as SPA/API responses. Static responses explicitly retain framing
protection, and exact host validation applies before serving files. All HTML
entry documents use no-cache so browsers revalidate after deployment. Django handles all
`/api/` requests, including unknown API paths. Frontend GET/HEAD routes fall back
to index.html, while missing asset paths return 404. Frontend route guards and
backend authorization retain their existing responsibilities. No Node process
runs in the final image. Session-scoped API responses retain no-store controls.

## Runtime environment

Use `backend/.env.production.example` as a list of names. It is documentation,
not an automatically loaded configuration file. Set real secrets only through
the provider's runtime-only secret store, or an untracked local file for a local
container test. Never bake credentials into build arguments or image layers.

Required values are `DJANGO_SECRET_KEY` (strong, stable, at least 50 characters),
`DJANGO_ALLOWED_HOSTS` (exact hostnames), `DJANGO_CSRF_TRUSTED_ORIGINS` (matching
HTTPS origins), `BREVO_API_KEY` and `DJANGO_DEFAULT_FROM_EMAIL` (verified sender).
The private addon supplies `DATABASE_URL` using the mysql scheme. Production
settings decode it without displaying it. Alternatively supply MYSQL_DATABASE,
MYSQL_USER, MYSQL_PASSWORD, MYSQL_HOST and optional MYSQL_PORT. Do not mix the two
forms. Use a dedicated runtime database account, not root. If the provider only
provisions a root account, request an approved dedicated-account procedure first.
The optional MYSQL_SSL_CA is a CA file path and enables VERIFY_IDENTITY TLS.
Confirm whether certificate-verified TLS is available/required on the private
addon network before enabling it. Never disable certificate verification to
work around a connection failure.

Production settings import base settings, not local settings. They require
secure cookies, HTTPS and exact hosts/origins. The platform must strip/overwrite
untrusted X-Forwarded-Proto values before requests reach the container, because
Django trusts that header for HTTPS detection. Validate this during hosting
preflight. HSTS starts at one hour, without includeSubDomains or preload.
Forwarded-header trust remains unverified until the provider ingress is checked.
Local tests simulate that header; they do not prove the hosting proxy strips
client-supplied values or prevents direct container access.

Brevo uses its fixed HTTPS endpoint through the Python standard library. Existing
send_mail calls, tokens and on-commit delivery are unchanged. Provider failures
are sanitized OSErrors so existing account-email failure handling remains in
effect. There is no automatic delivery retry, which could duplicate email after
an uncertain network result. Verify the sender and deliver real registration,
reset and invitation messages before claiming delivery works.

## Private evidence and storage

Original evidence and explicitly published resolution-photo copies remain in
their existing database BinaryFields, behind the existing authorized endpoints.
WhiteNoise never serves database contents or backend directories. No public
media route or filesystem upload storage is added.

The 512 MB database allowance includes evidence, published copies, tables and
indexes. Individual files can reach 5 MiB, with 20 photos per work stage, so use
a deliberately small demonstration dataset and monitor quota. Do not remove
history/evidence or change upload rules as a storage workaround. Verify database
packet limits, backup retention, restore and persistence on redeploy separately.

## Offline verification

From backend, using the existing virtual environment:

```powershell
.\.venv\Scripts\python.exe -B manage.py test --settings=config.settings.test
.\.venv\Scripts\python.exe -B manage.py check --settings=config.settings.test
.\.venv\Scripts\python.exe -B manage.py makemigrations --check --dry-run --settings=config.settings.test
.\.venv\Scripts\python.exe -m pip check
```

From frontend:

```powershell
npm test -- --maxWorkers=1
npm run lint
npm run build
```

The original in-memory SQLite test guard and schema test runner are unchanged.
The default suite neither applies migrations nor tests MySQL concurrency.

## Local 256 MB measurement, when Docker is available

Supply only disposable test configuration through an untracked environment file.
Production startup and frontend routing can be measured without database queries.
Use `docker run --rm --name urban-affairs-memory --memory=256m --memory-swap=256m
--env-file <untracked-local-test-file> -p 127.0.0.1:8080:3000
urban-affairs:local-production` and `docker stats --no-stream urban-affairs-memory`.
The command is a local diagnostic, not a provider deployment command.

HTTPS redirect is intentional. For a loopback-only diagnostic, simulate the
trusted ingress using X-Forwarded-Proto: https and the configured test Host.
Do not expose such a test container publicly. Record idle/peak memory and OOM
events. Startup alone is insufficient: later authorized testing must exercise
uploads/downloads, published photos, analytics and a few simultaneous requests
against an isolated MySQL database. No fit within 256 MB is claimed until measured.

## Controlled migration procedure — future approval required

1. Create the provider project with first deployment skipped. Select the root
   Dockerfile builder and explicitly verify the Start Command. Do not accept the
   auto-detected Django command, which includes migrate. Use the exact new
   HarshiT14110/Urban_Affairs repository rather than inferring the local origin.
2. Configure private addon access and runtime-only secrets. Confirm the effective
   database, authenticated account, MySQL version, collation and empty target
   schema using read-only queries. Do not use urban_affairs_dev or urban_affairs_test.
3. Confirm the provider supports a controlled command inside the private network.
   The documented CLI does not establish a remote exec command. If unavailable,
   review an explicit one-time migration start command before proceeding. Never
   turn that workaround into normal startup or run it during image build.
4. With that separately approved access, run `python manage.py check --deploy
   --settings=config.settings.production`, inspect migration consistency and run
   `python manage.py migrate --plan --settings=config.settings.production`.
   Review the complete expected 21-migration plan and generated SQL. Inspect all
   collation, generated-column, unique/check and foreign-key requirements.
5. Obtain explicit approval of the target and plan before running
   `python manage.py migrate --settings=config.settings.production` with authorized
   schema privileges. The long-running application uses the runtime account.
6. If DDL fails, stop. MySQL DDL can commit partially. Retain the exact schema and
   migration history for review; do not retry, fake, reverse or drop objects.
7. Verify all migration records and actual constraints, indexes, foreign keys,
   generated expressions and InnoDB tables. Restore the normal migration-free
   start command if an explicitly approved one-time command was used.
8. Verify backup restoration and restart/redeploy persistence. Create the ordinary
   application Administrator and approved operating configuration only under
   separate authorization. Do not copy local/synthetic data automatically.
9. Test all four portals, secure sessions, CSRF and email delivery through HTTPS.

Existing migrations, email collation, application models and workflow services
are unchanged by local production preparation. Deployment, Linux native-library
installation, MySQL integration and memory suitability remain acceptance gates.
