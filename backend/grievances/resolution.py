from django.core.exceptions import ValidationError
from django.shortcuts import get_object_or_404

from accounts.models import Role, User
from organization.models import Department, OperatingJurisdiction

from . import fieldwork, models, services
from .fieldwork import AssignmentConflict, workflow_write
from .models import GrievanceStatus as Grievance, ResolutionOutcome, VerificationOutcome
from .photo_publication import citizen_photo_copy


CHECKLIST_FIELDS = ("notes_reviewed", "evidence_reviewed", "addresses_grievance")


def _current_completion(grievance):
    attempt = fieldwork._current_attempt(grievance)
    if attempt is None or attempt.status != models.AssignmentStatus.SUBMITTED:
        raise AssignmentConflict("A current completion submission is required.")
    completion = models.CompletionSubmission.objects.filter(assignment=attempt).first()
    if completion is None:
        raise AssignmentConflict("A current completion submission is required.")
    return attempt, completion


def _manifest(completion, attempt):
    photos = list(completion.photos.select_related("evidence__upload").filter(
        evidence__upload__content__isnull=False,
    ))
    if (not completion.note.strip() or {photo.evidence.stage for photo in photos} != set(models.PhotoStage.values)
            or len(photos) != completion.photos.count()):
        raise ValidationError("The submitted completion requires notes and both photo stages.")
    for photo in photos:
        evidence = photo.evidence
        upload = evidence.upload
        if (evidence.assignment_id != attempt.pk or upload.owner_id != attempt.worker_id
                or upload.grievance_id != attempt.grievance_id or upload.media_type not in ("image/png", "image/jpeg")
                or (evidence.stage == models.PhotoStage.BEFORE and upload.created_at > attempt.started_at)
                or (evidence.stage == models.PhotoStage.AFTER and upload.created_at < attempt.started_at)):
            raise ValidationError("The submitted photos do not match this assignment and its work stages.")
    return {photo.evidence.upload.reference: photo for photo in photos}


@workflow_write
def verify(actor, reference, *, outcome, expected_completion=None, expected_assignment=None, checklist=None,
           summary="", reason="", photo_refs=()):
    officer = services.lock_actor(actor, Role.OFFICER)
    grievance = fieldwork._officer_grievance(officer, reference)
    attempt, completion = _current_completion(grievance)
    if ((expected_completion is None and expected_assignment is None)
            or (expected_completion is not None and completion.pk != expected_completion)
            or (expected_assignment is not None and attempt.reference != expected_assignment)
            or attempt.membership_period.membership.department_id != grievance.handling_department_id):
        raise AssignmentConflict("The referenced completion is no longer current for this department.")

    marks = {key: (checklist or {}).get(key, False) for key in CHECKLIST_FIELDS}
    summary, reason = summary.strip(), reason.strip()
    approved = outcome == VerificationOutcome.APPROVED
    selected = set(photo_refs)
    if approved:
        if not summary or reason or not all(marks.values()):
            raise ValidationError("Approval requires a Citizen-facing summary and all verification checks.")
        if len(selected) != len(photo_refs):
            raise ValidationError({"photo_refs": "Select each photo at most once."})
    elif outcome != VerificationOutcome.CORRECTION or not reason or summary or selected:
        raise ValidationError("Correction requires a reason and cannot publish a summary or photos.")

    prior = models.CompletionVerification.objects.filter(completion=completion).first()
    if prior:
        saved_photos = set(prior.published_photos.values_list("photo__evidence__upload__reference", flat=True))
        if (prior.officer_id == officer.pk and prior.outcome == outcome and prior.summary == summary
                and prior.correction_reason == reason and all(getattr(prior, key) == value for key, value in marks.items())
                and saved_photos == selected):
            return prior
        raise AssignmentConflict("A different verification decision already exists for this completion.")
    if grievance.status != Grievance.AWAITING_VERIFICATION:
        raise AssignmentConflict("This completion is not awaiting verification.")

    public_copies = []
    if approved:
        manifest = _manifest(completion, attempt)
        if not selected <= manifest.keys():
            raise ValidationError({"photo_refs": "Select only photos in the current completion submission."})
        for photo_ref in sorted(selected):
            photo = manifest[photo_ref]
            public_copies.append((photo, citizen_photo_copy(photo.evidence.upload)))
    verification = models.CompletionVerification.objects.create(
        completion=completion, officer=officer, outcome=outcome, summary=summary, correction_reason=reason, **marks,
    )
    for photo, data in public_copies:
        models.PublishedCompletionPhoto.objects.create(verification=verification, photo=photo, public_content=data)
    if approved:
        fieldwork._record(grievance, attempt, "resolution_verified", actor=officer, status=Grievance.AWAITING_CITIZEN,
                          note="The Officer verified the resolution. Review it and respond.", public=True,
                          verification=verification, recipients=[grievance.citizen_id])
    else:
        fieldwork._record(grievance, attempt, "assignment_correction", actor=officer, status=Grievance.FIELD_TRIAGE,
                          note=reason, verification=verification)
    return verification


def _current_approval(completion, reference=None):
    approval = models.CompletionVerification.objects.filter(completion=completion,
                                                            outcome=VerificationOutcome.APPROVED).first()
    if approval is None or (reference is not None and approval.reference != reference):
        raise AssignmentConflict("The referenced verified resolution is no longer current.")
    return approval


def inactive_reopened_grievances():
    return models.Grievance.objects.filter(status=Grievance.REOPENED).exclude(services.active_handling_scope())


@workflow_write
def respond(actor, reference, *, expected_verification, outcome, reason=""):
    citizen = services.lock_actor(actor, Role.CITIZEN)
    grievance = get_object_or_404(models.Grievance.objects.select_for_update(), reference=reference, citizen=citizen)
    attempt, completion = _current_completion(grievance)
    approval = _current_approval(completion, expected_verification)
    reason = reason.strip()
    confirmed = outcome == ResolutionOutcome.CONFIRMED
    if (confirmed and reason) or (not confirmed and (outcome != ResolutionOutcome.REJECTED or not reason)):
        raise ValidationError({"reason": "A nonblank reason is required only for rejection."})
    prior = models.CitizenResolutionDecision.objects.filter(verification=approval).first()
    if prior:
        if prior.citizen_id == citizen.pk and prior.outcome == outcome and prior.reason == reason:
            return prior
        raise AssignmentConflict("A different response was already recorded for this resolution.")
    if grievance.status != Grievance.AWAITING_CITIZEN:
        raise AssignmentConflict("This grievance is not awaiting Citizen confirmation.")

    response = models.CitizenResolutionDecision.objects.create(
        verification=approval, citizen=citizen, outcome=outcome, reason=reason,
    )
    if confirmed:
        fieldwork._record(grievance, attempt, "resolution_confirmed", actor=citizen, status=Grievance.CLOSED,
                          note="The Citizen confirmed the resolution and the grievance was closed.", public=True,
                          verification=approval, resolution=response, recipients=[citizen.pk])
    else:
        officers = fieldwork._department_officers(grievance)
        fieldwork._record(grievance, attempt, "resolution_rejected", actor=citizen, status=Grievance.REOPENED,
                          note="The Citizen rejected the resolution. The grievance was reopened.", public=True,
                          verification=approval, resolution=response, recipients=officers)
        if inactive_reopened_grievances().filter(pk=grievance.pk).exists():
            administrators = User.objects.filter(role=Role.ADMINISTRATOR, is_active=True).values_list("pk", flat=True)
            fieldwork._record(grievance, attempt, "reopened_scope_review", verification=approval,
                              resolution=response, recipients=administrators,
                              note="The current handling scope is inactive and requires Administrator review.")
    return response


def _active_target(department, jurisdiction):
    return (department is not None and department.is_active and jurisdiction is not None and jurisdiction.is_active
            and jurisdiction.region.is_active and department.jurisdiction_id == jurisdiction.pk)


@workflow_write
def authorize_transfer(actor, reference, *, expected_resolution, target_jurisdiction, target_department, reason,
                       expected_transfer=None):
    administrator = services.lock_actor(actor, Role.ADMINISTRATOR)
    grievance = fieldwork._lock_grievance(reference)
    if grievance.status != Grievance.REOPENED:
        raise AssignmentConflict("Only an eligible reopened grievance can be transferred.")
    attempt, completion = _current_completion(grievance)
    approval = _current_approval(completion)
    reopening = models.CitizenResolutionDecision.objects.filter(verification=approval, reference=expected_resolution,
                                                                outcome=ResolutionOutcome.REJECTED).first()
    if reopening is None:
        raise AssignmentConflict("The referenced reopening is no longer current.")
    reason = fieldwork._required_note(reason)
    old = None
    if expected_transfer is not None:
        old = grievance.transfers.filter(reference=expected_transfer).first()
        if old is None:
            raise AssignmentConflict("The referenced routing scope is no longer current.")
    revision = old.revision + 1 if old else 1
    existing = grievance.transfers.filter(revision=revision, pk=grievance.current_transfer_id).first()
    if (existing and existing.reopening_id == reopening.pk and existing.authorized_by_id == administrator.pk
            and existing.target_jurisdiction_id == target_jurisdiction and existing.target_department_id == target_department
            and existing.reason == reason):
        return existing
    if grievance.current_transfer_id != (old.pk if old else None):
        raise AssignmentConflict("The referenced routing scope is no longer current.")

    from_jurisdiction, from_department = grievance.handling_jurisdiction_id, grievance.handling_department_id
    jurisdictions = {row.pk: row for row in OperatingJurisdiction.objects.select_for_update().select_related("region")
                     .filter(pk__in={from_jurisdiction, target_jurisdiction}).order_by("pk")}
    departments = {row.pk: row for row in Department.objects.select_for_update()
                   .filter(pk__in={from_department, target_department}).order_by("pk")}
    if _active_target(departments.get(from_department), jurisdictions.get(from_jurisdiction)):
        raise AssignmentConflict("The current department and jurisdiction are active.")
    if target_department == from_department or not _active_target(departments.get(target_department),
                                                                   jurisdictions.get(target_jurisdiction)):
        raise ValidationError({"target_department": "Choose an active department in the specified active jurisdiction."})
    transfer = models.RoutingTransfer.objects.create(
        grievance=grievance, reopening=reopening, revision=revision, from_jurisdiction_id=from_jurisdiction,
        from_department_id=from_department, target_jurisdiction_id=target_jurisdiction,
        target_department_id=target_department, authorized_by=administrator, reason=reason,
    )
    grievance.current_transfer = transfer
    grievance.save(update_fields=["current_transfer"])
    fieldwork._record(grievance, attempt, "routing_transfer_authorized", actor=administrator,
                      note="An Administrator authorized a new handling scope for this reopened grievance.",
                      resolution=reopening, routing_transfer=transfer, recipients=fieldwork._department_officers(grievance))
    return transfer
