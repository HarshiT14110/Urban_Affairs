from contextlib import contextmanager
from datetime import timedelta
from decimal import Decimal
from queue import Queue
from threading import Event, Thread
from unittest.mock import patch
from uuid import uuid4

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, OperationalError, connections, transaction
from django.db.backends.sqlite3.base import DatabaseWrapper as SQLiteDatabaseWrapper
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Role, User
from config.test_runner import compare_emails
from organization import models as org
from organization.services import activate_operational_membership, change_user_role, deactivate_membership

from . import models, services


class GrievanceFixtures:
    @classmethod
    def setUpTestData(cls):
        def account(name, role):
            return User.objects.create_user(f"{name}@example.test", role=role)

        cls.citizen = account("reporter", Role.CITIZEN)
        cls.neighbor = account("neighbor", Role.CITIZEN)
        cls.officer = account("officer", Role.OFFICER)
        cls.other_officer = account("other-officer", Role.OFFICER)
        cls.worker = account("worker", Role.FIELD_WORKER)
        cls.admin = account("admin", Role.ADMINISTRATOR)
        region = org.StateOrUnionTerritory.objects.create(code="synthetic-state", name="Synthetic State", kind="state")
        cls.jurisdiction = org.OperatingJurisdiction.objects.create(
            region=region, code="synthetic-municipality", name="Synthetic Municipality",
            locality_code="synthetic-city", authority_code="municipality",
        )
        cls.other_scope = org.OperatingJurisdiction.objects.create(
            region=region, code="synthetic-authority", name="Synthetic Authority",
            locality_code="synthetic-city", authority_code="authority",
        )
        cls.root = org.ServiceArea.objects.create(
            code="synthetic-city-root", name="City", area_type="city", jurisdiction=cls.jurisdiction,
        )
        cls.area = org.ServiceArea.objects.create(
            code="synthetic-ward", name="Ward", area_type="ward", parent=cls.root, jurisdiction=cls.jurisdiction,
        )
        cls.other_area = org.ServiceArea.objects.create(
            code="synthetic-authority-root", name="Authority area", area_type="city", jurisdiction=cls.other_scope,
        )
        cls.department = org.Department.objects.create(code="synthetic-main", name="Main", jurisdiction=cls.jurisdiction)
        cls.other_department = org.Department.objects.create(
            code="synthetic-other", name="Other", jurisdiction=cls.other_scope,
        )
        cls.membership = activate_operational_membership(cls.officer, cls.department)
        activate_operational_membership(cls.other_officer, cls.other_department)
        activate_operational_membership(cls.worker, cls.department)
        cls.category = models.GrievanceCategory.objects.create(code="synthetic-report", name="Synthetic report")
        cls.availability = models.CategoryAvailability.objects.create(
            jurisdiction=cls.jurisdiction, category=cls.category, location_requirement="area", requires_evidence=False,
        )
        models.CategoryAvailability.objects.create(
            jurisdiction=cls.other_scope, category=cls.category, location_requirement="area", requires_evidence=False,
        )

    def route(self, department=None, *, sla=True):
        rule = models.DepartmentRoutingRule.objects.create(
            jurisdiction=self.jurisdiction, category=self.category, service_area=self.area,
            department=department or self.department,
        )
        if sla:
            models.SLAPolicy.objects.create(routing_rule=rule, response_minutes=30, resolution_minutes=180)
        return rule


class GrievanceTests(GrievanceFixtures, TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(self.citizen)

    def url(self, path="grievances/"):
        return f"/api/v1/{path}"

    def payload(self, **changes):
        return dict(jurisdiction=self.jurisdiction.pk, service_area=self.area.pk, category=self.category.pk,
                    title="Water pooling beside steps", description="Heavy pooling beside the entrance steps") | changes

    def report(self, user=None, **changes):
        self.client.force_authenticate(user or self.citizen)
        response = self.client.post(self.url(), self.payload(**changes), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return response.data

    def action(self, report, path, data=None):
        endpoint = self.url(f"grievances/{report['reference']}/{path}")
        return self.client.get(endpoint) if data is None else self.client.post(endpoint, data, format="json")

    def enable_matching(self):
        return models.MatchPolicy.objects.create(jurisdiction=self.jurisdiction, threshold=Decimal("0.800"),
                                                 lookback_hours=48, same_service_area=True)

    def admin_config(self, resource, **fields):
        response = self.client.post(self.url(f"admin/grievance-config/{resource}/"), fields, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return response.data["id"]

    def test_session_required_and_citizen_only_submission(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url()).status_code, 403)
        for actor in (self.admin, self.officer, self.worker):
            self.client.force_authenticate(actor)
            self.assertEqual(self.client.post(self.url(), self.payload(), format="json").status_code, 403)

    def test_csrf_is_required_on_session_submission(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(self.citizen)
        self.assertEqual(self.client.post(self.url(), self.payload(), format="json").status_code, 403)
        token = self.client.get(self.url("auth/csrf/")).data["csrf_token"]
        self.assertEqual(self.client.post(self.url(), self.payload(), format="json", HTTP_X_CSRFTOKEN=token).status_code, 201)

    def test_routing_uses_exact_area_and_jurisdiction(self):
        self.route()
        self.assertEqual(self.report()["department"], self.department.pk)
        self.assertEqual(self.report(service_area=self.root.pk)["status"], "routing_unresolved")
        self.assertEqual(self.report(jurisdiction=self.other_scope.pk, service_area=self.other_area.pk)["status"],
                         "routing_unresolved")
        response = self.client.post(self.url(), self.payload(service_area=self.other_area.pk), format="json")
        self.assertEqual(response.status_code, 400)

    def test_unauthorized_details_history_evidence_and_actions(self):
        self.route()
        report = self.report()
        for actor, denied in ((self.neighbor, 404), (self.other_officer, 404), (self.worker, 403)):
            self.client.force_authenticate(actor)
            for path in ("", "history/", "evidence/"):
                self.assertEqual(self.action(report, path).status_code, denied)
        self.client.force_authenticate(self.other_officer)
        self.assertEqual(self.action(report, "intake-review/", {}).status_code, 404)
        self.assertEqual(self.client.get(self.url("officer/grievances/intake/")).data["count"], 0)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.action(report, "history/").status_code, 200)
        self.assertEqual(self.action(report, "intake-review/", {}).status_code, 403)

    def test_same_jurisdiction_different_active_department_is_isolated(self):
        self.route()
        report = self.report()
        department = org.Department.objects.create(code="synthetic-third", name="Third", jurisdiction=self.jurisdiction)
        deactivate_membership(self.membership)
        activate_operational_membership(self.officer, department)
        self.client.force_authenticate(self.officer)
        self.assertEqual(self.client.get(self.url()).data["count"], 0)
        self.assertEqual(self.action(report, "history/").status_code, 404)

    def test_routing_retry_starts_both_clocks_and_snapshots_values(self):
        report = self.report()
        self.assertIsNone(report["routed_at"])
        self.assertIsNone(report["sla"])
        self.assertEqual(self.client.get(self.url("admin/grievances/unresolved-routing/")).status_code, 403)
        self.route()
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get(self.url("admin/grievances/unresolved-routing/")).data["count"], 1)
        endpoint = self.url(f"admin/grievances/{report['reference']}/retry-routing/")
        response = self.client.post(endpoint, {}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        snapshot = models.GrievanceSLA.objects.get()
        self.assertEqual(snapshot.started_at, snapshot.grievance.routed_at)
        self.assertEqual(snapshot.response_due_at - snapshot.started_at, timedelta(minutes=30))
        self.assertEqual(snapshot.resolution_due_at - snapshot.started_at, timedelta(minutes=180))
        models.SLAPolicy.objects.update(response_minutes=60, resolution_minutes=200)
        snapshot.refresh_from_db()
        self.assertEqual((snapshot.response_minutes, snapshot.resolution_minutes), (30, 180))
        self.assertEqual(self.client.post(endpoint, {}, format="json").status_code, 400)

    def test_missing_sla_flags_review_without_starting_clocks(self):
        self.route(sla=False)
        report = self.report()
        self.assertTrue(report["sla_review_required"])
        self.assertIsNotNone(report["routed_at"])
        self.assertIsNone(report["sla"])
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get(self.url("admin/grievances/sla-review/")).data["count"], 1)

    def test_inactive_department_and_ambiguous_mappings_are_unresolved(self):
        self.route()
        replacement = org.Department.objects.create(code="synthetic-backup", name="Backup", jurisdiction=self.jurisdiction)
        self.route(replacement)
        ambiguous = self.report()
        self.assertEqual(ambiguous["status"], "routing_unresolved")
        self.assertEqual(models.GrievanceEvent.objects.last().details["reason"], "ambiguous_mapping")
        org.Department.objects.filter(pk__in=(replacement.pk, self.department.pk)).update(is_active=False)
        self.assertEqual(self.report()["status"], "routing_unresolved")

    def test_intake_rejection_is_state_specific_with_mandatory_reason(self):
        self.route()
        report = self.report()
        rule = models.IntakeRejectionRule.objects.create(
            code="synthetic-rule", name="Synthetic rule", availability=self.availability, eligible_status="intake_reviewed",
        )
        self.client.force_authenticate(self.officer)
        fields = {"rejection_rule": rule.pk, "explanation": "  "}
        self.assertEqual(self.action(report, "intake-rejection/", fields).status_code, 400)
        fields["explanation"] = "Documented reason for this synthetic test."
        self.assertEqual(self.action(report, "intake-rejection/", fields).status_code, 400)
        self.assertEqual(self.action(report, "intake-review/", {}).data["status"], "intake_reviewed")
        self.assertEqual(self.action(report, "intake-review/", {}).status_code, 400)
        self.assertEqual(self.action(report, "rejection-options/").data["count"], 1)
        self.assertEqual(self.action(report, "intake-rejection/", fields).data["status"], "intake_rejected")
        event = models.GrievanceEvent.objects.last()
        self.assertEqual((event.from_status, event.to_status, event.actor_id, event.message),
                         ("intake_reviewed", "intake_rejected", self.officer.pk, fields["explanation"]))

    def test_intake_rejection_history_redacts_explanation_only_for_citizen(self):
        self.route()
        report = self.report()
        rule = models.IntakeRejectionRule.objects.create(
            code="synthetic-intake-rule", name="Synthetic rule", availability=self.availability,
            eligible_status=models.GrievanceStatus.QUEUED,
        )
        explanation = "Private Officer explanation for the synthetic case."
        self.client.force_authenticate(self.officer)
        response = self.action(report, "intake-rejection/", {
            "rejection_rule": rule.pk, "explanation": explanation,
        })
        self.assertEqual(response.status_code, 200, response.data)
        event = models.GrievanceEvent.objects.get(grievance__reference=report["reference"], kind="intake_rejected")

        self.client.force_authenticate(self.citizen)
        response = self.action(report, "history/")
        self.assertNotContains(response, explanation)
        milestone = next(row for row in response.data["results"] if row["kind"] == "intake_rejected")
        self.assertEqual(milestone["to_status"], "intake_rejected")
        self.assertEqual(milestone["message"], "The grievance was rejected during intake review.")

        for actor in (self.officer, self.admin):
            with self.subTest(role=actor.role):
                self.client.force_authenticate(actor)
                response = self.action(report, "history/")
                self.assertEqual(response.status_code, 200, response.data)
                rejection = next(row for row in response.data["results"] if row["kind"] == "intake_rejected")
                self.assertEqual(rejection["message"], explanation)

        for actor, status_code in ((self.neighbor, 404), (self.other_officer, 404), (None, 403)):
            with self.subTest(actor=actor):
                self.client.force_authenticate(actor)
                self.assertNotContains(self.action(report, "history/"), explanation, status_code=status_code)

        event.refresh_from_db()
        self.assertEqual(event.message, explanation)

    def test_citizen_history_redacts_past_rejection_and_preserves_other_messages(self):
        past = timezone.now() - timedelta(days=90)
        explanation = "Stored private explanation from a previous intake rejection."
        with patch("django.utils.timezone.now", return_value=past):
            report = self.report()
            self.route()
            self.client.force_authenticate(self.admin)
            response = self.client.post(
                self.url(f"admin/grievances/{report['reference']}/retry-routing/"), {}, format="json",
            )
            self.assertEqual(response.status_code, 200, response.data)
            rule = models.IntakeRejectionRule.objects.create(
                code="historical-intake-rule", name="Synthetic historical rule", availability=self.availability,
                eligible_status=models.GrievanceStatus.QUEUED,
            )
            self.client.force_authenticate(self.officer)
            response = self.action(report, "intake-rejection/", {
                "rejection_rule": rule.pk, "explanation": explanation,
            })
            self.assertEqual(response.status_code, 200, response.data)

        event = models.GrievanceEvent.objects.get(grievance__reference=report["reference"], kind="intake_rejected")
        self.assertEqual(event.created_at, past)
        self.assertEqual(event.message, explanation)
        self.client.force_authenticate(self.citizen)
        response = self.action(report, "history/")
        self.assertNotContains(response, explanation)
        messages = {row["kind"]: row["message"] for row in response.data["results"]}
        self.assertEqual(messages["intake_rejected"], "The grievance was rejected during intake review.")
        self.assertEqual(messages["routing_unresolved"], "The report is awaiting routing review.")
        event.refresh_from_db()
        self.assertEqual(event.message, explanation)

    def test_evidence_ownership_and_download_isolation(self):
        self.route()
        invalid = SimpleUploadedFile("wrong.png", b"fake image")
        self.assertEqual(self.client.post(self.url("grievance-evidence/"), {"file": invalid}).status_code, 400)
        content = b"\x89PNG\r\n\x1a\nsynthetic"
        upload = self.client.post(self.url("grievance-evidence/"), {"file": SimpleUploadedFile("photo.png", content)})
        self.assertEqual(upload.status_code, 201, upload.data)
        reference = upload.data["reference"]
        endpoint = self.url(f"grievance-evidence/{reference}/")
        self.client.force_authenticate(self.neighbor)
        self.assertEqual(self.client.get(endpoint).status_code, 404)
        self.assertEqual(self.client.post(self.url(), self.payload(evidence_refs=[reference]), format="json").status_code, 400)
        report = self.report(evidence_refs=[reference])
        self.assertEqual(self.client.post(self.url(), self.payload(evidence_refs=[reference]), format="json").status_code, 400)
        self.client.force_authenticate(self.officer)
        result = self.client.get(endpoint)
        self.assertEqual(result.content, content)
        self.assertEqual(result["Cache-Control"], "private, no-store")
        self.assertEqual(self.action(report, "evidence/").data["count"], 1)
        self.client.force_authenticate(self.other_officer)
        self.assertEqual(self.client.get(endpoint).status_code, 404)

    def test_configured_coordinates_and_evidence_are_required(self):
        models.CategoryAvailability.objects.filter(pk=self.availability.pk).update(
            location_requirement="coordinates", requires_evidence=True,
        )
        for extra in ({}, {"latitude": "10.5"}, {"latitude": "91", "longitude": "1"}):
            self.assertEqual(self.client.post(self.url(), self.payload(**extra), format="json").status_code, 400)
        response = self.client.post(self.url(), self.payload(latitude="10.5", longitude="1"), format="json")
        self.assertIn("evidence_refs", response.data)

    def test_duplicate_suggestions_are_private_advisory_and_explicit(self):
        self.route()
        self.enable_matching()
        candidate = self.report(user=self.neighbor, address="Private address")
        self.report(jurisdiction=self.other_scope.pk, service_area=self.other_area.pk)
        report = self.report()
        self.assertEqual(report["status"], "intake_queued")
        matches = self.action(report, "duplicate-suggestions/").data["results"]
        self.assertEqual(matches, [{"reference": candidate["reference"], "category": self.category.name,
                                    "filed_on": candidate["created_at"][:10]}])
        self.assertEqual(self.action(candidate, "").status_code, 404)
        self.assertFalse(models.DuplicateDecision.objects.exists())
        decision = {"action": "link", "target": candidate["reference"]}
        self.assertEqual(self.action(report, "duplicate-decision/", decision).status_code, 200)
        self.assertEqual(self.action(report, "duplicate-decision/", decision).status_code, 200)
        self.assertEqual(self.action(report, "duplicate-decision/", {"action": "continue"}).status_code, 400)
        self.assertEqual(models.Grievance.objects.count(), 3)
        self.assertEqual(models.DuplicateDecision.objects.count(), 1)

    def test_duplicate_matches_respect_policy_and_owner_can_continue(self):
        self.enable_matching()
        old = self.report()
        models.Grievance.objects.update(created_at=models.Grievance.objects.get().created_at - timedelta(days=3))
        current = self.report(title="Separate text", description="Other complaint")
        self.assertEqual(self.action(current, "duplicate-suggestions/").data["count"], 0)
        report = self.report(title="Separate text", description="Other complaint")
        self.assertEqual(self.action(report, "duplicate-decision/", {"action": "link", "target": old["reference"]}).status_code, 400)
        self.assertEqual(self.action(report, "duplicate-decision/", {"action": "continue"}).status_code, 200)
        self.assertIsNone(models.DuplicateDecision.objects.get().target)

    def test_repeat_submission_has_one_record_and_immutable_history(self):
        self.route()
        key = str(uuid4())
        report = self.report(submission_key=key)
        repeated = self.client.post(self.url(), self.payload(submission_key=key), format="json")
        self.assertEqual((repeated.status_code, repeated.data["reference"]), (200, report["reference"]))
        response = self.client.post(self.url(), self.payload(submission_key=key, title="Different"), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(models.Grievance.objects.count(), 1)
        event = models.GrievanceEvent.objects.first()
        with self.assertRaises(ValidationError):
            event.save()
        with self.assertRaises(ValidationError):
            models.GrievanceEvent.objects.update(message="Changed")
        with self.assertRaises(ValidationError):
            models.GrievanceSLA.objects.all().delete()

    def test_transaction_failure_leaves_submission_key_reusable(self):
        self.route()
        values = dict(jurisdiction=self.jurisdiction, category=self.category, service_area=self.area,
                      title="Synthetic report", description="Synthetic description", submission_key=uuid4())
        with patch.object(models.GrievanceSLA.objects, "create", side_effect=RuntimeError("synthetic write failure")):
            with self.assertRaisesMessage(RuntimeError, "synthetic write failure"):
                services.submit(self.citizen, **values)
        self.assertFalse(models.Grievance.objects.exists())
        self.assertFalse(models.GrievanceEvent.objects.exists())
        _, created = services.submit(self.citizen, **values)
        self.assertTrue(created)

    def test_database_uniqueness_guards_conflicting_workflow_writes(self):
        self.route()
        first = self.report(submission_key=str(uuid4()))
        original = models.Grievance.objects.get(reference=first["reference"])
        with self.assertRaises(IntegrityError), transaction.atomic():
            models.Grievance.objects.create(citizen=self.citizen, jurisdiction=self.jurisdiction, category=self.category,
                                            submission_key=original.submission_key)
        models.DuplicateDecision.objects.create(grievance=original, citizen=self.citizen)
        with self.assertRaises(IntegrityError), transaction.atomic():
            models.DuplicateDecision.objects.create(grievance=original, citizen=self.citizen)

    def test_intake_rechecks_a_stale_actor_after_role_change(self):
        self.route()
        report = self.report()
        self.assertEqual(self.officer.role, Role.OFFICER)
        change_user_role(self.officer, Role.CITIZEN)
        self.client.force_authenticate(self.officer)
        self.assertEqual(self.action(report, "intake-review/", {}).status_code, 403)
        record = models.Grievance.objects.get(reference=report["reference"])
        self.assertEqual(record.status, models.GrievanceStatus.QUEUED)
        self.assertFalse(record.events.filter(kind="intake_reviewed").exists())

    def test_intake_failure_rolls_back_and_retry_creates_one_transition(self):
        self.route()
        report = self.report()
        with patch.object(models.GrievanceEvent.objects, "create", side_effect=RuntimeError("synthetic event failure")):
            with self.assertRaisesMessage(RuntimeError, "synthetic event failure"):
                services.review_intake(self.officer, report["reference"])
        grievance = services.review_intake(self.officer, report["reference"])
        self.assertEqual(grievance.status, models.GrievanceStatus.REVIEWED)
        with self.assertRaises(ValidationError):
            services.review_intake(self.officer, report["reference"])
        self.assertEqual(grievance.events.filter(kind="intake_reviewed").count(), 1)

    def test_admin_routing_configuration_rejects_cross_authority_department(self):
        data = {"jurisdiction": self.jurisdiction.pk, "category": self.category.pk, "service_area": self.area.pk,
                "department": self.other_department.pk}
        endpoint = self.url("admin/grievance-config/routing-rules/")
        self.assertEqual(self.client.post(endpoint, data, format="json").status_code, 403)
        self.client.force_authenticate(self.admin)
        response = self.client.post(endpoint, data, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("department", response.data)
        self.assertFalse(models.ConfigurationEvent.objects.exists())

    def test_new_jurisdiction_uses_configured_hierarchy_category_and_route(self):
        self.client.force_authenticate(self.admin)
        region = self.admin_config("regions", code="synthetic-ut", name="Synthetic Territory", kind="union_territory")
        scope = self.admin_config("jurisdictions", code="onboarded-authority", name="Onboarded authority",
                                  region=region, locality_code="another-city", authority_code="local-authority")
        top = self.admin_config("service-area-types", code="onboarded-hub", name="Hub", jurisdiction=scope, rank=0)
        sub = self.admin_config("service-area-types", code="onboarded-block", name="Block", jurisdiction=scope, rank=3)
        self.admin_config("service-area-parent-rules", child_kind=sub, parent_kind=top)
        root = self.client.post(self.url("service-areas/"),
                                {"code": "onboarded-root", "name": "Hub", "area_type": "custom", "kind": top,
                                 "jurisdiction": scope}, format="json")
        self.assertEqual(root.status_code, 201, root.data)
        payload = {"code": "onboarded-leaf", "name": "Block", "area_type": "custom", "kind": sub, "jurisdiction": scope}
        self.assertEqual(self.client.post(self.url("service-areas/"), payload, format="json").status_code, 400)
        payload["parent"] = root.data["id"]
        leaf = self.client.post(self.url("service-areas/"), payload, format="json")
        self.assertEqual(leaf.status_code, 201, leaf.data)
        department = self.client.post(self.url("departments/"), {"code": "onboarded-dept", "name": "Department",
                                                                 "jurisdiction": scope}, format="json")
        self.assertEqual(department.status_code, 201, department.data)
        category = self.admin_config("categories", code="onboarded-local", name="Local subcategory", jurisdiction=scope,
                                     parent=self.category.pk)
        self.admin_config("category-availability", jurisdiction=scope, category=category, location_requirement="area",
                          requires_evidence=False)
        self.admin_config("routing-rules", jurisdiction=scope, category=category, service_area=leaf.data["id"],
                          department=department.data["id"])
        self.assertEqual(models.ConfigurationEvent.objects.count(), 8)
        report = self.report(jurisdiction=scope, category=category, service_area=leaf.data["id"])
        self.assertEqual(report["department"], department.data["id"])
        self.assertEqual(self.client.get(self.url(f"jurisdictions/{scope}/grievance-categories/")).data["count"], 1)
        response = self.client.post(self.url(), self.payload(category=category), format="json")
        self.assertEqual(response.status_code, 400)
        self.client.force_authenticate(self.officer)
        self.assertEqual(self.action(report, "history/").status_code, 404)
        self.assertEqual(self.client.get(self.url(f"service-areas/?jurisdiction={scope}")).data["count"], 0)

    def test_existing_service_areas_can_be_bound_without_changing_ids_or_codes(self):
        city = org.ServiceArea.objects.create(code="legacy-root", name="Legacy", area_type="city")
        ward = org.ServiceArea.objects.create(code="legacy-leaf", name="Legacy ward", parent=city, area_type="ward")
        city.jurisdiction = self.jurisdiction
        city.save(update_fields=["jurisdiction"])
        ward.jurisdiction = self.jurisdiction
        ward.save(update_fields=["jurisdiction"])
        self.assertEqual(org.ServiceArea.objects.get(pk=ward.pk).code, "legacy-leaf")
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.patch(self.url(f"service-areas/{ward.pk}/"),
                                           {"jurisdiction": self.other_scope.pk}, format="json").status_code, 400)


class GrievanceContentionTests(GrievanceFixtures, TransactionTestCase):
    def test_competing_intake_writes_leave_one_event_and_no_uncommitted_state(self):
        # Clone the ephemeral runner database into a named in-memory SQLite instance.
        # Independent connections can then exercise contention without changing global settings.
        self.setUpTestData()
        self.route()
        grievance, _ = services.submit(self.citizen, jurisdiction=self.jurisdiction, category=self.category,
                                       service_area=self.area, title="Synthetic", description="Synthetic")
        runner = connections["default"]
        settings = {**runner.settings_dict, "NAME": f"file:grievance-{uuid4().hex}?mode=memory&cache=shared"}

        @contextmanager
        def isolated_connection():
            previous = connections["default"]
            db = SQLiteDatabaseWrapper(settings, alias="default")
            connections["default"] = db
            try:
                db.ensure_connection()
                db.connection.create_collation(User._meta.get_field("email").db_collation, compare_emails)
                yield db.connection
            finally:
                if db.connection is not None:
                    db.connection.close()
                connections["default"] = previous

        attempted = Event()
        outcome = Queue()

        def contender():
            try:
                with isolated_connection() as physical:
                    outcome.put(physical)
                    attempted.set()
                    services.review_intake(self.officer, grievance.reference)
            except Exception as error:
                outcome.put(error)
            else:
                outcome.put(None)

        with isolated_connection() as keeper:
            runner.connection.backup(keeper)
            worker = Thread(target=contender, daemon=True)
            with transaction.atomic():
                services.review_intake(self.officer, grievance.reference)
                worker.start()
                self.assertTrue(attempted.wait(3), "Contender did not open its connection")
                worker.join(3)
            worker.join(3)
            self.assertFalse(worker.is_alive(), "Contender did not close its connection")
            self.assertIsNot(keeper, outcome.get_nowait())
            conflict = outcome.get_nowait()
            self.assertIsInstance(conflict, OperationalError)
            self.assertIn("locked", str(conflict))
            with self.assertRaises(ValidationError):
                services.review_intake(self.officer, grievance.reference)
            self.assertEqual(models.GrievanceEvent.objects.filter(kind="intake_reviewed").count(), 1)
