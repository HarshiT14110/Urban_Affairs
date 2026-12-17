# Render application and Azure MySQL production preparation

This configuration targets the existing root Dockerfile on Render and Azure
Database for MySQL Flexible Server 8.4. The approved database is `urban_affairs`
at `urban-affairs-db.mysql.database.azure.com:3306`, accessed by `urban_app`.
These identifiers are not credentials. No password, API key, private key or CA
certificate is included. Publishing, deployment and Azure migrations require
separate approval. The existing local development database is never a target.

## Image and runtime

Build from the repository root with `docker build -t urban-affairs:local-production .`.
The Dockerfile builds the unmodified React/Vite app in a Node 24 stage, installs
backend dependencies in a Python 3.12 build stage and copies only the runtime
environment, backend and frontend build into the final image. Native build tools
are excluded from the runtime. The Debian MariaDB client library is the native
MySQL protocol client used by mysqlclient; the database server remains MySQL.
The container runs as UID 10001 with supplementary group 1000 so it can read Render's runtime
secret files without running as root. No secret files are copied into the image.

The default command is `python start_production.py`. It runs the optional,
explicitly enabled first-Administrator bootstrap, then replaces itself with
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

Configure these in Render Environment; use **Save only** while deployment is
not yet approved. Do not paste secrets into chat, commands, source files or logs.

| Variable | Value/source |
| --- | --- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.production` (also set by Docker) |
| `DJANGO_SECRET_KEY` | Strong, stable private production value, at least 50 characters |
| `DJANGO_ALLOWED_HOSTS` | Actual Render service hostname, without scheme or path |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://` followed by that exact hostname |
| `MYSQL_HOST` | `urban-affairs-db.mysql.database.azure.com` |
| `MYSQL_PORT` | `3306` |
| `MYSQL_DATABASE` | `urban_affairs` |
| `MYSQL_USER` | `urban_app` |
| `MYSQL_PASSWORD` | Existing application password, entered privately in Render |
| `MYSQL_SSL_CA` | `/etc/secrets/azure-mysql-ca.pem` |
| `BREVO_API_KEY` | Private Brevo transactional API key |
| `DJANGO_DEFAULT_FROM_EMAIL` | Actual verified Brevo sender email address |

For example, if the assigned hostname is `YOUR-RENDER-SERVICE.onrender.com`, use
that hostname and `https://YOUR-RENDER-SERVICE.onrender.com` for the host/origin
settings; replace the placeholder with the actual assigned name. Add any approved
custom domain to both comma-separated lists. No wildcard hosts or HTTP origins.
Render supplies `PORT` (normally 10000); Gunicorn already reads it and binds to
`0.0.0.0`. Its local fallback of 3000 and Docker EXPOSE do not override Render PORT.

Leave `DATABASE_URL` unset when using the fields above. The existing alternative
MySQL URL form remains supported, but cannot be mixed with connection fields;
it also requires `MYSQL_SSL_CA`. Use the dedicated application account, not
`urbanadmin` or root, for normal runtime access. mysqlclient 2.3.2 is retained;
the Linux image uses the MariaDB Connector/C protocol library with MySQL 8.4.
The actual Linux TLS/authentication connection still requires live verification.

### Azure CA bundle supplied at runtime

1. Obtain the current trusted root certificates from Microsoft's Azure MySQL TLS
   documentation. It currently specifies DigiCert Global Root G2 and Microsoft
   RSA Root Certificate Authority 2017. Follow the current rotation guidance;
   combine the PEM certificates into one CA bundle, without private keys.
2. Add a Render **Secret File** named `azure-mysql-ca.pem` with those PEM contents.
   It is mounted at `/etc/secrets/azure-mysql-ca.pem` at runtime. Public CA
   certificates are not passwords; using a mounted file avoids committing or
   embedding deployment-specific trust material. Do not create a repository copy.
3. Set `MYSQL_SSL_CA` to that exact absolute path. For separately approved local
   diagnostics, use the actual local bundle path instead of the Linux mount path.
4. Startup validates that the bundle can be read and parsed. Missing, unreadable
   or invalid bundles fail closed. Every production database connection uses
   `ssl_mode=VERIFY_IDENTITY`, validating both the CA chain and Azure hostname.
   Do not substitute an IP address, disable TLS or downgrade to REQUIRED alone.
5. Azure must allow the Render service's published outbound IP ranges and the
   owner's Workbench client IP. This is a dashboard prerequisite, not an action
   performed by application startup. Never open the firewall to every address.

The root `.dockerignore` already excludes CA/key files and all root-level files
except the application build inputs. No certificate downloads or secrets are
needed during Docker build. Render can expose environment values as build args;
the Dockerfile must continue to declare no secret ARGs or references to them.

References: [Azure TLS and CA guidance](https://learn.microsoft.com/en-us/azure/mysql/security/security-tls-how-to-connect),
[Render runtime secret files](https://render.com/docs/docker-secrets), and
[Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses).

### Verified local prerequisites — 13 December 2026

Docker Desktop was stopped, with its WSL2 `docker-desktop` distribution stopped.
Starting the existing application with `docker desktop start --detach` restored
the Linux engine (28.4.0); no Windows or Docker settings were changed.
`docker build --progress=plain --tag urban-affairs:local-production-azure .`
completed successfully. The image ID is
`sha256:d5a04dbb1c8f1a8c1831c0e56f53bc63f9ab6445278a1eb36d554ca9fe1a1707`.
The build reused the existing frontend/dependency layers. It did not apply
migrations or connect to Azure. The image retains the migration-free Gunicorn CMD.

The two current Azure roots were downloaded over verified HTTPS from the vendor
URLs linked by Microsoft. Subject/issuer, validity and published fingerprints
were checked. DigiCert's published SHA-256 and Microsoft's published SHA-1
matched the downloaded certificates. SHA-256 values below are DER fingerprints:

| Root | Validity (UTC) | SHA-256 |
| --- | --- | --- |
| DigiCert Global Root G2 | 1 August 2013 – 15 January 2038 | `cb3ccbb76031e5e0138f8dd39a23f9de47ffc35e43c1144cea27d46a5ab1cb5f` |
| Microsoft RSA Root Certificate Authority 2017 | 18 December 2019 – 18 July 2042 | `c741f70f4b2a8d88bf2e71c14122ef53ef10eba0cfa5e64cfa20f418853073e0` |

A disposable `--network none --read-only` container, limited to 256 MiB, verified
that UID 10001 has group 1000, can read the mounted bundle and can parse both
roots. OpenSSL `verify -check_ss_sig` succeeded for both. The Linux native client
reported 3.3.20. This was a CA/import check, not an application memory measurement
or an Azure connection test. The container was automatically removed.
CA files remain outside the repository; upload the combined PEM contents as the
Render Secret File described above. Do not pin an intermediate or leaf certificate.

Identity references: [DigiCert root repository](https://knowledge.digicert.com/general-information/digicert-trusted-root-authority-certificates),
[Microsoft PKI repository](https://www.microsoft.com/pkiops/docs/repository.htm).

### Render setup and Azure network checklist — approval required

1. Confirm the Render service hostname and region. Choose a region near the
   actual Azure server location; do not assume its location from its hostname.
   No service-specific outbound IP ranges have yet been verified.
2. Use a **Web Service**, **Docker** runtime and **Free** instance plan. Use the
   repository root as build context/root directory and `./Dockerfile` as the
   Dockerfile path. Preserve the existing CMD, one worker and dynamic PORT.
   Keep auto-deploys disabled and set no pre-deploy command. Creating the service
   can initiate its first deployment: do not submit creation without approval.
3. Configure the environment table and Secret File above. Use Save only where
   offered. Keep health-check path `/`; it serves the React entry without a DB
   query. The build needs no database credentials, CA mount or migration step.
4. When a service exists, open **Connect → Outbound** and copy every listed CIDR.
   These are shared regional egress ranges, not dedicated IPs, and apply to Free
   web services. Do not copy example ranges from documentation or the service's
   inbound DNS address. Recheck the ranges before changing firewall rules.
5. Under separately approved Azure networking changes, allow each actual egress
   range using its inclusive start/end IPv4 addresses, and allow the PC's current
   public IPv4 separately for Workbench/local controlled migration access. Keep
   TLS enforced and use the Azure FQDN. Do not allow all internet IPs or enable
   broad Azure-service access as a substitute for the Render rules.
6. With separate approval, verify the real TLS connection and selected database,
   account, grants, collation and packet limit. Review the exact migration plan
   before approving execution. Then deploy deliberately and verify HTTPS, CSRF,
   email delivery, evidence persistence and all four portals.

Free web services sleep after 15 idle minutes and have no shell/one-off jobs.
Plan the separately approved migrations from the authorized local workstation;
never put them in normal startup. No cloud settings or firewall rules were
changed during local prerequisite verification.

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

The actual provisioned Azure storage allowance includes evidence, published
copies, tables and indexes. Individual files can reach 5 MiB, with 20 photos per
work stage, so use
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
Mount a test-only valid CA bundle read-only and set MYSQL_SSL_CA to its container
path even for a database-free startup test. Use `--network none` to guarantee no
database or email connection:

```powershell
docker run --rm --name urban-affairs-memory --network none --memory=256m --memory-swap=256m --mount "type=bind,source=<absolute-public-ca-bundle-path>,target=/etc/secrets/azure-mysql-ca.pem,readonly" --env-file <untracked-local-test-file> urban-affairs:local-production
docker stats --no-stream urban-affairs-memory
```

Replace both local path placeholders. With networking disabled, HTTP checks must
run inside the container through a separately reviewed `docker exec` command;
there is no externally reachable test port.
The command is a local diagnostic, not a provider deployment command.

HTTPS redirect is intentional. For a loopback-only diagnostic, simulate the
trusted ingress using X-Forwarded-Proto: https and the configured test Host.
Do not expose such a test container publicly. Record idle/peak memory and OOM
events. Startup alone is insufficient: later authorized testing must exercise
uploads/downloads, published photos, analytics and a few simultaneous requests
against an isolated MySQL database. No fit within 256 MB is claimed until measured.

## Controlled migration procedure — future approval required

1. With separate approval, publish the reviewed files and create the Render Docker
   service from the repository root (`Dockerfile` path `./Dockerfile`). Service
   creation can trigger the first deployment, so do not create it prematurely.
   Keep automatic deploys disabled until configuration and migrations are ready.
   Leave Docker Command unset to retain the image CMD, or use exactly
   `python start_production.py`. A direct Gunicorn override bypasses bootstrap.
   Do not configure a pre-deploy migration command. Use the exact
   HarshiT14110/Urban_Affairs repository rather than inferring the local origin.
2. Configure the Azure CA file and runtime environment. Confirm the effective
   database, authenticated account, MySQL version, collation and empty target
   schema using read-only queries. Do not use urban_affairs_dev or urban_affairs_test.
3. Render Free has no shell/one-off jobs. Plan controlled migration execution from
   an authorized local workstation, using the existing virtual environment,
   production settings, verified Azure TLS and separately approved migration
   privileges. Do not automatically change accounts or grants. Keep passwords in
   the process environment through masked input; never use command arguments.
   Review this procedure before connecting. Never put migrations in startup/build.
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

The migration-preparation steps above describe the original release procedure.
The separately approved Azure execution on 17 December 2026 completed all 21
migrations and verified 41 tables. The bootstrap below adds no schema changes.
Email delivery, authenticated portal workflows and upload acceptance still need
live verification with authorized accounts and configured operating records.

## Temporary first-Administrator bootstrap on Render Free

This is a deliberate Django **superuser** with application role `administrator`,
`is_active=True`, `is_staff=True`, and `is_superuser=True`, created through the
existing `User.objects.create_superuser()` manager. It does not add a fifth role.
It is more privileged than an ordinary application Administrator; existing staff
APIs intentionally refuse to modify Django privilege-bearing accounts.

The command validates and normalizes the email, applies Django's configured
password validators and hashes the password. It never prints the email, password
or hash. It refuses an existing email without promoting, activating or resetting
that account, and refuses creation if any Administrator or superuser already
exists, including an inactive Administrator. No migrations or business records
are created. A bounded, database-specific MySQL advisory lock serializes competing
bootstrap processes, with an atomic account insert. SQLite support is restricted
to the isolated in-memory tests; its tests do not prove MySQL concurrency.

1. **Review first.** Publish the reviewed bootstrap changes only after approval.
   Use the existing `Urban_Affairs` Render service and Azure database; do not create
   another service/database. Leave Docker Command empty so the image's
   `python start_production.py` runs. Preserve auto-deploy **Off**, the existing
   database/TLS/environment configuration, and the normal Gunicorn settings.
2. Open the existing service's **Environment → Edit** page and add exactly:

   | Name | Value |
   | --- | --- |
   | `BOOTSTRAP_ADMIN_ENABLED` | `true` (exact lowercase spelling) |
   | `BOOTSTRAP_ADMIN_EMAIL` | The owner's chosen real Administrator email |
   | `BOOTSTRAP_ADMIN_PASSWORD` | A strong unique password entered directly into Render |

   Store the password in the owner's password manager. Never paste it into chat,
   a command argument, Git, build arguments, documentation, or a project file.
   Choose **Save only**. Do not reuse the database password.
3. Under **Manual Deploy → Deploy latest commit**, deploy the approved bootstrap
   commit on `main`. The startup wrapper runs `bootstrap_admin` before Gunicorn
   only when the flag is exactly `true`. Wait for the log message
   `Administrator bootstrap created one active Administrator superuser.` and a
   healthy/live deployment. Bootstrap credentials are removed from the process
   environment before Gunicorn is executed. The normal startup never migrates.
4. Verify through `https://urban-affairs.onrender.com/login`: sign in using the
   chosen email/password, confirm the Administrator dashboard opens, and confirm
   the authenticated `/api/v1/auth/me/` response reports `role: administrator`.
   Do not share session cookies or credentials. This bootstrap does not send
   email or demonstrate Brevo delivery.
5. **Immediately remove all three bootstrap variables** from Render Environment.
   Use **Save only**, then manually deploy the same approved commit with the
   variables absent. Verify the site and Administrator login still work. Keep
   the account; do not delete or reset it. Removing the variables and deploying
   ensures later restarts do not run bootstrap and no bootstrap password remains
   in the current service environment. Render may retain historical deployment
   configuration; do not roll back to a bootstrap-enabled deployment. This does
   not claim to erase provider history. No source rollback is needed: the command
   is inert with the flag absent. Its code can be removed in a later reviewed
   change if desired.
6. **Failure handling:** a refusal or unexpected error stops the new instance
   before Gunicorn starts. Render may continue serving the previous deployment;
   that does not mean provisioning succeeded. Do not repeatedly redeploy with
   the flag enabled. If an account already exists, no overwrite occurs. Inspect
   its state with authorized read-only access, remove all bootstrap variables,
   and redeploy normally. A rerun after successful creation intentionally refuses
   instead of resetting credentials. Never delete an existing account to retry.

No bootstrap HTTP endpoint is exposed. Other registration, email verification,
password-reset, membership and portal workflows are unchanged. If the schema is
missing, credentials are invalid or the MySQL advisory lock cannot be obtained,
startup fails; the wrapper does not create tables, apply migrations or change
grants to work around the failure.
