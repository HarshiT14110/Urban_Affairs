from contextlib import contextmanager
from queue import Queue
from threading import Event, Thread
from unittest.mock import patch
from uuid import UUID, uuid4

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, connections, transaction
from django.db.backends.sqlite3.base import DatabaseWrapper as SQLiteDatabaseWrapper
from django.test import TestCase, TransactionTestCase
from rest_framework.test import APIClient

from accounts.models import Role, User
from config.test_runner import compare_emails
from organization.services import activate_operational_membership, change_user_role

from . import fieldwork, models, services
from .tests import GrievanceFixtures


API = "/api/v1/"
PHOTO_SIGNATURE = b"\x89PNG\r\n\x1a\n"


class FieldworkFixtures(GrievanceFixtures):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.replacement = User.objects.create_user("replacement@example.test", role=Role.FIELD_WORKER)
        cls.outsider = User.objects.create_user("outside-worker@example.test", role=Role.FIELD_WORKER)
        activate_operational_membership(cls.replacement, cls.department)
        activate_operational_membership(cls.outsider, cls.other_department)
        cls.worker_membership = cls.worker.department_memberships.get()

    def reviewed(self, *, review=True):
        grievance, _ = services.submit(
            self.citizen, jurisdiction=self.jurisdiction, category=self.category, service_area=self.area,
            title="Synthetic field issue", description="Private description", address="Private location",
        )
        if review:
            services.review_intake(self.officer, grievance.reference)
            grievance.refresh_from_db()
        return grievance


class FieldworkTests(FieldworkFixtures, TestCase):
    def setUp(self):
        self.client = APIClient()
        self.route()
        self.grievance = self.reviewed()
        self.grievance_url = f"grievances/{self.grievance.reference}/"

    def send(self, actor, route, data=None, *, multipart=False):
        self.client.force_authenticate(actor)
        if data is None:
            return self.client.get(API + route)
        return self.client.post(API + route, data, format="multipart" if multipart else "json")

    def attempt(self, worker=None):
        response = self.send(self.officer, self.grievance_url + "assignments/", {"worker_id": (worker or self.worker).pk})
        self.assertEqual(response.status_code, 201, response.data)
        return response.data["reference"]

    def worker_action(self, reference, action="", data=None, worker=None):
        return self.send(worker or self.worker, f"field-worker/assignments/{reference}/{action}", data)

    def photo(self, reference, stage, *, suffix=b"photo", worker=None, header=PHOTO_SIGNATURE):
        return self.send(worker or self.worker, f"field-worker/assignments/{reference}/evidence/",
                         {"stage": stage, "file": SimpleUploadedFile("evidence", header + suffix)}, multipart=True)

    def start_work(self):
        reference = self.attempt()
        self.assertEqual(self.worker_action(reference, "accept/", {}).status_code, 200)
        before = self.photo(reference, "before", suffix=b"before")
        self.assertEqual(before.status_code, 201, before.data)
        self.assertEqual(self.worker_action(reference, "start/", {}).status_code, 200)
        return reference, before.data["reference"]

    def complete(self):
        reference, before = self.start_work()
        after = self.photo(reference, "after", suffix=b"after")
        self.assertEqual(after.status_code, 201, after.data)
        result = self.worker_action(reference, "submit/", {"note": "Internal completion note",
                                                            "before_photos": [before],
                                                            "after_photos": [after.data["reference"]]})
        self.assertEqual(result.status_code, 200, result.data)
        return reference, before

    def reassign(self, expected, worker=None, reason="Internal reassignment reason"):
        return self.send(self.officer, self.grievance_url + "assignments/reassign/", {
            "expected_assignment": expected, "worker_id": (worker or self.replacement).pk, "reason": reason,
        })

    def test_roles_and_jurisdiction_scope_for_offers_queue_and_worker_access(self):
        data = {"worker_id": self.worker.pk}
        for actor in (None, self.citizen, self.admin, self.worker):
            self.assertEqual(self.send(actor, self.grievance_url + "assignments/", data).status_code, 403)
        self.assertEqual(self.send(self.other_officer, self.grievance_url + "assignments/", data).status_code, 404)
        outside = self.send(self.officer, self.grievance_url + "assignments/", {"worker_id": self.outsider.pk})
        self.assertEqual(outside.status_code, 400, outside.data)
        candidates_route = f"officer/{self.grievance_url}eligible-field-workers/"
        self.assertEqual(self.send(self.other_officer, candidates_route).status_code, 404)
        candidates = self.send(self.officer, candidates_route).data["results"]
        self.assertEqual({item["id"] for item in candidates}, {self.worker.pk, self.replacement.pk})
        reference = self.attempt()
        self.assertEqual(self.worker_action(reference, worker=self.outsider).status_code, 404)
        self.assertEqual(self.worker_action(reference, "accept/", {}, self.replacement).status_code, 404)
        self.assertEqual(self.send(self.other_officer, "officer/grievances/fieldwork/").data["count"], 0)
        self.assertEqual(self.send(self.admin, self.grievance_url + "assignments/").data["count"], 1)
        self.assertEqual(self.send(self.citizen, self.grievance_url + "assignments/").status_code, 403)

    def test_free_worker_with_matching_active_membership_is_listed_for_multiple_reviewed_grievances(self):
        period = self.worker_membership.periods.get(ended_at__isnull=True)
        self.assertTrue(self.officer.is_active)
        self.assertTrue(self.worker.is_active)
        self.assertEqual(self.worker.role, Role.FIELD_WORKER)
        self.assertEqual(self.membership.department_id, self.worker_membership.department_id)
        self.assertEqual(period.user_id, self.worker.pk)
        self.assertIsNone(period.ended_at)
        self.assertFalse(models.FieldAssignment.objects.filter(worker=self.worker, ended_at__isnull=True).exists())

        grievances = [self.grievance, self.reviewed(), self.reviewed()]
        for grievance in grievances:
            with self.subTest(reference=grievance.reference):
                self.assertEqual(grievance.status, models.GrievanceStatus.REVIEWED)
                self.assertEqual(grievance.handling_department_id, self.worker_membership.department_id)
                self.assertEqual(grievance.handling_jurisdiction_id, self.department.jurisdiction_id)
                response = self.send(
                    self.officer,
                    f"officer/grievances/{grievance.reference}/eligible-field-workers/",
                )
                self.assertEqual(response.status_code, 200, response.data)
                self.assertEqual(set(response.data), {"count", "results", "next", "previous"})
                self.assertEqual(response.data["count"], 2)
                self.assertEqual(
                    {row["id"] for row in response.data["results"]},
                    {self.worker.pk, self.replacement.pk},
                )
                self.assertIsNone(response.data["next"])

    def test_staff_history_and_assignment_names_do_not_expose_staff_identity_to_citizen_history(self):
        self.worker.first_name, self.worker.last_name = "Named", "Worker"
        self.worker.save(update_fields=["first_name", "last_name"])
        self.officer.first_name, self.officer.last_name = "Named", "Officer"
        self.officer.save(update_fields=["first_name", "last_name"])
        reference = self.attempt()
        rows = self.send(self.officer, self.grievance_url + "assignments/").data["results"]
        self.assertEqual(rows[0]["worker_name"], "Named Worker")
        self.assertEqual(rows[0]["reference"], reference)
        staff = self.send(self.officer, self.grievance_url + "history/").data["results"]
        event = next(row for row in staff if row["kind"] == "assignment_offered")
        self.assertEqual(event["actor_name"], "Named Officer")
        citizen = self.send(self.citizen, self.grievance_url + "history/").data["results"]
        self.assertTrue(all("actor_name" not in row for row in citizen))
        self.assertNotIn("Named Officer", str(citizen))
        self.assertNotIn("Named Worker", str(citizen))

    def test_offer_requires_review_and_worker_eligibility(self):
        unreviewed = self.reviewed(review=False)
        result = self.send(self.officer, f"grievances/{unreviewed.reference}/assignments/", {"worker_id": self.worker.pk})
        self.assertEqual(result.status_code, 409)
        unassigned = User.objects.create_user("spare@example.test", role=Role.FIELD_WORKER)
        for user in (self.citizen, self.officer, unassigned):
            response = self.send(self.officer, self.grievance_url + "assignments/", {"worker_id": user.pk})
            self.assertEqual(response.status_code, 400)
        self.assertFalse(models.FieldAssignment.objects.exists())

    def test_offer_reserves_both_slots_and_remains_visible(self):
        reference = self.attempt()
        task = self.worker_action(reference).data
        self.assertIsNone(task["location"])
        self.assertIsNone(task["description"])
        self.assertEqual(self.worker_action(reference, "accept/", {}).status_code, 200)
        self.assertEqual(self.worker_action(reference).data["location"]["address"], "Private location")
        other = self.reviewed()
        busy = self.send(self.officer, f"grievances/{other.reference}/assignments/", {"worker_id": self.worker.pk})
        self.assertEqual(busy.status_code, 409)
        duplicate = self.send(self.officer, self.grievance_url + "assignments/", {"worker_id": self.replacement.pk})
        self.assertEqual(duplicate.status_code, 409)
        offers = self.send(self.officer, "officer/grievances/fieldwork/").data["results"]
        self.assertIn("field_accepted", {item["status"] for item in offers})

    def test_database_constraints_independently_reject_each_second_active_slot(self):
        reference = self.attempt()
        current = models.FieldAssignment.objects.get(reference=reference)
        second = self.reviewed()
        other_period = self.replacement.department_membership_periods.get()
        values = {"assigned_by": self.officer}
        with self.assertRaises(IntegrityError), transaction.atomic():
            models.FieldAssignment.objects.create(grievance=second, worker=self.worker,
                                                  membership_period=current.membership_period, **values)
        with self.assertRaises(IntegrityError), transaction.atomic():
            models.FieldAssignment.objects.create(grievance=self.grievance, worker=self.replacement,
                                                  membership_period=other_period, **values)
        self.assertEqual(models.FieldAssignment.objects.count(), 1)

    def test_decline_requires_reason_releases_slot_and_retains_private_history(self):
        reference = self.attempt()
        self.assertEqual(self.worker_action(reference, "decline/", {"reason": "  "}).status_code, 400)
        response = self.worker_action(reference, "decline/", {"reason": "Internal decline reason"})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], "declined")
        self.assertEqual(self.worker_action(reference).status_code, 404)
        self.grievance.refresh_from_db()
        self.assertEqual(self.grievance.status, models.GrievanceStatus.FIELD_TRIAGE)
        self.assertTrue(self.grievance.events.filter(message="Internal decline reason", citizen_visible=False).exists())
        history = self.send(self.citizen, self.grievance_url + "history/").data["results"]
        self.assertNotIn("assignment_declined", {item["kind"] for item in history})
        result = self.reassign(reference)
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(result.data["previous"], reference)
        other = self.reviewed()
        self.assertEqual(self.send(self.officer, f"grievances/{other.reference}/assignments/",
                                   {"worker_id": self.worker.pk}).status_code, 201)

    def test_evidence_stages_private_download_and_nonblank_notes(self):
        reference = self.attempt()
        self.assertEqual(self.photo(reference, "before").status_code, 409)
        self.assertEqual(self.worker_action(reference, "accept/", {}).status_code, 200)
        self.assertEqual(self.worker_action(reference, "decline/", {"reason": "Late"}).status_code, 409)
        self.assertEqual(self.photo(reference, "after").status_code, 409)
        self.assertEqual(self.photo(reference, "before", header=b"%PDF-").status_code, 400)
        self.assertEqual(self.worker_action(reference, "start/", {}).status_code, 400)
        before = self.photo(reference, "before")
        self.assertEqual(before.status_code, 201, before.data)
        self.assertTrue(before.data["created_at"])
        endpoint = f"field-worker/assignments/{reference}/evidence/{before.data['reference']}/"
        self.assertEqual(self.send(self.replacement, endpoint).status_code, 404)
        download = self.send(self.worker, endpoint)
        self.assertEqual(download.content, PHOTO_SIGNATURE + b"photo")
        self.assertEqual(download["Cache-Control"], "private, no-store")
        existing_download = f"grievance-evidence/{before.data['reference']}/"
        self.assertEqual(self.send(self.citizen, existing_download).status_code, 404)
        self.assertEqual(self.send(self.other_officer, existing_download).status_code, 404)
        self.assertEqual(self.send(self.officer, existing_download).status_code, 200)
        self.assertEqual(self.send(self.citizen, self.grievance_url + "evidence/").data["count"], 0)
        self.assertEqual(self.worker_action(reference, "start/", {}).status_code, 200)
        self.assertEqual(self.photo(reference, "before").status_code, 409)
        self.assertEqual(self.worker_action(reference, "progress/", {"note": "  "}).status_code, 400)
        self.assertEqual(self.worker_action(reference, "progress/", {"note": "Internal work note"}).status_code, 200)
        after = self.photo(reference, "after", suffix=b"new evidence")
        self.assertEqual(after.status_code, 201, after.data)
        fields = {"note": "", "before_photos": [before.data["reference"]], "after_photos": [after.data["reference"]]}
        self.assertEqual(self.worker_action(reference, "submit/", fields).status_code, 400)
        self.assertEqual(self.worker_action(reference, "submit/", fields | {"note": "Done", "after_photos": []}).status_code, 400)
        self.assertEqual(self.worker_action(reference, "submit/", fields | {"note": "Done"}).status_code, 200)
        citizen_history = self.send(self.citizen, self.grievance_url + "history/").data["results"]
        self.assertNotIn("field_progress", {item["kind"] for item in citizen_history})
        self.assertIn("field_completion_submitted", {item["kind"] for item in citizen_history})

    def test_completion_releases_worker_slot_preserves_sla_and_keeps_grievance_open(self):
        snapshot = models.GrievanceSLA.objects.filter(grievance=self.grievance).values().get()
        reference, _ = self.complete()
        self.assertEqual(models.GrievanceSLA.objects.filter(grievance=self.grievance).values().get(), snapshot)
        self.grievance.refresh_from_db()
        self.assertEqual(self.grievance.status, models.GrievanceStatus.AWAITING_VERIFICATION)
        self.assertEqual(self.grievance.routed_at, snapshot["started_at"])
        self.assertEqual(self.grievance.department_id, self.department.pk)
        attempt = models.FieldAssignment.objects.get(reference=reference)
        self.assertIsNone(attempt.active_worker_key)
        self.assertIsNone(attempt.active_grievance_key)
        self.assertEqual(attempt.completion.photos.count(), 2)
        staff_history = self.send(self.officer, self.grievance_url + "assignments/").data["results"]
        self.assertEqual(staff_history[0]["completion"]["note"], "Internal completion note")
        self.assertEqual(len(staff_history[0]["completion"]["photos"]), 2)
        self.assertEqual(self.worker_action(reference).status_code, 404)
        other = self.reviewed()
        self.assertEqual(self.send(self.officer, f"grievances/{other.reference}/assignments/",
                                   {"worker_id": self.worker.pk}).status_code, 201)

    def test_correction_unlocks_reassignment_and_old_photos_cannot_count(self):
        first, old_photo = self.complete()
        self.assertEqual(self.reassign(first).status_code, 409)
        endpoint = self.grievance_url + "assignments/request-correction/"
        payload = {"expected_assignment": first, "reason": "Internal correction reason"}
        self.assertEqual(self.send(self.other_officer, endpoint, payload).status_code, 404)
        self.assertEqual(self.send(self.officer, endpoint, payload).status_code, 200)
        self.assertEqual(self.send(self.officer, endpoint, payload).status_code, 200)
        self.assertEqual(self.grievance.events.filter(kind="assignment_correction").count(), 1)
        second = self.reassign(first)
        self.assertEqual(second.status_code, 201, second.data)
        reference = second.data["reference"]
        self.assertEqual(self.worker_action(reference, "accept/", {}, self.replacement).status_code, 200)
        self.assertEqual(self.worker_action(reference, "start/", {}, self.replacement).status_code, 400)
        before = self.photo(reference, "before", worker=self.replacement, suffix=b"replacement before")
        self.assertEqual(self.worker_action(reference, "start/", {}, self.replacement).status_code, 200)
        after = self.photo(reference, "after", worker=self.replacement, suffix=b"replacement after")
        inputs = {"note": "Done again", "before_photos": [old_photo], "after_photos": [after.data["reference"]]}
        self.assertEqual(self.worker_action(reference, "submit/", inputs, self.replacement).status_code, 400)
        self.assertEqual(self.worker_action(reference, "submit/", inputs | {"before_photos": [before.data["reference"]]},
                                            self.replacement).status_code, 200)
        original = models.FieldAssignment.objects.get(reference=first)
        self.assertEqual(original.status, models.AssignmentStatus.SUBMITTED)
        self.assertEqual(original.completion.photos.count(), 2)

    def test_reassignment_before_start_validates_reason_and_rejects_stale_attempt(self):
        first = self.attempt()
        self.assertEqual(self.worker_action(first, "accept/", {}).status_code, 200)
        photo = self.photo(first, "before")
        self.assertEqual(self.reassign(first, reason="  ").status_code, 400)
        second = self.reassign(first)
        self.assertEqual(second.status_code, 201, second.data)
        self.assertEqual(self.reassign(first, worker=self.worker).status_code, 409)
        self.assertEqual(self.worker_action(first, "start/", {}).status_code, 404)
        photo_path = f"field-worker/assignments/{first}/evidence/{photo.data['reference']}/"
        self.assertEqual(self.send(self.worker, photo_path).status_code, 404)
        original = models.FieldAssignment.objects.get(reference=first)
        self.assertEqual(original.status, models.AssignmentStatus.SUPERSEDED)
        self.assertEqual(original.photos.count(), 1)
        with self.assertRaises(ValidationError):
            original.save()
        with self.assertRaises(ValidationError):
            models.FieldAssignment.objects.filter(pk=original.pk).update(worker=self.replacement)

    def test_busy_replacement_or_in_progress_work_leaves_original_attempt_intact(self):
        reference = self.attempt()
        other = self.reviewed()
        fieldwork.offer(self.officer, other.reference, self.replacement.pk)
        self.assertEqual(self.reassign(reference).status_code, 409)
        self.assertEqual(self.worker_action(reference).data["status"], "offered")
        self.assertEqual(self.worker_action(reference, "accept/", {}).status_code, 200)
        self.photo(reference, "before")
        self.assertEqual(self.worker_action(reference, "start/", {}).status_code, 200)
        self.assertEqual(self.reassign(reference).status_code, 409)
        self.assertEqual(self.worker_action(reference).data["status"], "in_progress")

    def assert_interrupted(self, reference):
        attempt = models.FieldAssignment.objects.get(reference=reference)
        self.assertEqual(attempt.status, models.AssignmentStatus.INTERRUPTED)
        self.assertIsNone(attempt.active_worker_key)
        self.grievance.refresh_from_db()
        self.assertEqual(self.grievance.status, models.GrievanceStatus.FIELD_TRIAGE)
        self.assertEqual(self.grievance.events.filter(kind="assignment_interrupted").count(), 1)
        self.assertEqual(self.reassign(reference).status_code, 201)

    def test_membership_closure_revokes_old_assignment_even_after_reactivation(self):
        reference, before = self.start_work()
        endpoint = f"memberships/{self.worker_membership.pk}/deactivate/"
        self.assertEqual(self.send(self.admin, endpoint, {}).status_code, 200)
        self.assertEqual(self.send(self.admin, endpoint, {}).status_code, 200)
        activate_operational_membership(self.worker, self.department)
        self.assert_interrupted(reference)
        self.assertEqual(self.worker_action(reference).status_code, 404)
        self.assertEqual(self.worker_action(reference, f"evidence/{before}/").status_code, 404)
        self.assertEqual(models.AssignmentEvidence.objects.get(upload__reference=before).assignment.reference, UUID(reference))

    def test_role_change_to_officer_interrupts_even_when_membership_stays_open(self):
        reference = self.attempt()
        result = self.send(self.admin, f"staff/{self.worker.pk}/role/", {"role": Role.OFFICER})
        self.assertEqual(result.status_code, 200, result.data)
        self.assertTrue(self.worker_membership.periods.filter(ended_at__isnull=True).exists())
        self.assert_interrupted(reference)

    def test_account_deactivation_interrupts_assignment(self):
        reference = self.attempt()
        result = self.send(self.admin, f"staff/{self.worker.pk}/deactivate/", {})
        self.assertEqual(result.status_code, 200, result.data)
        self.assert_interrupted(reference)
        self.assertFalse(self.worker_membership.periods.filter(ended_at__isnull=True).exists())

    def test_changing_worker_to_citizen_interrupts_assignment_and_retains_membership_history(self):
        reference = self.attempt()
        change_user_role(self.worker, Role.CITIZEN)
        self.assert_interrupted(reference)
        self.assertEqual(self.worker_membership.periods.filter(ended_at__isnull=False).count(), 1)

    def test_interruption_audit_failure_rolls_back_role_membership_and_assignment(self):
        reference = self.attempt()
        with patch.object(models.GrievanceEvent.objects, "create", side_effect=RuntimeError("audit unavailable")):
            with self.assertRaisesMessage(RuntimeError, "audit unavailable"):
                change_user_role(self.worker, Role.CITIZEN)
        self.worker.refresh_from_db()
        self.grievance.refresh_from_db()
        self.assertEqual(self.worker.role, Role.FIELD_WORKER)
        self.assertEqual(self.grievance.status, models.GrievanceStatus.FIELD_OFFERED)
        self.assertTrue(self.worker_membership.periods.filter(ended_at__isnull=True).exists())
        self.assertEqual(models.FieldAssignment.objects.get(reference=reference).active_worker_key, self.worker.pk)

    def test_reassignment_notification_failure_rolls_back_the_replacement(self):
        reference = self.attempt()
        with patch.object(models.Notification.objects, "get_or_create", side_effect=RuntimeError("inbox unavailable")):
            with self.assertRaisesMessage(RuntimeError, "inbox unavailable"):
                fieldwork.offer(self.officer, self.grievance.reference, self.replacement.pk,
                                expected_assignment=UUID(reference), reason="Synthetic handover")
        self.assertEqual(models.FieldAssignment.objects.count(), 1)
        self.assertEqual(models.FieldAssignment.objects.get(reference=reference).status, models.AssignmentStatus.OFFERED)
        self.assertFalse(models.GrievanceEvent.objects.filter(kind="assignment_reassigned").exists())

    def test_submitted_work_retains_its_verification_handoff_after_worker_role_change(self):
        reference, _ = self.complete()
        change_user_role(self.worker, Role.OFFICER)
        self.grievance.refresh_from_db()
        self.assertEqual(self.grievance.status, models.GrievanceStatus.AWAITING_VERIFICATION)
        self.assertEqual(models.FieldAssignment.objects.get(reference=reference).status, models.AssignmentStatus.SUBMITTED)
        self.assertEqual(self.reassign(reference).status_code, 409)

    def test_notifications_are_scoped_public_and_deduplicated(self):
        reference, _ = self.complete()
        self.assertEqual(self.worker_action(reference, "submit/", {"note": "retry", "before_photos": [uuid4()],
                                                                  "after_photos": [uuid4()]}).status_code, 404)
        receipts = self.send(self.citizen, "notifications/").data["results"]
        self.assertEqual({item["kind"] for item in receipts}, {"field_work_started", "field_completion_submitted"})
        for receipt in receipts:
            self.assertNotIn("assignment", receipt)
            self.assertNotIn("Internal", receipt["message"])
        self.assertEqual(self.send(self.neighbor, "notifications/").data["count"], 0)
        endpoint = f"notifications/{receipts[0]['id']}/read/"
        self.assertEqual(self.send(self.neighbor, endpoint, {}).status_code, 404)
        marked = self.send(self.citizen, endpoint, {}).data["read_at"]
        self.assertTrue(marked)
        self.assertEqual(self.send(self.citizen, endpoint, {}).data["read_at"], marked)
        event = models.GrievanceEvent.objects.get(kind="field_completion_submitted")
        fieldwork._notify(event, recipients=[self.citizen.pk, self.citizen.pk])
        self.assertEqual(models.Notification.objects.filter(event=event, recipient=self.citizen).count(), 1)

    def test_session_write_requires_csrf(self):
        browser = APIClient(enforce_csrf_checks=True)
        browser.force_login(self.officer)
        endpoint = API + self.grievance_url + "assignments/"
        self.assertEqual(browser.post(endpoint, {"worker_id": self.worker.pk}, format="json").status_code, 403)
        token = browser.get(API + "auth/csrf/").data["csrf_token"]
        response = browser.post(endpoint, {"worker_id": self.worker.pk}, format="json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, 201, response.data)


class SQLiteContention:
    def contend(self, winner, contender, verify, *, after_commit_error=fieldwork.AssignmentConflict):
        runner = connections["default"]
        settings = {**runner.settings_dict, "NAME": f"file:fieldwork-{uuid4().hex}?mode=memory&cache=shared"}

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

        opened = Event()
        outcomes = Queue()

        def run_contender():
            try:
                with isolated_connection() as physical:
                    outcomes.put(physical)
                    opened.set()
                    contender()
            except Exception as error:
                outcomes.put(error)
            else:
                outcomes.put(None)

        with isolated_connection() as keeper:
            runner.connection.backup(keeper)
            thread = Thread(target=run_contender, daemon=True)
            try:
                with transaction.atomic():
                    winner()
                    thread.start()
                    self.assertTrue(opened.wait(3))
                    thread.join(3)
                    self.assertFalse(thread.is_alive(), "SQLite contender did not finish during the held transaction")
            finally:
                if thread.ident is not None:
                    thread.join(3)
            self.assertIsNot(outcomes.get_nowait(), keeper)
            self.assertIsInstance(outcomes.get_nowait(), fieldwork.AssignmentConflict)
            with self.assertRaises(after_commit_error):
                contender()
            verify()


class FieldworkContentionTests(SQLiteContention, FieldworkFixtures, TransactionTestCase):
    def test_competing_offers_for_same_worker_commit_only_one_assignment(self):
        self.setUpTestData()
        self.route()
        first, second = self.reviewed(), self.reviewed()

        def verify():
            self.assertEqual(models.FieldAssignment.objects.filter(active_worker_key=self.worker.pk).count(), 1)
            self.assertEqual(models.GrievanceEvent.objects.filter(kind="assignment_offered").count(), 1)

        self.contend(lambda: fieldwork.offer(self.officer, first.reference, self.worker.pk),
                     lambda: fieldwork.offer(self.officer, second.reference, self.worker.pk), verify)

    def test_competing_reassignments_obey_expected_attempt(self):
        self.setUpTestData()
        self.route()
        grievance = self.reviewed()
        original = fieldwork.offer(self.officer, grievance.reference, self.worker.pk)

        def replacement_offer():
            return fieldwork.offer(self.officer, grievance.reference, self.replacement.pk,
                                   expected_assignment=original.reference, reason="Synthetic replacement")

        def verify():
            self.assertEqual(models.FieldAssignment.objects.filter(grievance=grievance).count(), 2)
            self.assertEqual(models.GrievanceEvent.objects.filter(kind="assignment_reassigned").count(), 1)
            self.assertEqual(models.FieldAssignment.objects.get(active_grievance_key=grievance.pk).worker_id,
                             self.replacement.pk)

        self.contend(replacement_offer, replacement_offer, verify)

    def test_offer_racing_role_change_cannot_assign_ineligible_worker(self):
        self.setUpTestData()
        self.route()
        grievance = self.reviewed()

        def verify():
            self.assertFalse(models.FieldAssignment.objects.exists())
            self.assertFalse(models.GrievanceEvent.objects.filter(kind="assignment_offered").exists())

        self.contend(lambda: change_user_role(self.worker, Role.OFFICER),
                     lambda: fieldwork.offer(self.officer, grievance.reference, self.worker.pk), verify,
                     after_commit_error=ValidationError)
