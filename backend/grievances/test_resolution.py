from io import BytesIO
from struct import pack
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4
from zlib import compress, crc32

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.test import SimpleTestCase, TestCase, TransactionTestCase
from rest_framework.test import APIClient

from . import fieldwork, models, resolution
from .photo_publication import citizen_photo_copy
from .test_fieldwork import API, PHOTO_SIGNATURE, FieldworkFixtures, SQLiteContention


CHECKLIST = {"notes_reviewed": True, "evidence_reviewed": True, "addresses_grievance": True}


def png_chunk(kind, data):
    return pack(">I", len(data)) + kind + data + pack(">I", crc32(kind + data))


def photo_bytes(color, *, comment=b"Sensitive worker metadata"):
    return (PHOTO_SIGNATURE + png_chunk(b"IHDR", pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
            + png_chunk(b"tEXt", b"Comment\0" + comment) + png_chunk(b"IDAT", compress(b"\0" + bytes(color)))
            + png_chunk(b"IEND", b""))


class ResolutionFixtures(FieldworkFixtures):
    def submit_fieldwork(self, grievance, *, officer=None, worker=None, previous=None):
        officer, worker = officer or self.officer, worker or self.worker
        args = {"expected_assignment": previous, "reason": "Start a fresh attempt"} if previous else {}
        attempt = fieldwork.offer(officer, grievance.reference, worker.pk, **args)
        fieldwork.respond(worker, attempt.reference, accept=True)
        before = fieldwork.upload_photo(worker, attempt.reference, stage="before",
                                        file=SimpleUploadedFile("before.png", photo_bytes((120, 80, attempt.pk % 256))))
        fieldwork.start(worker, attempt.reference)
        after = fieldwork.upload_photo(worker, attempt.reference, stage="after",
                                       file=SimpleUploadedFile("after.png", photo_bytes((20, 50, attempt.pk % 256))))
        fieldwork.submit_completion(worker, attempt.reference, note="Private completion note", before_photos=[before.upload.reference],
                                   after_photos=[after.upload.reference])
        return models.CompletionSubmission.objects.get(assignment=attempt), before.upload.reference, after.upload.reference


class ResolutionTests(ResolutionFixtures, TestCase):
    def setUp(self):
        self.client = APIClient()
        self.route()
        self.grievance = self.reviewed()
        self.completion, self.before, self.after = self.submit_fieldwork(self.grievance)
        self.case = f"grievances/{self.grievance.reference}/"
        self.approval = {"expected_completion": self.completion.pk, "checklist": CHECKLIST,
                         "summary": "The reported obstruction was cleared.", "photo_refs": [str(self.after)]}

    def send(self, actor, endpoint, data=None):
        self.client.force_authenticate(actor)
        if data is None:
            return self.client.get(API + endpoint)
        return self.client.post(API + endpoint, data, format="json")

    def approve(self, **overrides):
        response = self.send(self.officer, self.case + "verification/approve/", self.approval | overrides)
        self.assertEqual(response.status_code, 200, response.data)
        return response.data["reference"]

    def citizen_response(self, verification, *, reject=False, reason="The issue persists.", actor=None):
        endpoint = self.case + ("resolution/reject/" if reject else "resolution/confirm/")
        data = {"expected_verification": str(verification)}
        if reject:
            data["reason"] = reason
        return self.send(actor or self.citizen, endpoint, data)

    def transfer_request(self, reopening):
        return {"expected_resolution": reopening, "target_jurisdiction": self.other_scope.pk,
                "target_department": self.other_department.pk, "reason": "Private authority handover reason"}

    def deactivate_original_department(self):
        self.department.is_active = False
        self.department.save(update_fields=["is_active"])

    def test_verification_auth_scope_exact_submission_and_checklist(self):
        endpoint = self.case + "verification/approve/"
        for actor in (None, self.admin, self.citizen, self.worker):
            self.assertEqual(self.send(actor, endpoint, self.approval).status_code, 403)
        self.assertEqual(self.send(self.other_officer, endpoint, self.approval).status_code, 404)
        self.assertEqual(self.send(self.officer, endpoint, self.approval | {"expected_completion": self.completion.pk + 99}).status_code,
                         409)
        fields = self.approval | {"checklist": CHECKLIST | {"addresses_grievance": False}}
        self.assertEqual(self.send(self.officer, endpoint, fields).status_code, 400)
        detail = self.send(self.officer, self.case + "verification/").data
        self.assertEqual(detail["completion"]["id"], self.completion.pk)
        self.assertEqual(len(detail["completion"]["photos"]), 2)
        self.assertIsNone(detail["verification"])
        self.assertEqual(self.send(self.citizen, self.case + "verification/").status_code, 403)

    def test_approval_and_confirmation_are_idempotent_and_do_not_change_sla(self):
        snapshot = models.GrievanceSLA.objects.filter(grievance=self.grievance).values().get()
        approval = self.approve()
        self.assertEqual(approval, self.approve())
        self.assertEqual(self.grievance.events.filter(kind="resolution_verified").count(), 1)
        self.assertEqual(self.send(self.citizen, self.case + "resolution/").data["actionable"], True)
        self.assertEqual(self.citizen_response(approval, actor=self.neighbor).status_code, 404)
        self.assertEqual(self.citizen_response(approval, actor=self.officer).status_code, 403)
        closed = self.citizen_response(approval)
        self.assertEqual(closed.status_code, 200, closed.data)
        self.assertEqual(closed.data["closed_at"], closed.data["decided_at"])
        self.assertEqual(self.citizen_response(approval).data, closed.data)
        self.assertEqual(self.citizen_response(approval, reject=True).status_code, 409)
        self.grievance.refresh_from_db()
        self.assertEqual(self.grievance.status, models.GrievanceStatus.CLOSED)
        self.assertEqual(models.GrievanceSLA.objects.filter(grievance=self.grievance).values().get(), snapshot)
        self.assertEqual(self.grievance.events.filter(kind="resolution_confirmed").count(), 1)
        self.assertEqual(self.send(self.citizen, self.case + "resolution/").data["actionable"], False)
        self.assertEqual(self.send(self.officer, self.case + "assignments/reassign/", {
            "expected_assignment": self.completion.assignment.reference, "worker_id": self.worker.pk, "reason": "Reopen",
        }).status_code, 409)

    def test_selected_photo_is_a_private_scrubbed_copy_for_only_the_reporting_citizen(self):
        self.approve()
        result = self.send(self.citizen, self.case + "resolution/")
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(set(result.data), {"reference", "summary", "submitted_at", "verified_at", "photos", "actionable", "response"})
        photo, = result.data["photos"]
        self.assertEqual((photo["reference"], photo["stage"]), (str(self.after), "after"))
        endpoint = photo["url"].split(API, 1)[1]
        download = self.send(self.citizen, endpoint)
        self.assertEqual(download.status_code, 200)
        self.assertEqual(download["Cache-Control"], "private, no-store")
        self.assertEqual(download["Content-Type"], "image/png")
        self.assertNotIn(b"Sensitive worker metadata", download.content)
        original = self.send(self.officer, f"grievance-evidence/{self.after}/")
        self.assertIn(b"Sensitive worker metadata", original.content)
        self.assertEqual(self.send(self.citizen, f"grievance-evidence/{self.after}/").status_code, 404)
        self.assertEqual(self.send(self.citizen, endpoint.replace(str(self.after), str(self.before))).status_code, 404)
        self.assertEqual(self.send(self.citizen, endpoint.replace(str(self.grievance.reference), str(uuid4()))).status_code, 404)
        self.assertEqual(self.send(self.neighbor, endpoint).status_code, 404)
        self.assertNotIn("worker", photo)

    def test_publication_rejects_foreign_or_malformed_photo_and_rolls_back(self):
        another = self.reviewed()
        _, _, foreign_photo = self.submit_fieldwork(another)
        endpoint = self.case + "verification/approve/"
        self.assertEqual(self.send(self.officer, endpoint, self.approval | {"photo_refs": [str(foreign_photo)]}).status_code, 400)
        with patch("grievances.resolution.citizen_photo_copy", side_effect=ValidationError("Invalid copy")):
            self.assertEqual(self.send(self.officer, endpoint, self.approval).status_code, 400)
        self.assertFalse(models.CompletionVerification.objects.exists())
        self.assertFalse(self.grievance.events.filter(kind="resolution_verified").exists())

    def test_correction_leaves_old_evidence_and_requires_explicit_new_attempt(self):
        endpoint = self.case + "assignments/request-correction/"
        fields = {"expected_completion": self.completion.pk, "reason": "Private correction instructions"}
        self.assertEqual(self.send(self.officer, endpoint, fields | {"reason": "  "}).status_code, 400)
        returned = self.send(self.officer, endpoint, fields)
        self.assertEqual(returned.status_code, 200, returned.data)
        self.assertEqual(self.send(self.officer, endpoint, fields).data, returned.data)
        self.assertEqual(self.send(self.officer, self.case + "verification/approve/", self.approval).status_code, 409)
        self.assertEqual(self.grievance.assignments.count(), 1)
        self.assertFalse(self.grievance.assignments.filter(ended_at__isnull=True).exists())
        self.assertEqual(self.send(self.citizen, self.case + "resolution/").status_code, 404)
        new, _, _ = self.submit_fieldwork(self.grievance, previous=self.completion.assignment.reference)
        self.assertNotEqual(new.pk, self.completion.pk)
        self.assertEqual(self.completion.photos.count(), 2)
        self.assertEqual(self.send(self.officer, endpoint, fields).status_code, 409)
        self.assertEqual(self.send(self.officer, self.case + "verification/approve/",
                                   self.approval | {"expected_completion": new.pk}).status_code, 400)
        self.approve(expected_completion=new.pk, photo_refs=[])
        citizen = str(self.send(self.citizen, self.case + "history/").data)
        self.assertNotIn("Private correction instructions", citizen)
        self.assertNotIn("Private completion note", citizen)
        self.assertIn("Private correction instructions", str(self.send(self.officer, self.case + "history/").data))

    def test_rejection_reopens_and_stale_response_cannot_affect_new_attempt(self):
        verified = self.approve()
        self.assertEqual(self.citizen_response(verified, reject=True, reason="  ").status_code, 400)
        reopened = self.citizen_response(verified, reject=True, reason="Private resident account")
        self.assertEqual(reopened.status_code, 200, reopened.data)
        self.assertEqual(self.citizen_response(verified, reject=True, reason="Private resident account").data, reopened.data)
        self.assertEqual(self.citizen_response(verified).status_code, 409)
        queue = self.send(self.officer, "officer/grievances/fieldwork/").data["results"]
        self.assertEqual(queue[0]["status"], "reopened")
        self.assertEqual(self.grievance.assignments.count(), 1)
        self.assertNotIn("Private resident account", str(self.send(self.citizen, self.case + "history/").data))
        self.assertNotIn("Private resident account", str(self.send(self.officer, "notifications/").data))
        fresh, _, _ = self.submit_fieldwork(self.grievance, previous=self.completion.assignment.reference)
        self.assertEqual(self.citizen_response(verified, reject=True, reason="Private resident account").status_code, 409)
        fresh_verification = self.approve(expected_completion=fresh.pk, photo_refs=[])
        self.assertEqual(self.citizen_response(fresh_verification).status_code, 200)
        self.assertEqual(self.grievance.events.filter(kind="resolution_rejected").count(), 1)

    def test_reuploading_the_same_historical_photo_does_not_count_as_fresh_evidence(self):
        verified = self.approve()
        self.assertEqual(self.citizen_response(verified, reject=True).status_code, 200)
        next_attempt = fieldwork.offer(self.officer, self.grievance.reference, self.replacement.pk,
                                      expected_assignment=self.completion.assignment.reference, reason="New attempt")
        fieldwork.respond(self.replacement, next_attempt.reference, accept=True)
        old = models.EvidenceUpload.objects.get(reference=self.before)
        copy = SimpleUploadedFile("reused.png", bytes(old.content.data))
        with self.assertRaisesMessage(ValidationError, "Upload a fresh photo"):
            fieldwork.upload_photo(self.replacement, next_attempt.reference, stage="before", file=copy)
        self.assertFalse(next_attempt.photos.exists())

    def test_inactive_department_records_admin_review_and_transfers_without_overwriting_old_scope(self):
        approval = self.approve()
        snapshot = models.GrievanceSLA.objects.filter(grievance=self.grievance).values().get()
        self.deactivate_original_department()
        rejected = self.citizen_response(approval, reject=True)
        self.assertEqual(rejected.status_code, 200, rejected.data)
        route = f"admin/{self.case}routing-transfers/"
        queue = self.send(self.admin, "admin/grievances/reopened-scope-review/").data
        self.assertEqual(queue["count"], 1)
        self.assertEqual(queue["results"][0]["expected_resolution"], rejected.data["reference"])
        self.assertIsNone(queue["results"][0]["expected_transfer"])
        self.assertEqual(models.Notification.objects.filter(recipient=self.admin, event__kind="reopened_scope_review").count(), 1)
        payload = self.transfer_request(rejected.data["reference"])
        self.assertEqual(self.send(self.other_officer, route, payload).status_code, 403)
        self.assertEqual(self.send(self.admin, route, payload | {"reason": " "}).status_code, 400)
        self.assertEqual(self.send(self.admin, route, payload | {"target_jurisdiction": self.jurisdiction.pk}).status_code, 400)
        self.assertEqual(self.send(self.admin, route, payload | {"expected_resolution": str(uuid4())}).status_code, 409)
        moved = self.send(self.admin, route, payload)
        self.assertEqual(moved.status_code, 200, moved.data)
        self.assertEqual(self.send(self.admin, route, payload).data, moved.data)
        self.assertEqual(self.send(self.admin, route, payload | {"reason": "Different reason"}).status_code, 409)
        self.assertEqual(self.send(self.admin, "admin/grievances/reopened-scope-review/").data["count"], 0)
        self.grievance.refresh_from_db()
        self.assertEqual((self.grievance.department_id, self.grievance.jurisdiction_id), (self.department.pk, self.jurisdiction.pk))
        self.assertEqual(self.grievance.handling_department_id, self.other_department.pk)
        self.assertEqual(self.grievance.handling_jurisdiction_id, self.other_scope.pk)
        self.assertEqual(self.grievance.assignments.count(), 1)
        self.assertEqual(models.GrievanceSLA.objects.filter(grievance=self.grievance).values().get(), snapshot)
        self.department.is_active = True
        self.department.save(update_fields=["is_active"])
        self.assertEqual(self.send(self.officer, self.case).status_code, 404)
        self.assertEqual(self.send(self.other_officer, f"grievance-evidence/{self.after}/").status_code, 404)
        self.assertEqual(self.send(self.other_officer, self.case + "assignments/").data["count"], 0)
        transferred_case = self.send(self.other_officer, self.case).data
        self.assertEqual(transferred_case["fieldwork_anchor"], str(self.completion.assignment.reference))
        with self.assertRaises(ValidationError):
            fieldwork.offer(self.other_officer, self.grievance.reference, self.worker.pk,
                            expected_assignment=self.completion.assignment.reference, reason="Out of jurisdiction")
        fresh, _, _ = self.submit_fieldwork(self.grievance, officer=self.other_officer, worker=self.outsider,
                                           previous=self.completion.assignment.reference)
        verified = self.send(self.other_officer, self.case + "verification/approve/",
                             self.approval | {"expected_completion": fresh.pk, "photo_refs": []})
        self.assertEqual(verified.status_code, 200, verified.data)
        self.assertEqual(fresh.assignment.membership_period.membership.department_id, self.other_department.pk)

    def test_inactive_jurisdiction_flags_review_and_inactive_target_is_rejected(self):
        approval = self.approve()
        self.jurisdiction.is_active = False
        self.jurisdiction.save(update_fields=["is_active"])
        rejected = self.citizen_response(approval, reject=True)
        self.assertEqual(rejected.status_code, 200, rejected.data)
        self.assertEqual(self.send(self.admin, "admin/grievances/reopened-scope-review/").data["count"], 1)
        self.other_scope.is_active = False
        self.other_scope.save(update_fields=["is_active"])
        result = self.send(self.admin, f"admin/{self.case}routing-transfers/", self.transfer_request(rejected.data["reference"]))
        self.assertEqual(result.status_code, 400, result.data)
        self.assertFalse(models.RoutingTransfer.objects.exists())

    def test_active_scope_cannot_be_transferred_and_approval_requires_no_response_timer(self):
        approval = self.approve()
        self.grievance.refresh_from_db()
        self.assertEqual(self.grievance.status, models.GrievanceStatus.AWAITING_CITIZEN)
        self.assertFalse(models.CitizenResolutionDecision.objects.exists())
        rejected = self.citizen_response(approval, reject=True)
        self.assertEqual(self.send(self.admin, "admin/grievances/reopened-scope-review/").data["count"], 0)
        result = self.send(self.admin, f"admin/{self.case}routing-transfers/", self.transfer_request(rejected.data["reference"]))
        self.assertEqual(result.status_code, 409, result.data)

    def test_second_authorized_transfer_preserves_the_first_revision(self):
        approval = self.approve()
        self.deactivate_original_department()
        rejected = self.citizen_response(approval, reject=True)
        route = f"admin/{self.case}routing-transfers/"
        first = self.send(self.admin, route, self.transfer_request(rejected.data["reference"]))
        self.assertEqual(first.status_code, 200, first.data)
        self.other_department.is_active = False
        self.other_department.save(update_fields=["is_active"])
        self.department.is_active = True
        self.department.save(update_fields=["is_active"])
        queued = self.send(self.admin, "admin/grievances/reopened-scope-review/").data["results"]
        self.assertEqual(queued[0]["expected_transfer"], first.data["reference"])
        payload = {"expected_resolution": rejected.data["reference"], "target_jurisdiction": self.jurisdiction.pk,
                   "target_department": self.department.pk, "reason": "Original authority restored"}
        self.assertEqual(self.send(self.admin, route, payload).status_code, 409)
        second = self.send(self.admin, route, payload | {"expected_transfer": first.data["reference"]})
        self.assertEqual(second.status_code, 200, second.data)
        self.assertEqual(second.data["revision"], 2)
        history = self.send(self.admin, route).data["results"]
        self.assertEqual(history[0], first.data)
        self.assertEqual(history[1]["from_department"], self.other_department.pk)
        self.assertEqual(history[1]["target_department"], self.department.pk)

    def test_missing_sla_stays_missing_through_verification_and_closure(self):
        models.SLAPolicy.objects.update(is_active=False)
        self.grievance = self.reviewed()
        self.case = f"grievances/{self.grievance.reference}/"
        completed, _, _ = self.submit_fieldwork(self.grievance)
        approval = self.approve(expected_completion=completed.pk, photo_refs=[])
        self.assertEqual(self.citizen_response(approval).status_code, 200)
        self.assertFalse(models.GrievanceSLA.objects.filter(grievance=self.grievance).exists())
        self.grievance.refresh_from_db()
        self.assertTrue(self.grievance.sla_review_required)

    def test_notification_failure_rolls_back_verification_and_publication(self):
        with patch.object(models.Notification.objects, "get_or_create", side_effect=RuntimeError("inbox unavailable")):
            with self.assertRaisesMessage(RuntimeError, "inbox unavailable"):
                resolution.verify(self.officer, self.grievance.reference, outcome=models.VerificationOutcome.APPROVED,
                                  expected_completion=self.completion.pk, checklist=CHECKLIST,
                                  summary="Finished", photo_refs=[self.after])
        self.assertFalse(models.CompletionVerification.objects.exists())
        self.assertFalse(models.PublishedCompletionPhoto.objects.exists())
        self.grievance.refresh_from_db()
        self.assertEqual(self.grievance.status, models.GrievanceStatus.AWAITING_VERIFICATION)
        self.approve()
        notice = models.Notification.objects.filter(recipient=self.citizen, event__kind="resolution_verified")
        self.assertEqual(notice.count(), 1)

    def test_constraints_and_csrf(self):
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.officer)
        url = API + self.case + "verification/approve/"
        self.assertEqual(client.post(url, self.approval, format="json").status_code, 403)
        token = client.get(API + "auth/csrf/").data["csrf_token"]
        self.assertEqual(client.post(url, self.approval, format="json", HTTP_X_CSRFTOKEN=token).status_code, 200)
        verification = models.CompletionVerification.objects.get()
        with self.assertRaises(ValidationError):
            verification.save()
        with self.assertRaises(IntegrityError), transaction.atomic():
            models.CitizenResolutionDecision.objects.create(verification=verification, citizen=self.citizen,
                                                           outcome=models.ResolutionOutcome.REJECTED, reason="")


class ResolutionContentionTests(SQLiteContention, ResolutionFixtures, TransactionTestCase):
    def prepare(self):
        self.setUpTestData()
        self.route()
        grievance = self.reviewed()
        completion, _, _ = self.submit_fieldwork(grievance)
        return grievance, completion

    def test_approval_and_correction_cannot_both_commit(self):
        grievance, completion = self.prepare()

        def approve():
            return resolution.verify(self.officer, grievance.reference, outcome=models.VerificationOutcome.APPROVED,
                                     expected_completion=completion.pk, checklist=CHECKLIST, summary="Corrected")

        def correct():
            return resolution.verify(self.officer, grievance.reference, outcome=models.VerificationOutcome.CORRECTION,
                                     expected_completion=completion.pk, reason="Insufficient work")

        def verify():
            self.assertEqual(models.CompletionVerification.objects.count(), 1)
            self.assertEqual(models.Notification.objects.filter(event__kind="resolution_verified").count(), 1)

        self.contend(approve, correct, verify)

    def test_confirmation_and_rejection_cannot_both_commit(self):
        grievance, completion = self.prepare()
        approved = resolution.verify(self.officer, grievance.reference, outcome=models.VerificationOutcome.APPROVED,
                                     expected_completion=completion.pk, checklist=CHECKLIST, summary="Corrected")

        def confirm():
            return resolution.respond(self.citizen, grievance.reference, expected_verification=approved.reference,
                                      outcome=models.ResolutionOutcome.CONFIRMED)

        def reject():
            return resolution.respond(self.citizen, grievance.reference, expected_verification=approved.reference,
                                      outcome=models.ResolutionOutcome.REJECTED, reason="Work incomplete")

        def verify():
            self.assertEqual(models.CitizenResolutionDecision.objects.count(), 1)
            self.assertEqual(models.Grievance.objects.get(pk=grievance.pk).status, models.GrievanceStatus.CLOSED)

        self.contend(confirm, reject, verify)

    def test_competing_transfer_requests_commit_one_routing_revision(self):
        grievance, completion = self.prepare()
        approved = resolution.verify(self.officer, grievance.reference, outcome=models.VerificationOutcome.APPROVED,
                                     expected_completion=completion.pk, checklist=CHECKLIST, summary="Corrected")
        self.department.is_active = False
        self.department.save(update_fields=["is_active"])
        rejected = resolution.respond(self.citizen, grievance.reference, expected_verification=approved.reference,
                                       outcome=models.ResolutionOutcome.REJECTED, reason="Work incomplete")

        def transfer(reason):
            return resolution.authorize_transfer(self.admin, grievance.reference, expected_resolution=rejected.reference,
                                                 target_jurisdiction=self.other_scope.pk,
                                                 target_department=self.other_department.pk, reason=reason)

        def verify():
            self.assertEqual(models.RoutingTransfer.objects.count(), 1)
            self.assertEqual(models.Grievance.objects.get(pk=grievance.pk).handling_department_id, self.other_department.pk)
            self.assertEqual(models.GrievanceEvent.objects.filter(kind="routing_transfer_authorized").count(), 1)

        self.contend(lambda: transfer("Authorized transfer"), lambda: transfer("Competing request"), verify)


class PublicationTests(SimpleTestCase):
    def test_png_drops_metadata_and_rejects_trailing_or_corrupt_data(self):
        original = photo_bytes((0, 0, 0), comment=b"Author details")
        upload = SimpleNamespace(media_type="image/png", content=SimpleNamespace(data=original))
        self.assertNotIn(b"Author details", citizen_photo_copy(upload))
        self.assertTrue(citizen_photo_copy(upload).endswith(png_chunk(b"IEND", b"")))
        for invalid in (original + b"trailer", original[:-1], PHOTO_SIGNATURE):
            upload.content.data = invalid
            with self.assertRaises(ValidationError):
                citizen_photo_copy(upload)

    def test_jpeg_drops_application_and_comment_segments_even_between_scans(self):
        def segment(marker, payload):
            return bytes((255, marker)) + pack(">H", len(payload) + 2) + payload

        source = BytesIO()
        source.write(b"\xff\xd8" + segment(0xE1, b"Exif\0\0private GPS and camera identity"))
        source.write(segment(0xC0, b"frame") + segment(0xDA, b"scan") + b"\x12\xff\x00\x34")
        source.write(segment(0xFE, b"staff comment") + segment(0xDA, b"second scan") + b"\x22\xff\xd9")
        upload = SimpleNamespace(media_type="image/jpeg", content=SimpleNamespace(data=source.getvalue()))
        public = citizen_photo_copy(upload)
        self.assertIn(b"\x12\xff\x00\x34", public)
        self.assertNotIn(b"private GPS", public)
        self.assertNotIn(b"staff comment", public)
