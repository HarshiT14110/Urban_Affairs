from functools import wraps
from hashlib import sha256
from sqlite3 import SQLITE_BUSY, SQLITE_LOCKED

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import IntegrityError, OperationalError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import APIException

from accounts.models import Role, User
from organization.models import MembershipPeriod

from . import models, services
from .models import AssignmentStatus as Assignment, GrievanceStatus as Grievance, PhotoStage


MAX_PHOTOS_PER_STAGE = 20


class AssignmentConflict(APIException):
    status_code = 409
    default_detail = "Assignment state changed. Refresh the grievance and try again."
    default_code = "assignment_conflict"


def workflow_write(operation):
    @wraps(operation)
    def write(*args, **kwargs):
        try:
            with transaction.atomic():
                return operation(*args, **kwargs)
        except IntegrityError as error:
            if any(key in str(error) for key in (
                "grv_assignment_worker_slot", "grv_assignment_grievance_slot",
                "grievances_fieldassignment.active_worker_key", "grievances_fieldassignment.active_grievance_key",
            )):
                raise AssignmentConflict("The grievance or worker already has an open assignment.") from error
            raise
        except OperationalError as error:
            sqlite_code = getattr(error.__cause__, "sqlite_errorcode", 0) & 0xFF
            if sqlite_code in (SQLITE_BUSY, SQLITE_LOCKED) or (error.args and error.args[0] in (1205, 1213)):
                raise AssignmentConflict() from error
            raise

    return write


def _scoped_periods():
    return MembershipPeriod.objects.filter(
        ended_at__isnull=True, membership__department__is_active=True,
        membership__department__jurisdiction__is_active=True,
        membership__department__jurisdiction__region__is_active=True,
    )


def worker_assignments(user):
    return models.FieldAssignment.objects.filter(
        worker=user, worker__role=Role.FIELD_WORKER, worker__is_active=True, ended_at__isnull=True,
        membership_period__in=_scoped_periods().filter(user=user),
        grievance__in=services.operational_grievances(user),
    )


def eligible_workers(grievance):
    if grievance.handling_department is None or grievance.handling_department.jurisdiction_id != grievance.handling_jurisdiction_id:
        return User.objects.none()
    periods = _scoped_periods().filter(membership__department_id=grievance.handling_department_id)
    occupied = models.FieldAssignment.objects.filter(ended_at__isnull=True).values("worker_id")
    return User.objects.filter(role=Role.FIELD_WORKER, is_active=True, pk__in=periods.values("user_id")).exclude(
        pk__in=occupied
    ).order_by("pk")


def _lock_users(officer_id, *worker_ids):
    # Account and membership writes also lock the user before touching assignments.
    candidates = {pk for pk in worker_ids if pk is not None}
    users = User.objects.select_for_update().filter(
        Q(pk=officer_id, role=Role.OFFICER) | Q(pk__in=candidates, role=Role.FIELD_WORKER)
    ).order_by("pk")
    return {user.pk: user for user in users}


def _require_role(user, role):
    if user is None or not user.is_active or user.role != role:
        raise PermissionDenied("This action is unavailable to your role.")


def _lock_grievance(reference=None, *, pk=None):
    lookup = {"pk": pk} if pk is not None else {"reference": reference}
    return get_object_or_404(models.Grievance.objects.select_for_update(), **lookup)


def _officer_grievance(officer, reference):
    _require_role(officer, Role.OFFICER)
    return get_object_or_404(services.accessible_grievances(officer).select_for_update(of=("self",)), reference=reference)


def _current_attempt(grievance):
    return grievance.assignments.select_for_update().order_by("-id").first()


def _worker_attempt(actor, reference):
    identity = User.objects.select_for_update().filter(pk=actor.pk).first()
    _require_role(identity, Role.FIELD_WORKER)
    scoped = worker_assignments(identity)
    attempt = get_object_or_404(scoped.only("grievance_id"), reference=reference)
    grievance = _lock_grievance(pk=attempt.grievance_id)
    attempt = get_object_or_404(scoped.select_for_update(of=("self",)), pk=attempt.pk)
    return identity, grievance, attempt


def _notify(event, *, recipients=()):
    for recipient in set(recipients):
        models.Notification.objects.get_or_create(recipient_id=recipient, event=event)


def _department_officers(grievance):
    return _scoped_periods().filter(
        membership__department_id=grievance.handling_department_id, user__role=Role.OFFICER, user__is_active=True,
    ).values_list("user_id", flat=True)


def _record(grievance, attempt, kind, *, actor=None, status=None, note="", public=False, recipients=(),
            verification=None, resolution=None, routing_transfer=None):
    previous = grievance.status
    if status is not None and status != previous:
        grievance.status = status
        grievance.save(update_fields=["status"])
    event = services._event(grievance, kind, actor, previous=previous, message=note,
                            assignment=attempt, citizen_visible=public, verification=verification,
                            resolution=resolution, routing_transfer=routing_transfer)
    _notify(event, recipients=recipients)
    return event


def _required_note(note):
    note = note.strip()
    if not note:
        raise ValidationError("Provide a nonblank note or reason.")
    return note


@workflow_write
def offer(actor, reference, worker_id, *, expected_assignment=None, reason=""):
    # Lock the departing worker too. A stale expected reference cannot authorize a write.
    previous_worker = None
    if expected_assignment is not None:
        previous_worker = models.FieldAssignment.objects.filter(
            grievance__reference=reference, reference=expected_assignment, ended_at__isnull=True,
        ).values_list("worker_id", flat=True).first()
    users = _lock_users(actor.pk, worker_id, previous_worker)
    officer = users.get(actor.pk)
    grievance = _officer_grievance(officer, reference)
    prior = _current_attempt(grievance)
    if expected_assignment is None:
        if prior is not None or grievance.status != Grievance.REVIEWED:
            raise AssignmentConflict("Initial assignment requires a reviewed grievance with no previous attempt.")
    else:
        reason = _required_note(reason)
        if (prior is None or prior.reference != expected_assignment
                or (prior.ended_at is None and prior.worker_id not in users)):
            raise AssignmentConflict()
        before_start = (prior.status, grievance.status) in (
            (Assignment.OFFERED, Grievance.FIELD_OFFERED), (Assignment.ACCEPTED, Grievance.FIELD_ACCEPTED),
        )
        in_triage = (grievance.status == Grievance.FIELD_TRIAGE and prior.status in (
            Assignment.DECLINED, Assignment.INTERRUPTED, Assignment.SUBMITTED,
        )) or (grievance.status == Grievance.REOPENED and prior.status == Assignment.SUBMITTED)
        if not (before_start or in_triage):
            raise AssignmentConflict("This attempt cannot be reassigned at its current stage.")

    worker = users.get(worker_id)
    period = _scoped_periods().filter(user_id=worker_id, membership__department_id=grievance.handling_department_id).first()
    if worker is None or not worker.is_active or worker.role != Role.FIELD_WORKER or period is None:
        raise ValidationError({"worker_id": "Choose an eligible Field Worker in this department and jurisdiction."})
    if models.FieldAssignment.objects.filter(active_worker_key=worker.pk).exists():
        raise AssignmentConflict("This Field Worker already has an open assignment.")
    if prior is not None and prior.ended_at is None:
        prior._transition(Assignment.SUPERSEDED, now=timezone.now())
    attempt = models.FieldAssignment.objects.create(
        grievance=grievance, worker=worker, membership_period=period, assigned_by=officer, previous=prior,
    )
    if prior is not None:
        _record(grievance, prior, "assignment_reassigned", actor=officer, note=reason)
    _record(grievance, attempt, "assignment_offered", actor=officer, status=Grievance.FIELD_OFFERED,
            recipients=[worker.pk])
    return attempt


@workflow_write
def respond(actor, reference, *, accept, reason=""):
    worker, grievance, attempt = _worker_attempt(actor, reference)
    if attempt.status != Assignment.OFFERED or grievance.status != Grievance.FIELD_OFFERED:
        raise AssignmentConflict("Only an outstanding offer can be accepted or declined.")
    if accept:
        attempt._transition(Assignment.ACCEPTED, now=timezone.now())
        _record(grievance, attempt, "assignment_accepted", actor=worker, status=Grievance.FIELD_ACCEPTED)
    else:
        note = _required_note(reason)
        attempt._transition(Assignment.DECLINED, now=timezone.now())
        _record(grievance, attempt, "assignment_declined", actor=worker, status=Grievance.FIELD_TRIAGE,
                note=note, recipients=_department_officers(grievance))
    return attempt


@workflow_write
def upload_photo(actor, reference, *, stage, file):
    worker, grievance, attempt = _worker_attempt(actor, reference)
    valid_stage = ((stage == PhotoStage.BEFORE and attempt.status == Assignment.ACCEPTED)
                   or (stage == PhotoStage.AFTER and attempt.status == Assignment.IN_PROGRESS))
    if not valid_stage:
        raise AssignmentConflict("Before photos require an accepted assignment. After photos require work in progress.")
    if attempt.photos.filter(stage=stage).count() >= MAX_PHOTOS_PER_STAGE:
        raise ValidationError({"stage": "The photo limit for this stage has been reached."})
    data, media_type = services.read_evidence(file)
    if media_type not in ("image/png", "image/jpeg"):
        raise ValidationError({"file": "Upload a PNG or JPEG photo."})
    if attempt.previous_id and models.AssignmentEvidence.objects.filter(
        assignment__grievance=grievance, upload__digest=sha256(data).hexdigest(),
    ).exclude(assignment=attempt).exists():
        raise ValidationError({"file": "Upload a fresh photo. This file was used in an earlier assignment."})
    upload = services.store_evidence(worker, data, media_type, grievance=grievance)
    return models.AssignmentEvidence.objects.create(assignment=attempt, upload=upload, stage=stage)


@workflow_write
def start(actor, reference):
    worker, grievance, attempt = _worker_attempt(actor, reference)
    if attempt.status != Assignment.ACCEPTED or grievance.status != Grievance.FIELD_ACCEPTED:
        raise AssignmentConflict("Only an accepted assignment can be started.")
    if not attempt.photos.filter(stage=PhotoStage.BEFORE, upload__owner=worker).exists():
        raise ValidationError({"before_photos": "Upload a before photo on this assignment before starting work."})
    attempt._transition(Assignment.IN_PROGRESS, now=timezone.now())
    _record(grievance, attempt, "field_work_started", actor=worker, status=Grievance.FIELD_IN_PROGRESS,
            note="Field work started.", public=True, recipients=[grievance.citizen_id])
    return attempt


@workflow_write
def progress(actor, reference, note):
    worker, grievance, attempt = _worker_attempt(actor, reference)
    if attempt.status != Assignment.IN_PROGRESS or grievance.status != Grievance.FIELD_IN_PROGRESS:
        raise AssignmentConflict("Progress updates require work in progress.")
    _record(grievance, attempt, "field_progress", actor=worker, note=_required_note(note))
    return attempt


def _selected_photos(attempt, worker, before_photos, after_photos):
    references = set(before_photos) | set(after_photos)
    if not before_photos or not after_photos or len(references) != len(before_photos) + len(after_photos):
        raise ValidationError("Select distinct before and after photo references from this assignment.")
    photos = list(attempt.photos.select_related("upload").filter(upload__reference__in=references,
                                                               upload__owner=worker,
                                                               upload__grievance_id=attempt.grievance_id))
    before = {photo.upload.reference for photo in photos if photo.stage == PhotoStage.BEFORE
              and photo.upload.created_at <= attempt.started_at}
    after = {photo.upload.reference for photo in photos if photo.stage == PhotoStage.AFTER
             and photo.upload.created_at >= attempt.started_at}
    if before != set(before_photos) or after != set(after_photos):
        raise ValidationError("Use this assignment's own photos uploaded at the correct work stage.")
    if len({photo.upload.digest for photo in photos}) != len(photos):
        raise ValidationError("Selected photos must contain distinct images.")
    return photos


@workflow_write
def submit_completion(actor, reference, *, note, before_photos, after_photos):
    worker, grievance, attempt = _worker_attempt(actor, reference)
    if attempt.status != Assignment.IN_PROGRESS or grievance.status != Grievance.FIELD_IN_PROGRESS:
        raise AssignmentConflict("Completion requires work in progress.")
    photos = _selected_photos(attempt, worker, before_photos, after_photos)
    completion = models.CompletionSubmission.objects.create(assignment=attempt, note=_required_note(note))
    for photo in photos:
        models.CompletionPhoto.objects.create(submission=completion, evidence=photo)
    attempt._transition(Assignment.SUBMITTED, now=timezone.now())
    _record(grievance, attempt, "field_completion_submitted", actor=worker, status=Grievance.AWAITING_VERIFICATION,
            note="Field work was submitted for Officer verification.", public=True,
            recipients=[grievance.citizen_id, *_department_officers(grievance)])
    return attempt


def interrupt_open_assignment(worker, *, reason, actor=None):
    """Called inside the account or membership transaction with the worker row locked."""
    open_attempt = models.FieldAssignment.objects.filter(active_worker_key=worker.pk)
    grievance_id = open_attempt.values_list("grievance_id", flat=True).first()
    if grievance_id is None:
        return
    grievance = _lock_grievance(pk=grievance_id)
    attempt = open_attempt.select_for_update().get(grievance=grievance)
    attempt._transition(Assignment.INTERRUPTED, now=timezone.now())
    _record(grievance, attempt, "assignment_interrupted", actor=actor, status=Grievance.FIELD_TRIAGE,
            note=reason, recipients=_department_officers(grievance))
