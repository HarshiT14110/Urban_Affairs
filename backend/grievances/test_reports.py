from datetime import timedelta
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from organization.services import deactivate_membership
from . import models, resolution, services
from .test_resolution import CHECKLIST, ResolutionFixtures

ANALYTICS = "/api/v1/admin/analytics/"
AUDIT = "/api/v1/admin/audit-logs/"


class ReportTests(ResolutionFixtures, TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def test_audit_displays_recorded_user_names_without_exposing_contact_or_credentials(self):
        self.officer.first_name, self.officer.last_name = "Named", "Officer"
        self.officer.save(update_fields=["first_name", "last_name"])
        self.admin.first_name, self.admin.last_name = "Named", "Administrator"
        self.admin.save(update_fields=["first_name", "last_name"])
        self.worker.first_name, self.worker.last_name = "Named", "Worker"
        self.worker.save(update_fields=["first_name", "last_name"])
        self.route()
        case = self.reviewed()
        with self.assertNumQueries(2):
            rows = self.client.get(AUDIT, {"reference": case.reference}).json()["results"]
        self.assertIn("Named Officer", {row["actor_name"] for row in rows})
        models.ConfigurationEvent.objects.create(actor=self.admin, object_type="organization.department",
                                                 object_id=self.department.pk, before=None, after={})
        with self.assertNumQueries(2):
            config = self.client.get(AUDIT, {"source": "configuration"}).json()
        self.assertEqual(config["results"][0]["actor_name"], "Named Administrator")
        members = self.client.get(AUDIT, {"source": "membership_start"}).json()
        self.assertIn("Named Worker", {row["user_name"] for row in members["results"]})
        for email in (self.admin.email, self.officer.email, self.worker.email):
            self.assertNotIn(email, str([rows, config, members]))
        self.assertNotIn("password", str([rows, config, members]))

    def test_only_active_administrators_and_read_only(self):
        for path in (ANALYTICS, AUDIT):
            for actor in (None, self.citizen, self.worker, self.officer):
                self.client.force_authenticate(actor)
                self.assertEqual(self.client.get(path).status_code, 403)
            self.client.force_authenticate(self.admin)
            self.assertEqual(self.client.post(path, {}).status_code, 405)
            self.assertIn("no-store", self.client.get(path)["Cache-Control"])
            self.admin.is_active = False
            self.assertEqual(self.client.get(path).status_code, 403)
            self.admin.is_active = True

    def test_empty_reports_and_invalid_filters(self):
        data = self.client.get(ANALYTICS).json()
        self.assertEqual(data["total"], 0)
        self.assertEqual(data["monthly"], [])
        self.assertEqual(data["workflow"]["attempts"], 0)
        self.assertEqual(self.client.get(AUDIT).json()["count"], 0)
        for path in (ANALYTICS, AUDIT):
            self.assertEqual(self.client.get(path, {"start": "2026-10-10", "end": "2026-10-09"}).status_code, 400)
            self.assertEqual(self.client.get(path, {"start": "bad-date"}).status_code, 400)
        self.assertEqual(self.client.get(AUDIT, {"source": "configuration", "actor_role": "citizen"}).status_code, 400)

    def test_analytics_cohort_dates_and_deadlines(self):
        unrouted = self.reviewed(review=False)
        self.route()
        case = self.reviewed()
        other_day = case.created_at - timedelta(days=40)
        models.Grievance.objects.filter(pk=unrouted.pk).update(created_at=other_day)
        with patch("grievances.reports.timezone.now", return_value=case.sla.resolution_due_at + timedelta(seconds=1)):
            data = self.client.get(ANALYTICS).json()
        self.assertEqual((data["total"], data["active"], data["with_deadlines"], data["past_resolution_deadline"]),
                         (2, 2, 1, 1))
        self.assertEqual(len(data["monthly"]), 2)
        self.assertEqual(sum(row["value"] for row in data["statuses"]), 2)
        self.assertEqual(sum(row["total"] for row in data["departments"]), 2)
        day = other_day.date().isoformat()
        filtered = self.client.get(ANALYTICS, {"start": day, "end": day}).json()
        self.assertEqual((filtered["total"], filtered["with_deadlines"]), (1, 0))
        self.assertIsNone(filtered["departments"][0]["code"])
        self.assertNotIn("Private", str(data))

    def test_repeated_reopenings_transfers_and_attempts_do_not_multiply_cases(self):
        self.route()
        case = self.reviewed()
        previous = None
        for attempt in range(2):
            completion, _, _ = self.submit_fieldwork(case, previous=previous)
            previous = completion.assignment.reference
            approval = resolution.verify(self.officer, case.reference, expected_completion=completion.pk,
                                         outcome="approved", summary="Reviewed", checklist=CHECKLIST)
            decision = resolution.respond(self.citizen, case.reference, expected_verification=approval.reference,
                                          outcome="rejected", reason="Private reason")
        self.department.is_active = False
        self.department.save(update_fields=["is_active"])
        transfer = resolution.authorize_transfer(
            self.admin, case.reference, expected_resolution=decision.reference,
            target_jurisdiction=self.other_scope.pk, target_department=self.other_department.pk, reason="Private transfer",
        )
        self.assertEqual(self.client.get(ANALYTICS, {"jurisdiction": self.jurisdiction.pk}).json()["total"], 0)
        data = self.client.get(ANALYTICS, {"jurisdiction": self.other_scope.pk}).json()
        self.assertEqual((data["total"], data["ever_reopened"], data["closed"]), (1, 1, 0))
        self.assertEqual(data["workflow"], dict(attempts=2, submissions=2, approvals=2, corrections=0, open_attempts=0))
        self.assertEqual(data["departments"][0]["code"], self.other_department.code)
        self.assertEqual(data["jurisdictions"][0]["code"], self.other_scope.code)
        with self.assertNumQueries(2):
            page = self.client.get(AUDIT, {"reference": case.reference}).json()
        self.assertEqual(page["results"][0]["transfer"], str(transfer.reference))
        self.assertNotIn("Private", str(page))

    def test_closed_and_rejected_are_excluded_from_open_deadlines(self):
        self.route()
        case = self.reviewed()
        completion, _, _ = self.submit_fieldwork(case)
        approval = resolution.verify(self.officer, case.reference, expected_completion=completion.pk,
                                     outcome="approved", summary="Reviewed", checklist=CHECKLIST)
        resolution.respond(self.citizen, case.reference, expected_verification=approval.reference, outcome="confirmed")
        rejected = self.reviewed(review=False)
        rule = models.IntakeRejectionRule.objects.create(
            code="rule", name="Rule", availability=self.availability, eligible_status=rejected.status,
        )
        services.review_intake(self.officer, rejected.reference, rejection_rule=rule.pk, explanation="Restricted reason")
        with patch("grievances.reports.timezone.now", return_value=rejected.sla.resolution_due_at + timedelta(days=2)):
            data = self.client.get(ANALYTICS).json()
        self.assertEqual((data["closed"], data["rejected"], data["active"], data["past_resolution_deadline"]),
                         (1, 1, 0, 0))
        page = self.client.get(AUDIT, {"actor_role": "officer", "reference": rejected.reference}).json()
        self.assertEqual(page["results"][0]["rejection_reason"], "Restricted reason")
        self.client.force_authenticate(self.citizen)
        self.assertEqual(self.client.get(AUDIT).status_code, 403)
        history = self.client.get(f"/api/v1/grievances/{rejected.reference}/history/")
        self.assertEqual(history.status_code, 200)
        self.assertNotIn(b"Restricted reason", history.content)

    def test_audit_pagination_timestamps_and_sensitive_data(self):
        case = self.reviewed(review=False)
        for _ in range(10):
            event = services._event(case, "routing_unresolved", message="Private note", details={"token": "secret"})
        before = list(case.events.order_by("-created_at", "-pk").values_list("id", flat=True))
        day = event.created_at.date().isoformat()
        with self.assertNumQueries(2):
            first = self.client.get(AUDIT, {"start": day, "end": day}).json()
        second = self.client.get(AUDIT, {"page": 2}).json()
        self.assertEqual([r["id"] for r in first["results"] + second["results"]], before)
        self.assertEqual(first["results"][0]["created_at"], event.created_at.isoformat().replace("+00:00", "Z"))
        self.assertIsNone(first["results"][0]["actor_id"])
        for text in ("Private", "secret", self.citizen.email, "details", "message"):
            self.assertNotIn(text, str([first, second]))
        self.assertEqual(self.client.get(AUDIT, {"end": "2000-01-01"}).json()["count"], 0)
        self.assertEqual(case.events.get(pk=event.pk).message, "Private note")

    def test_configuration_and_membership_projections(self):
        models.ConfigurationEvent.objects.create(actor=self.admin, object_type="organization.department",
                                                 object_id=self.department.pk, before=None, after={"private": "secret"})
        row = self.client.get(AUDIT, {"source": "configuration"}).json()["results"][0]
        self.assertEqual(row["kind"], "configuration_created")
        self.assertEqual(row["actor_id"], self.admin.pk)
        self.assertNotIn("secret", str(row))
        deactivate_membership(self.worker_membership)
        row = self.client.get(AUDIT, {"source": "membership_end"}).json()["results"][0]
        self.assertEqual(row["user_id"], self.worker.pk)
        self.assertNotIn("actor_id", row)
        self.assertTrue(row["ended_at"])
        self.assertIn(row, self.client.get(AUDIT, {"source": "membership_start"}).json()["results"])
