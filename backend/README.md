# Urban Affairs — Django Backend

The backend exposes JSON APIs under `/api/v1/` using Django REST Framework and Django sessions. Local development uses the existing `urban_affairs_dev` database and runtime account through `config.settings.local`. Backend tests use `manage.py test` with the isolated in-memory SQLite runner.

## Session and email flows

Use the same origin for the API client and backend. First call `GET /api/v1/auth/csrf/` and retain its cookie. Send the returned `csrf_token` as the `X-CSRFToken` header on unsafe requests, including login and anonymous email flows. Fetch a fresh token after login because Django rotates the CSRF cookie. Keep the HttpOnly session cookie in the browser session. `remember_me: true` opts into the configured Django session lifetime. By default the cookie expires when the browser session ends.

| Method and path under `/api/v1/` | Input | Result |
|---|---|---|
| `GET auth/csrf/` | — | CSRF token and cookie |
| `POST auth/register/` | `email` | Generic 202. An eligible Citizen receives an email before setting a password. |
| `POST auth/verify-email/` | `uid`, `token`, `password` | Activates the Citizen and sets the initial password. Returns 204. |
| `POST auth/login/` | `email`, `password`, optional `remember_me` | Creates a session and returns the profile. Invalid credentials return 401. |
| `POST auth/logout/` | — | Ends the session. Returns 204. |
| `POST auth/password-reset/` | `email` | Generic 202. An eligible account receives reset instructions. |
| `POST auth/password-reset/confirm/` | `uid`, `token`, `password` | Sets the new password and invalidates existing authenticated sessions. Returns 204. |
| `POST auth/invitations/accept/` | `uid`, `token`, `password` | Activates invited staff and sets the initial password. Returns 204. |
| `GET` or `PATCH auth/me/` | For PATCH, `first_name` and/or `last_name` | Returns or updates the signed-in user's profile. |

Tokens expire after one hour. Emails provide the account ID, token, and matching API flow. Citizen registration uses `/register`. After submitting an email address, open `/register?step=verify`, enter the account ID and one-time token from the email, and set a password before logging in. Set `DJANGO_DEFAULT_FROM_EMAIL`, `DJANGO_EMAIL_HOST`, `DJANGO_EMAIL_PORT`, `DJANGO_EMAIL_HOST_USER`, `DJANGO_EMAIL_HOST_PASSWORD`, and `DJANGO_EMAIL_USE_TLS=1` as applicable to your SMTP service. Application responses do not contain tokens. Public email endpoints return a generic acknowledgement, and the backend logs delivery failure without the address or token. SMTP delivery runs after the transaction commits and can produce different response times. The configured rate limits use the direct peer IP and Django's default process-local cache. Public multi-worker deployment needs an agreed mail delivery and shared rate-limit setup.

## Staff management

All paths below require the Administrator application role.

| Method and path under `/api/v1/` | Input | Behavior |
|---|---|---|
| `GET staff/` | — | Paginated list of Officers, Field Workers, and Administrators. |
| `POST staff/invitations/` | `email`, staff `role` | Invites a new account or resends a pending invitation for the same role. |
| `POST staff/{id}/role/` | `role` | Uses the existing role-change service and preserves membership history. |
| `POST staff/{id}/deactivate/` | — | Closes the active membership and disables login, or revokes tokens for a pending invitation. |

The APIs prevent deactivation or demotion of the last active Administrator. Accounts with Django staff or superuser privileges are managed outside these APIs. The invitation flow does not convert an existing Citizen account into a staff account. Staff reactivation and existing-Citizen conversion require separate business rules.

## Organization

| Method and path under `/api/v1/` | Input or scope |
|---|---|
| `GET` or `POST departments/` | Administrators create with `code`, `name`, `jurisdiction`, and optional `description` or `is_active`. Citizens see active departments. Officers and Field Workers see their active department. Lists accept `?jurisdiction={id}`. |
| `GET` or `PATCH departments/{id}/` | Same read scope. Administrators may change `name`, `description`, and `is_active`, and assign a jurisdiction once to a legacy department. |
| `GET` or `POST service-areas/` | Citizens see active geography with active ancestors. Officers and Field Workers see geography for their active department's scope, including unscoped legacy geography for unscoped or absent memberships. Administrators see all records. Lists accept `?jurisdiction={id}`. Creation accepts `code`, `name`, `area_type`, and optional `parent`, `is_active`, and `jurisdiction`. A `custom` area requires `jurisdiction` and `kind`. |
| `GET` or `PATCH service-areas/{id}/` | Same read scope. Administrators may change `name`, `area_type`, `parent`, `kind`, and `is_active` through hierarchy validation, and assign a jurisdiction once to an unscoped area. |
| `GET memberships/` or `GET memberships/{id}/` | Administrators see all memberships. Officers see history for their current active department. Field Workers see their own history. |
| `POST memberships/activate/` | Administrator only. Accepts `user` and `department` IDs. Both must be active and the account must be an Officer or Field Worker. |
| `POST memberships/{id}/deactivate/` | Administrator only. Closes the current period and retains the relationship and history. |

Collections are paginated. Unauthorized requests return 403, out-of-scope records return 404, input errors return 400 with field details when available, and throttled requests return 429. Deactivating a department hides it from operational reads and blocks new activations. Existing periods can be closed explicitly by an Administrator. Membership periods and stable organization codes cannot be edited through the API.

## Grievance configuration and onboarding

An operating jurisdiction identifies a local authority within a locality and a State or Union Territory. Different authorities in one locality have separate scopes. An Administrator can use `GET` or `POST admin/grievance-config/{resource}/` and `GET` or `PATCH admin/grievance-config/{resource}/{id}/`. Resources are `regions`, `jurisdictions`, `service-area-types`, `service-area-parent-rules`, `categories`, `category-availability`, `routing-rules`, `duplicate-policies`, `sla-policies`, and `rejection-rules`. Configuration writes record the actor and prior/new values. Stable identifiers and relationship scopes cannot be reassigned on these resources.

Configure the approved region and local authority, then departments and service areas, then enabled categories and routing rules. A category with no jurisdiction is national. Each enabled category needs a jurisdiction-level record with `location_requirement` (`area`, `address`, or `coordinates`), an explicit `requires_evidence`, and optional `priority`. A local subcategory can have a national parent. Legacy City, Zone, and Ward records remain valid. Assign legacy areas to a jurisdiction from root to leaf. For configurable hierarchies, define root types at rank zero and explicit parent rules from a higher-ranked child type to a lower-ranked parent type.

Routing uses an exact jurisdiction, category and service-area mapping to one active department. Ambiguous and unavailable mappings enter the Administrator's unresolved queue. Attach SLA targets in minutes to the routing rule. Successful routing snapshots both original deadlines. Missing SLA configuration leaves both clocks stopped and flags the report for review. Duplicate matching is optional per jurisdiction and requires an explicit threshold, lookback, and service-area setting. It compares normalized words from titles and descriptions in the same jurisdiction and category. Suggestions contain an opaque reference, category and filing date. Routing proceeds while the Citizen decides. No operating area, catalogue, boundaries or business policy values are seeded by this milestone.

## Grievance API

Paths below are relative to `/api/v1/`. All use the session and CSRF rules above.

| Method and path | Input and scope |
|---|---|
| `GET geography/regions/`, `GET geography/jurisdictions/`, `GET jurisdictions/{id}/grievance-categories/` | Active directory. Staff operational reads follow their current department's jurisdiction. |
| `POST grievance-evidence/` | Citizen-owned multipart `file` upload. Accepts PNG, JPEG or PDF signatures up to 5 MiB. Returns an opaque reference. |
| `GET grievance-evidence/{reference}/` | Downloads an attachment for an authorized grievance reader. An unattached upload is accessible to its owner only. |
| `GET grievances/`, `GET grievances/{reference}/`, `GET grievances/{reference}/history/`, `GET grievances/{reference}/evidence/` | Citizen's own reports, Officer's current department and jurisdiction, or platform Administrator. Field Worker access requires the future assignment workflow. |
| `POST grievances/` | Citizen only. `jurisdiction`, `category`, `service_area`, `title`, `description`, optional `address`, latitude and longitude together, up to five `evidence_refs`, and optional UUID `submission_key` for safe request replay. |
| `GET grievances/{reference}/duplicate-suggestions/`, `POST grievances/{reference}/duplicate-decision/` | Owner only. Submit `action` of `continue` or `link`. A link requires a suggested `target` reference and leaves both reports and histories intact. |
| `GET officer/grievances/intake/`, `POST grievances/{reference}/intake-review/` | Responsible Officer's queue and review action. Review takes an empty JSON object. |
| `GET grievances/{reference}/rejection-options/`, `POST grievances/{reference}/intake-rejection/` | Responsible Officer only. Rejection requires an eligible `rejection_rule` ID and an `explanation`. |
| `GET admin/grievances/unresolved-routing/`, `GET admin/grievances/sla-review/`, `POST admin/grievances/{reference}/retry-routing/` | Administrator only. Retry takes an empty JSON object and is available while routing remains unresolved. |

Evidence is stored privately in the database and downloaded as an attachment. Signature checks identify supported file formats. Retention for abandoned uploads and production scanning policy still require operating decisions.

## Field Worker operations

Only a responsible Officer can offer or reassign field work. An outstanding offer reserves the grievance's slot and the worker's slot until a transition releases them. Offers do not expire automatically. The worker must accept before uploading a before photo and must upload that photo before starting. Decline and reassignment require a reason. Reassignment is allowed before work starts or after decline or interruption. An Officer must request correction before reassigning submitted work. Correction and reassignment retain the original submission, photos, and notes.

Completion requires a nonblank note and distinct before and after photos from the current attempt. Fieldwork photo uploads accept PNG and JPEG signatures up to 5 MiB, with at most 20 files per stage. Timestamps are generated on the server. Completion frees the active slot and leaves the grievance awaiting Officer verification. The original response and resolution SLA deadlines are preserved. Deactivating an account, changing its Field Worker role, or ending its authorizing department membership interrupts an open assignment and places the grievance in Officer triage.

| Method and path under `/api/v1/` | Input or scope |
|---|---|
| `GET officer/grievances/fieldwork/` | Responsible Officer's reviewed, offered, active, triage, and verification queue. |
| `GET officer/grievances/{ref}/eligible-field-workers/` | Available workers in the grievance's department and jurisdiction. Offer submission rechecks eligibility. |
| `GET grievances/{ref}/assignments/` | Responsible Officer or Administrator. Includes assignment attempts and completion snapshots. |
| `POST grievances/{ref}/assignments/` | Responsible Officer. Requires `worker_id`. |
| `POST grievances/{ref}/assignments/reassign/` | Responsible Officer. Requires `worker_id`, `expected_assignment`, and `reason`. |
| `POST grievances/{ref}/assignments/request-correction/` | Responsible Officer. Requires `expected_assignment` and `reason` for a submission awaiting verification. |
| `GET field-worker/assignments/` and `GET field-worker/assignments/{assignment}/` | Field Worker. Lists the worker's current assignments. The private work location and description are available after acceptance. |
| `POST field-worker/assignments/{assignment}/accept/`, `/decline/`, `/start/`, `/progress/`, `/submit/` | Current worker only. Supply `reason` to decline, `note` for progress, and `note`, `before_photos`, and `after_photos` to submit completion. Accept and start take an empty JSON object. |
| `GET` or `POST field-worker/assignments/{assignment}/evidence/` | Current worker only. Upload uses multipart `file` and `stage` (`before` or `after`). The private download path appends `{photo_ref}/`. |
| `GET notifications/` and `POST notifications/{id}/read/` | Recipient only, within the recipient's current access scope. The read action is idempotent and takes an empty JSON object. |

Stale Officer actions and slot conflicts return 409. Former assignees lose access to task details and downloads. Citizens see public start and submission milestones. Original fieldwork photos, progress notes, decline reasons, correction reasons, and reassignment reasons are staff-only. Notifications are persisted in-app with the associated event.

## Officer verification and Citizen resolution

The Officer reviews the exact completion, confirms that they checked the notes, reviewed the before and after evidence, and found that the work addresses the grievance. The Officer writes a Citizen-facing summary and optionally selects photos from that completion. Review the summary and visible image content for staff identity or other private information before approving. The backend stores separate display copies of selected photos and strips ancillary PNG metadata and JPEG application and comment segments. Original photos stay private. Files that cannot be prepared safely may be omitted from publication while the Officer still records the resolution.

Approval moves the case to `awaiting_citizen` and sends an in-app notification. The reporting Citizen's confirmation closes the case. Rejection requires a reason and returns it to the Officer fieldwork queue. There is no response deadline or automatic closure. Correction and reopening require the responsible Officer to choose a new assignment attempt explicitly. The same worker can receive it if eligible and available. Old photo references and identical earlier photo files cannot be reused. Submission, verification, Citizen response, and closure timestamps are available separately from the unchanged SLA snapshot.

| Method and path under `/api/v1/` | Input or scope |
|---|---|
| `GET grievances/{ref}/verification/` | Responsible Officer or Administrator. Returns the current completion, verification decision, and any response. |
| `POST grievances/{ref}/verification/approve/` | Responsible Officer. Requires `expected_completion`, `summary`, and `checklist` with `notes_reviewed`, `evidence_reviewed`, and `addresses_grievance` all true. Optional `photo_refs` are explicitly published from that completion. |
| `POST grievances/{ref}/assignments/request-correction/` | Responsible Officer. Requires a `reason` and `expected_completion`. The existing `expected_assignment` can identify its unique completion. An optional checklist records what was reviewed. |
| `GET grievances/{ref}/resolution/` | Reporting Citizen. Returns the verified summary, selected photo URLs, timestamps, response, and whether a decision is currently available. |
| `GET grievances/{ref}/resolution/{verification}/photos/{photo}/` | Reporting Citizen only. Returns a selected photo's private display copy. |
| `POST grievances/{ref}/resolution/confirm/` and `/reject/` | Reporting Citizen. Requires `expected_verification`. Rejection also requires a nonblank `reason`. |
| `GET admin/grievances/reopened-scope-review/` | Administrator queue for reopened cases whose handling department, jurisdiction, or region is inactive. |
| `GET` or `POST admin/grievances/{ref}/routing-transfers/` | Administrator only. POST requires `expected_resolution`, `target_jurisdiction`, `target_department`, and `reason`. Include `expected_transfer` if a prior transfer is current. |

An authorized transfer adds a routing revision. The grievance's original department, jurisdiction, service area, SLA snapshot and assignment history are retained. The receiving Officer's queue uses the new handling scope, with the latest assignment reference available as `fieldwork_anchor`. Previously scoped staff lose access. Requests replay the same decision for the current attempt without generating duplicate events or notifications. Stale or competing decisions return 409.
