URBAN AFFAIRS TEAM PROJECT GUIDE Simple working roadmap for all four
members

WHAT THIS DOCUMENT IS FOR This file explains what we are building, who
does what, how the frontend and backend will connect, and the order in
which the team should work. Keep this file in the main project folder,
next to frontend and backend.

============================================================ 1. PROJECT
OVERVIEW ============================================================

Project name: URBAN AFFAIRS

Urban Affairs is a civic grievance management website. Citizens can
report local problems such as potholes, garbage, water leakage and
broken streetlights. The responsible department reviews the report,
assigns work to staff and field workers, checks the submitted proof, and
closes the grievance after the required verification.

The project has three main technical parts:

1.  FRONTEND - React + JavaScript + Vite This is the website people see
    and use: pages, forms, buttons, dashboards and navigation.

2.  BACKEND - Django + Django REST Framework This handles login,
    permissions, business rules, saving data, assignments, status
    changes and responses to the frontend.

3.  DATABASE - MySQL or PostgreSQL (not decided yet) This permanently
    stores users, departments, grievances, assignments, evidence,
    notifications and other records.

The frontend is already developed as a working UI/demo. The backend and
database are not implemented yet.

IMPORTANT: A screen working in the current demo does not always mean
that its data is saved permanently. The current frontend uses
sample/mock data and local React state in several places. Real
persistence will happen after API integration.

============================================================ 2. CURRENT
PROJECT STATUS
============================================================

COMPLETED: [✓] React frontend created [✓] JavaScript/JSX migration
completed [✓] Public website and portal screens created [✓] Citizen,
Department Admin, Department Officer, Field Worker and Super Admin
interfaces created [✓] Main logo assets added [✓] Frontend lint checked
with zero errors (18 Fast Refresh warnings remain) [✓] Frontend
production build succeeded on the developer’s Windows machine [✓] Main
pages and portal logo display visually checked

NOT STARTED / TO DO: [ ] GitHub repository and team collaboration [ ]
Database selection and design [ ] ER diagram and data dictionary [ ]
Django backend setup [ ] API endpoints [ ] Real authentication and
permissions [ ] React-to-Django API integration [ ] End-to-end testing
with real database records [ ] Final deployment

Current local folder layout:

urban-affairs/ | |– README.txt <– THIS TEAM GUIDE | |– frontend/ <–
React frontend (already developed) | |– backend/ <– Currently only
README; Django will be created here | |– docs/ <– Optional folder for
API, database and workflow documents

============================================================ 3. THE FIVE
USER ROLES ============================================================

1.  CITIZEN
    -   Register and log in.
    -   Submit a grievance with details and photos.
    -   Track the grievance and its status.
    -   See notifications and updates.
    -   Confirm resolution or reopen a grievance, according to the
        agreed rules.
    -   Give feedback.
2.  DEPARTMENT ADMIN
    -   Review incoming grievances for their department/area.
    -   Correct or confirm category and priority.
    -   Approve or reject with a reason.
    -   Assign or reassign officers/field workers.
    -   Monitor deadlines and escalations.
3.  DEPARTMENT OFFICER
    -   View grievances assigned to them or their authorized department.
    -   Coordinate field work.
    -   Review submitted resolution evidence.
    -   Approve the evidence or request rework with a reason.
4.  FIELD WORKER
    -   View assigned tasks.
    -   Accept or decline a task according to project rules.
    -   Start work and add progress updates.
    -   Upload evidence/photos.
    -   Submit the resolution for verification.
5.  SUPER ADMIN
    -   Manage platform users and staff.
    -   Manage departments and service areas.
    -   Configure SLA/escalation settings.
    -   View platform analytics and audit logs.
    -   Manage agreed platform settings.

SECURITY RULE: Hiding a button in React is not security. Django must
check the logged-in user’s role and permissions on every protected API
request. A user must never be able to see or change another person’s
records just by changing a URL or request.

============================================================ 4. WHO DOES
WHAT - FOUR-PERSON TEAM
============================================================

MEMBER 1 - FRONTEND OWNER (YOU) Main responsibility: React frontend and
integration with Django.

Before backend APIs are ready: - Keep the current frontend stable. -
Explain the existing screens and workflows to the team. - Share the
frontend ZIP/source and this guide. - Help agree what data each page
needs. - Join API contract discussions. - Do not delete mock data or
rewrite Context files yet. - Do not create empty API files before
endpoint and authentication formats are agreed.

After backend APIs are ready: - Create the React API client and API
helper files. - Connect login/register to backend authentication. -
Replace mock data one feature at a time with real API data. - Connect
citizen grievance submission/list/detail. - Connect staff review and
assignment screens. - Connect field worker tasks, updates and evidence
uploads. - Connect officer verification and citizen closure/feedback. -
Connect notifications and Super Admin screens. - Handle loading, empty,
validation, permission and network-error states. - Test all roles and
preserve the existing UI.

MEMBER 2 - DATABASE DESIGNER Main responsibility: database planning and
schema.

Tasks: - Discuss database choice with the team. It is NOT decided yet. -
Recommend MySQL or PostgreSQL and explain why. - Draw an ER diagram
showing tables and relationships. - Prepare a data dictionary: table
name, field name, type, required/optional, key and description. -
Discuss the schema with the backend developer before finalizing it. -
Define primary keys, foreign keys, unique constraints and indexes. -
Prepare safe sample/seed data for development. - Coordinate database
changes with backend developer. - Explain how to create the database and
run migrations.

MEMBER 3 - DJANGO BACKEND DEVELOPER Main responsibility: Django project,
APIs and server-side logic.

Tasks: - Create Django project inside backend/. - Set up Django REST
Framework. - Configure the agreed database. - Create the custom user
model before the first migration. - Implement login, registration,
token/session handling and permissions. - Implement models, serializers,
views, services and URL routes. - Implement grievance creation, listing,
details and status transitions. - Implement review, assignment,
reassignment and worker task operations. - Implement resolution
submission, verification, rework and citizen closure. - Implement
notifications, SLA/escalation and audit logging as agreed. - Validate
all incoming data and uploaded files. - Write backend tests and provide
API examples to the frontend owner.

MEMBER 4 - WORKFLOW / INTEGRATION TESTING / BACKEND SUPPORT Main
responsibility: help ensure the whole system behaves correctly.

Tasks: - Work with the backend developer to understand the workflow and
business rules. - Help document valid grievance status transitions. -
Test APIs using Postman or an equivalent API client. - Check that each
role can access only the correct records and actions. - Test invalid
actions (for example, a worker trying to verify their own resolution). -
Test notifications, SLA calculations and escalation rules. - Prepare
test cases and demo accounts for all five roles. - Help investigate
integration bugs with the frontend owner. - Keep API documentation and
test results updated.

The exact split between Member 3 and Member 4 can be adjusted by the
team. They must coordinate rather than build separate, incompatible
backend systems.

============================================================ 5. HOW
FRONTEND, API, BACKEND AND DATABASE CONNECT
============================================================

FLOW:

Citizen / Staff / Field Worker / Admin | v REACT FRONTEND (pages and
forms) | | HTTP request (GET / POST / PATCH) v API ENDPOINT (Django REST
Framework) | v DJANGO BACKEND LOGIC (validation, permissions, workflow)
| v DATABASE (MySQL or PostgreSQL) | v DJANGO RESPONSE (JSON) | v REACT
FRONTEND (updates the screen)

Example: A citizen submits a pothole report. 1. React collects title,
category, description, address and photos. 2. React sends the data to a
Django API endpoint. 3. Django checks the user’s identity, permissions
and submitted data. 4. Django saves the grievance and its related
records in the database. 5. Django returns a response with the grievance
ID/reference and status. 6. React displays a success message and the new
grievance.

WHAT IS AN API? An API is the agreed communication interface between
React and Django.

Example proposed endpoint: POST /api/v1/grievances/

POST means create/submit information. GET means retrieve information.
PATCH means update selected information. DELETE means delete a record
when the permission and project rules allow it.

The backend developer IMPLEMENTS the API in Django. The frontend owner
CALLS the API from React. Both sides AGREE on the endpoint, fields,
authentication and response format before integration.

The frontend owner does not have to create Django APIs.

============================================================ 6. PROPOSED
DATABASE TABLES
============================================================

The database is not selected and these tables are a proposed starting
design. The database designer and backend developer must review and
adjust them before creating migrations.

1.  users Stores citizens and staff accounts. Suggested fields: id,
    email, password_hash, full_name, phone, role, is_active, created_at,
    updated_at. Email should be unique. Passwords must be hashed by
    Django; never store plain-text passwords.

2.  departments Stores departments such as Roads, Water, Sanitation and
    Streetlights. Suggested fields: id, name, code, description,
    head_user_id, is_active, created_at.

3.  service_areas Stores city/zone/ward/locality information. Suggested
    fields: id, city, zone, ward_code, ward_name, locality, is_active.
    The team must decide the exact meaning and level of a service area.

4.  department_service_areas Connects departments to the service areas
    they handle. Suggested fields: id, department_id, service_area_id.

5.  categories Stores grievance categories. Suggested fields: id, name,
    slug, description, default_department_id, is_active. Initial
    category slugs should match the frontend category data.

6.  grievances Main grievance/report record. Suggested fields: id,
    public_reference, citizen_id, title, description, category_id,
    service_area_id, city, locality, address, latitude, longitude,
    citizen_urgency, system_priority, status, department_id,
    duplicate_of_id, submitted_at, updated_at, closed_at.
    public_reference must be unique. Citizen urgency and system priority
    should be separate fields.

7.  grievance_attachments Photos and other files uploaded for a
    grievance. Suggested fields: id, grievance_id, uploaded_by,
    file_path, file_type, caption, created_at. Store the file in media
    storage and its path/metadata in the database.

8.  grievance_events History of grievance actions/status changes.
    Suggested fields: id, grievance_id, actor_id, event_type,
    from_status, to_status, note, metadata, created_at. Keep this as a
    history log; do not overwrite old events.

9.  assignments Officer/field-worker assignment history. Suggested
    fields: id, grievance_id, department_id, officer_id,
    field_worker_id, assigned_by, service_area_id, assigned_at,
    accepted_at, ended_at, notes, is_current. Reassignment should
    preserve the old assignment and create a new record.

10. field_task_updates Progress updates from field workers. Suggested
    fields: id, assignment_id, worker_id, update_type, note, created_at.

11. resolution_submissions Field worker’s submitted resolution.
    Suggested fields: id, assignment_id, submitted_by, work_performed,
    resolution_summary, materials_used, completion_date, remarks,
    submission_number, status, submitted_at. Each re-submission should
    create a new record so previous evidence is preserved.

12. resolution_submission_attachments Connects evidence files to a
    resolution submission. Suggested fields: id, submission_id,
    attachment_id, evidence_kind.

13. notifications Stores in-app notifications. Suggested fields: id,
    recipient_id, grievance_id, notification_type, message, is_read,
    created_at, read_at.

14. citizen_feedback Stores feedback after resolution. Suggested fields:
    id, grievance_id, citizen_id, rating, comment, created_at. Rating
    should be validated (for example 1 to 5).

15. sla_policies Stores service-level rules. Suggested fields: id,
    department_id, category_id, priority, response_hours,
    resolution_hours, is_active, effective_from.

16. escalation_rules Stores when and to whom an overdue grievance is
    escalated. Suggested fields: id, sla_policy_id, trigger_type,
    threshold_hours, target_role, is_active.

17. audit_logs Records sensitive administrative/workflow actions.
    Suggested fields: id, actor_id, action, entity_type, entity_id,
    before_data, after_data, created_at.

18. platform_settings Stores approved platform configuration. Suggested
    fields: id, setting_key, setting_value, updated_by, updated_at.

DATABASE RULES: - Use foreign keys for relationships. - Use unique
constraints for email, department code, category slug and public
reference. - Add indexes for frequently filtered fields such as status,
department, citizen and dates. - Use a custom Django user model from the
beginning. - Store timestamps consistently in UTC. - Do not delete
grievance history when a grievance is reassigned or reopened. - Never
store passwords in plain text. - The database designer and backend
developer must agree on field types and delete rules.

============================================================ 7.
GRIEVANCE WORKFLOW - PROPOSED
============================================================

Citizen submits grievance | v RECEIVED | v UNDER REVIEW | v DEPARTMENT
REVIEW /
/
REJECTED APPROVED | v ASSIGNED | v IN PROGRESS | v WORKER SUBMITS
EVIDENCE | v OFFICER VERIFICATION /
/
REWORK REQUIRED VERIFIED | | v v WORK RESUMES CITIZEN VERIFICATION /
/
REOPENED CLOSED | v FEEDBACK

This is a proposed workflow. The team must agree on the exact status
names, allowed transitions, rejection rules, rework loops, citizen
response window and closure policy before the backend developer
implements them.

Important: - A rejected report should have a reason. - Rework should
have officer remarks. - A re-submitted resolution should preserve
earlier submissions. - A citizen should only confirm/reopen their own
grievance. - A field worker must not approve their own resolution. - A
status should not be changed by an unrestricted generic update endpoint.

============================================================ 8. API
PLAN - WHAT BACKEND SHOULD PROVIDE
============================================================

Proposed local base URL: http://127.0.0.1:8000/api/v1/

AUTHENTICATION: POST /auth/register/ POST /auth/login/ POST
/auth/token/refresh/ POST /auth/logout/ GET /auth/me/ POST
/auth/password/forgot/ POST /auth/password/reset/

REFERENCE DATA: GET /categories/ GET /departments/ GET /service-areas/

GRIEVANCES: GET /grievances/ POST /grievances/ GET /grievances/{id}/
POST /grievances/{id}/review/ POST /grievances/{id}/assignments/ POST
/grievances/{id}/escalations/

ASSIGNMENTS / FIELD WORK: POST /assignments/{id}/reassign/ GET
/field-tasks/ POST /field-tasks/{id}/accept/ POST
/field-tasks/{id}/decline/ POST /field-tasks/{id}/start/ POST
/field-tasks/{id}/resume/ POST /field-tasks/{id}/updates/ POST
/field-tasks/{id}/resolution-submissions/

VERIFICATION / CITIZEN: POST /resolution-submissions/{id}/verify/ POST
/resolution-submissions/{id}/request-rework/ POST
/grievances/{id}/confirm-resolution/ POST /grievances/{id}/reopen/ POST
/grievances/{id}/feedback/

NOTIFICATIONS: GET /notifications/ PATCH /notifications/{id}/read/ POST
/notifications/read-all/

SUPER ADMIN: GET/POST/PATCH /admin/users/ GET/POST/PATCH
/admin/departments/ GET/POST/PATCH /admin/service-areas/ GET/PUT
/admin/sla-policies/ GET/PUT /admin/escalation-rules/ GET
/admin/audit-logs/ GET /admin/analytics/

These endpoint names are proposals, not existing APIs. Backend and
frontend developers must confirm the exact URLs, payloads and
permissions together. Use one consistent naming convention.

============================================================ 9. HOW TO
AGREE ON AN API
============================================================

For every API, write down: 1. Endpoint and HTTP method. 2. Who is
allowed to call it. 3. Required request fields and their data types. 4.
Optional request fields. 5. Successful response format. 6.
Validation/error response format. 7. What database records are created
or changed.

Example proposal:

Endpoint: POST /api/v1/grievances/

Who can call: Authenticated Citizen.

Request example: { “title”: “Pothole near main road”, “description”:
“Large pothole causing traffic problems”, “category”: “roads”, “city”:
“Example City”, “locality”: “Central Ward”, “address”: “Near main
market”, “citizen_urgency”: “high” }

Example response: { “id”: 101, “reference”: “UA-2026-000101”, “title”:
“Pothole near main road”, “status”: “received”, “category”: “roads”,
“submitted_at”: “2026-12-02T07:30:00Z” }

This is an example only. Final fields and response must match the actual
frontend form and database design.

Common HTTP methods: GET = read/retrieve POST = create or perform an
action PATCH = update selected fields PUT = replace/update a resource
DELETE = delete, only where project rules permit

Common responses: 200 = successful request 201 = record created 400 =
invalid input 401 = not logged in / invalid authentication 403 = logged
in but not allowed 404 = record not found 409 = conflicting/invalid
workflow state (if adopted) 500 = unexpected server error

============================================================ 10. GITHUB
SETUP - DO THIS NOW
============================================================

The repository has not been created yet.

1.  Open GitHub and sign in.
2.  Click New repository.
3.  Repository name: urban-affairs
4.  Set it to Private while developing.
5.  Do not initialize with an extra README if you already have local
    project files and this README.txt. If GitHub asks, choose the option
    that avoids conflicting initial files.
6.  Create the repository.
7.  Open repository Settings / Collaborators (or Manage access).
8.  Invite the other three members using their GitHub usernames or email
    addresses.
9.  Each member should accept the invitation.
10. Add the project folder structure and commit the initial files.

Suggested repository layout:

urban-affairs/ | |– README.txt |– frontend/ |– backend/ |– docs/ | |–
api-contract.md | |– database-design.md | |– workflow.md | |–
team-notes.md |– .gitignore

The current frontend folder should be uploaded as it is, with its
package.json and package-lock.json.

Do not upload: - node_modules/ - dist/ (generated build output; normally
do not commit) - .env files containing secrets - backend virtual
environment - pycache and .pyc files - real citizen data or private
uploaded evidence

Suggested root .gitignore entries:

node_modules/ dist/ .env .env. !.env.example venv/ .venv/ pycache/ .pyc
media/ .DS_Store

Keep frontend/package-lock.json in Git. It allows team members to
install consistent JavaScript dependencies.

BRANCH RULE: - main = stable working project. - Each member should work
on a separate feature branch. - Use Pull Requests to merge changes into
main. - Do not all edit and push the same files directly to main. -
Review and test changes before merging.

============================================================ 11. DJANGO
BACKEND SETUP - BACKEND TEAM
============================================================

Do not run this until the backend teammate is ready and the team has
agreed on the database.

Proposed setup from the backend/ folder on Windows CMD:

python -m venv venv venv

Install packages (final package list should be confirmed by backend
developer):

pip install django djangorestframework django-cors-headers
djangorestframework-simplejwt python-dotenv pillow

If MySQL is selected, install/configure the appropriate MySQL driver
(for example mysqlclient) and verify the system prerequisites. If
PostgreSQL is selected, use the appropriate PostgreSQL driver.

Create project:

django-admin startproject config .

The backend developer should: - Configure settings and environment
variables. - Configure the chosen database. - Create custom User model
before first migration. - Configure DRF, JWT and CORS. - Create Django
apps and models. - Run migrations. - Create a health-check endpoint. -
Implement APIs in small stages. - Write tests.

Do not copy database passwords or secret keys into source code or
GitHub. Use .env locally and commit only a safe .env.example.

============================================================ 12. YOUR
FRONTEND WORK - BEFORE AND AFTER APIs
============================================================

BEFORE BACKEND IS READY: - Do not redesign or rewrite the current
working frontend. - Do not delete mock data. - Do not remove Context
providers. - Do not create empty API files just for appearance. - Review
each form and page: what data does it need, submit, display or update? -
Share the exact request fields needed by each form with the backend
developer. - Help finalize API contract and role workflows. - Keep a
copy of the working frontend and commit it to GitHub.

AFTER THE FIRST APIs ARE READY: Create an API layer similar to:

frontend/src/api/ client.js auth.js grievances.js assignments.js
fieldTasks.js notifications.js admin.js

Purpose: client.js = common base URL, headers, token and error handling.
auth.js = login, registration, logout, current user. grievances.js =
list, detail, create and workflow actions. assignments.js = assignment
and reassignment. fieldTasks.js = worker task actions and progress.
notifications.js = notifications and read status. admin.js = users,
departments, areas, SLA and analytics.

Use the agreed base URL in a local environment file:

VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1

VITE_ variables are visible in browser code. Never put database
passwords, Django secret keys or private credentials in frontend
environment variables.

Use the existing TanStack Query dependency for server data/caching if
suitable. Keep temporary UI-only state separate from server state.

INTEGRATE IN THIS ORDER: 1. Login/register/current user. 2. Citizen
grievance create/list/detail. 3. Department Admin review/reject/assign.
4. Field Worker task accept/start/update/upload/submit. 5. Officer
verification/rework. 6. Citizen confirm/reopen/feedback. 7.
Notifications. 8. Super Admin management and analytics.

For every stage: - Connect one feature. - Test it with the backend. -
Check all relevant screens. - Run lint, tests and production build. -
Only then move to the next feature.

============================================================ 13. HOW TO
RUN BOTH SERVERS
============================================================

Frontend terminal:

cd urban-affairs/frontend npm install npm run dev

Frontend usually runs at: http://localhost:5173/

Backend terminal:

cd urban-affairs/backend activate the virtual environment python
manage.py runserver

Backend usually runs at: http://127.0.0.1:8000/

Both servers must be running for live integration.

Django must allow the frontend development origin through CORS. The
backend must also enforce authentication and permissions; CORS is not a
replacement for security.

============================================================ 14.
TESTING - KEEP THE WEBSITE WORKING
============================================================

FRONTEND CHECKS: Run from frontend/:

npm run lint npm test npm run build

The frontend owner has already run lint (zero errors; 18 Fast Refresh
warnings remain) and a successful production build on their Windows
machine. The team should keep checking these after changes.

BACKEND CHECKS: The backend developer should run Django system checks,
migration checks and automated API tests. Add tests for: -
Registration/login and invalid credentials. - Each role’s permitted and
forbidden actions. - Citizen cannot read another citizen’s grievance. -
Worker cannot access another worker’s task. - Worker cannot verify their
own resolution. - Invalid status transitions are rejected. -
Reassignment preserves assignment history. - Upload validation and
permissions. - Notification access. - SLA/escalation rules.

END-TO-END CHECKS: - Test all five roles. - Test browser refresh and
re-login. - Test empty lists and no results. - Test invalid form
fields. - Test server offline and network failure. - Test
expired/invalid token. - Test oversized or invalid photo. - Test
duplicate submission. - Test rejected and reopened grievances. - Test
field worker rework loop. - Test citizen confirmation and feedback.

NEVER integrate everything in one large change. Keep a known-good main
branch and work in small steps.

============================================================ 15.
COMPLETE PROJECT ROADMAP
============================================================

PHASE 1 - TEAM SETUP | |– Create private GitHub repository |– Invite all
three teammates |– Add root README.txt and .gitignore |– Upload current
frontend |– Agree member responsibilities v PHASE 2 - REQUIREMENTS AND
DATABASE DESIGN | |– Review this guide together |– Decide MySQL or
PostgreSQL |– Finalize roles and permissions |– Finalize grievance
status flow |– Database member creates ER diagram |– Backend member
reviews schema v PHASE 3 - BACKEND FOUNDATION | |– Create Django project
in backend/ |– Configure database and environment |– Create custom User
model |– Configure DRF, JWT and CORS |– Create initial migrations |– Add
health-check endpoint v PHASE 4 - API CONTRACT | |– Agree endpoint names
|– Agree request and response fields |– Agree error formats |– Agree
authentication and permissions |– Share API docs / Postman collection v
PHASE 5 - CORE BACKEND | |– Authentication |– Categories and reference
data |– Grievance create/list/detail |– Role permissions and tests v
PHASE 6 - FRONTEND INTEGRATION (YOUR WORK STARTS HERE) | |– Create React
API client |– Connect authentication |– Connect citizen grievance
screens |– Replace mock context operations gradually |– Keep UI design
and routes stable v PHASE 7 - STAFF AND FIELD WORK | |– Department
review and assignment |– Field worker task operations |– Progress
updates and evidence uploads |– Officer verification and rework v PHASE
8 - CITIZEN AND ADMIN FEATURES | |– Citizen confirm/reopen/feedback |–
Notifications |– Super Admin users/departments/areas |– SLA, escalation,
analytics and audit v PHASE 9 - COMPLETE TESTING | |– Test all roles and
workflows |– Test permissions and invalid actions |– Test uploads and
network failures |– Run frontend and backend tests |– Fix issues and
regression-test v PHASE 10 - FINAL DEMO / DEPLOYMENT | |– Prepare safe
demo accounts/data |– Prepare setup instructions |– Deploy frontend and
backend |– Configure production database and media storage |– Final
presentation and demonstration v PROJECT READY

============================================================ 16. WHAT
MUST BE AGREED BEFORE CODING
============================================================

The following are not yet decided. Do not assume them silently.

[ ] MySQL or PostgreSQL? [ ] Exact department names and categories? [ ]
What does service area mean: city, zone, ward or locality? [ ] Who can
approve/reject a grievance? [ ] Who assigns the officer and field
worker? [ ] Can a worker decline a task? What happens next? [ ] What
evidence is compulsory for resolution? [ ] Can a citizen reopen after
closure? Is there a time limit? [ ] What are the SLA response and
resolution periods? [ ] Are SLA deadlines based on working hours or
calendar hours? [ ] How are escalations triggered and who receives them?
[ ] Are notifications in-app only, or also email/SMS? [ ] Where will
uploaded images be stored? [ ] What analytics should Super Admin see?

The team should record final answers in docs/ before the backend
implementation is considered complete.

============================================================ 17. HOW TO
USE AI TO HELP BUILD THE PROJECT
============================================================

Every teammate can upload this README.txt and the relevant
source/document to ChatGPT or another AI coding assistant.

GENERAL AI INSTRUCTION:

“You are helping develop URBAN AFFAIRS, a civic grievance management
project. Read the attached team guide completely. Follow the agreed
project structure, roles, database design and API contract. Do not
invent endpoint names, fields, statuses or permissions. If something is
unclear, ask before coding. Work in small steps. For every change,
provide the exact file path, complete code, setup commands and tests. Do
not overwrite unrelated files. Preserve the existing frontend UI and
routes. Enforce all permissions in Django. Never put passwords or
secrets in Git.”

DATABASE MEMBER PROMPT:

“Act as a database designer. Read the Urban Affairs team guide. First
prepare an ER diagram and data dictionary for the proposed tables.
Explain each relationship, primary key, foreign key, index and
constraint. Highlight unclear requirements and ask questions before
finalizing. Coordinate model design with the Django backend developer.
Do not generate final migrations until the team approves the schema.”

BACKEND MEMBER PROMPT:

“Act as a Django REST Framework backend developer. Read the Urban
Affairs team guide. Build the backend inside backend/ only. Follow the
agreed API contract, roles and grievance lifecycle. Use a custom user
model before initial migrations. Implement serializers, permissions,
services, views, URLs, validation, uploads and tests in small steps.
Provide example requests/responses and a Postman collection. Do not
trust frontend role checks or client-supplied ownership/status.”

WORKFLOW / TESTING MEMBER PROMPT:

“Act as a QA and workflow engineer for Urban Affairs. Read the team
guide. Prepare a role-permission matrix, grievance state-transition test
cases, API test cases and end-to-end test plan. Test valid and invalid
actions for all five roles. Identify missing requirements and report
reproducible bugs with steps and expected/actual results. Do not change
the API contract without team approval.”

FRONTEND OWNER PROMPT (YOU):

“Act as a React JavaScript integration engineer. Read the Urban Affairs
team guide and inspect the existing frontend before changing code.
Preserve its design and route structure. Integrate only against the API
contract confirmed by the Django developer. Use the existing TanStack
Query dependency where appropriate. Replace mock data one feature at a
time. Keep demo data until each real API feature passes testing. Run npm
run lint, npm test and npm run build after each integration stage.”

============================================================ 18. FINAL
RULES FOR THE TEAM
============================================================

1.  Do not start coding database models before agreeing on the database
    and schema.
2.  Do not let backend and frontend independently invent API formats.
3.  Do not change the agreed status values without telling the team.
4.  Do not delete working frontend mock flows before their API
    replacement is tested.
5.  Do not store passwords in plain text or commit secrets.
6.  Do not trust frontend permissions; enforce them in Django.
7.  Do not merge untested changes into main.
8.  Do not build all features at once. Complete one workflow slice at a
    time.
9.  Keep API, database and workflow documentation updated.
10. Ask the team before making a breaking change.

THE MOST IMPORTANT THING: The frontend owner does not need to build
Django APIs. The backend developer builds them. The frontend owner
connects React to those APIs. The database designer defines the data
structure. The workflow/testing member verifies that all parts work
together.

Work as one team, agree on contracts first, and integrate in small
steps.
