from datetime import timedelta
from decimal import Decimal
from hashlib import sha256
import json
import re

from django.core.exceptions import PermissionDenied, ValidationError
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from accounts.models import Role, User
from organization.models import MembershipPeriod, OperatingJurisdiction, ServiceArea
from organization.services import current_departments

from . import models


MAX_EVIDENCE_ITEMS = 5
MAX_DUPLICATE_CANDIDATES = 1000
MAX_SUGGESTIONS = 10


def accessible_grievances(user):
    grievances = models.Grievance.objects.all()
    if not user.is_authenticated or not user.is_active:
        return grievances.none()
    if user.role == Role.ADMINISTRATOR:
        return grievances
    if user.role == Role.CITIZEN:
        return grievances.filter(citizen=user)
    if user.role == Role.OFFICER:
        return operational_grievances(user)
    return grievances.none()


def active_handling_scope():
    return Q(current_transfer__isnull=True, department__is_active=True,
             department__jurisdiction_id=F("jurisdiction_id"), jurisdiction__is_active=True,
             jurisdiction__region__is_active=True) | Q(
        current_transfer__isnull=False, current_transfer__grievance_id=F("pk"),
        current_transfer__target_department__is_active=True,
        current_transfer__target_department__jurisdiction_id=F("current_transfer__target_jurisdiction_id"),
        current_transfer__target_jurisdiction__is_active=True,
        current_transfer__target_jurisdiction__region__is_active=True,
    )


def operational_grievances(user):
    departments = current_departments(user)
    return models.Grievance.objects.filter(active_handling_scope()).filter(
        Q(current_transfer__isnull=True, department_id__in=departments)
        | Q(current_transfer__target_department_id__in=departments)
    )


def lock_actor(actor, role):
    current = User.objects.select_for_update().get(pk=actor.pk)
    if not current.is_active or current.role != role:
        raise PermissionDenied("This action is unavailable to your role.")
    return current


def _event(grievance, kind, actor=None, *, previous=None, message="", details=None, rejection_rule=None,
           assignment=None, citizen_visible=True, verification=None, resolution=None, routing_transfer=None):
    return models.GrievanceEvent.objects.create(
        grievance=grievance, kind=kind, actor=actor, actor_role=actor.role if actor else "",
        department_id=grievance.handling_department_id, from_status=grievance.status if previous is None else previous,
        to_status=grievance.status, message=message, details=details or {}, rejection_rule=rejection_rule,
        assignment=assignment, citizen_visible=citizen_visible, verification=verification,
        resolution=resolution, routing_transfer=routing_transfer,
    )


def _active_ancestors(area):
    scope = area.jurisdiction_id
    seen = set()
    while area is not None:
        if area.pk in seen or not area.is_active or area.jurisdiction_id != scope:
            return False
        if area.kind_id and not area.kind.is_active:
            return False
        seen.add(area.pk)
        area = ServiceArea.objects.select_for_update().filter(pk=area.parent_id).first() if area.parent_id else None
    return True


def category_available(category, jurisdiction):
    seen = set()
    while category is not None:
        if category.pk in seen or not category.is_active or category.jurisdiction_id not in (None, jurisdiction.pk):
            return False
        seen.add(category.pk)
        category = category.parent
    return True


def _availability(jurisdiction, category):
    records = models.CategoryAvailability.objects.select_for_update().select_related("category")
    available = records.filter(jurisdiction=jurisdiction, category=category, is_active=True).first()
    if available and category_available(available.category, jurisdiction):
        return available
    return None


def _media_type(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    raise ValidationError({"file": "Upload a PNG, JPEG or PDF."})


def read_evidence(file):
    if not 0 < file.size <= models.MAX_EVIDENCE_BYTES:
        raise ValidationError({"file": "The file must be nonempty and at most 5 MiB."})
    data = file.read(models.MAX_EVIDENCE_BYTES + 1)
    if not 0 < len(data) <= models.MAX_EVIDENCE_BYTES:
        raise ValidationError({"file": "The file exceeds the allowed size."})
    return data, _media_type(data)


def store_evidence(actor, data, media_type, *, grievance=None):
    upload = models.EvidenceUpload.objects.create(owner=actor, media_type=media_type, size=len(data),
                                                  digest=sha256(data).hexdigest(), grievance=grievance)
    models.EvidenceContent.objects.create(upload=upload, data=data)
    return upload


@transaction.atomic
def upload_evidence(actor, file):
    actor = lock_actor(actor, Role.CITIZEN)
    return store_evidence(actor, *read_evidence(file))


def _suggest_duplicates(grievance, area, submitted_at):
    policy = models.MatchPolicy.objects.filter(jurisdiction=grievance.jurisdiction, is_active=True).first()
    if policy is None:
        _event(grievance, "duplicate_evaluated", details={"configured": False, "count": 0})
        return
    cutoff = submitted_at - timedelta(hours=policy.lookback_hours)
    candidates = models.Grievance.objects.filter(
        pk__lt=grievance.pk, jurisdiction=grievance.jurisdiction, category=grievance.category, created_at__gte=cutoff,
    ).exclude(status=GrievanceStatus.REJECTED)
    if policy.same_service_area:
        candidates = candidates.filter(location__service_area=area)
    words = set(re.findall(r"\w+", f"{grievance.title} {grievance.description}".casefold()))
    matches = []
    for candidate in candidates.only("id", "title", "description").order_by("-created_at", "-pk")[:MAX_DUPLICATE_CANDIDATES]:
        other = set(re.findall(r"\w+", f"{candidate.title} {candidate.description}".casefold()))
        score = Decimal(len(words & other)) / max(len(words | other), 1)
        if score >= policy.threshold:
            matches.append((score, candidate.pk))
    for score, candidate_id in sorted(matches, reverse=True)[:MAX_SUGGESTIONS]:
        models.DuplicateSuggestion.objects.create(
            grievance=grievance, candidate_id=candidate_id, score=score.quantize(Decimal("0.001"))
        )
    _event(grievance, "duplicate_evaluated", details={
        "policy": policy.pk, "threshold": str(policy.threshold), "lookback_hours": policy.lookback_hours,
        "same_service_area": policy.same_service_area, "count": min(len(matches), MAX_SUGGESTIONS),
    })


GrievanceStatus = models.GrievanceStatus


def _route(grievance, area, actor=None):
    previous = grievance.status
    jurisdiction = grievance.jurisdiction
    eligible = (
        jurisdiction.is_active and jurisdiction.region.is_active and area.jurisdiction_id == jurisdiction.pk
        and _active_ancestors(area) and _availability(jurisdiction, grievance.category)
    )
    rules = list(models.DepartmentRoutingRule.objects.select_for_update().select_related("department").filter(
        jurisdiction=jurisdiction, category=grievance.category, service_area=area, is_active=True,
        department__jurisdiction=jurisdiction, department__is_active=True,
    ).order_by("pk")[:2]) if eligible else []
    if len(rules) != 1:
        reason = "ambiguous_mapping" if len(rules) > 1 else "no_eligible_mapping"
        _event(grievance, "routing_unresolved", actor, message="The report is awaiting routing review.",
               details={"reason": reason})
        return

    rule = rules[0]
    now = timezone.now()
    policy = models.SLAPolicy.objects.select_for_update().filter(routing_rule=rule, is_active=True).first()
    grievance.department = rule.department
    grievance.status = GrievanceStatus.QUEUED
    grievance.routed_at = now
    grievance.sla_review_required = policy is None
    grievance.save(update_fields=["department", "status", "routed_at", "sla_review_required"])
    if policy is not None:
        models.GrievanceSLA.objects.create(
            grievance=grievance, policy=policy, started_at=now,
            response_minutes=policy.response_minutes, resolution_minutes=policy.resolution_minutes,
            response_due_at=now + timedelta(minutes=policy.response_minutes),
            resolution_due_at=now + timedelta(minutes=policy.resolution_minutes),
        )
    _event(grievance, "routed", actor, previous=previous, details={"routing_rule": rule.pk})
    _event(grievance, "sla_started" if policy else "sla_unconfigured",
           details={"sla_policy": policy.pk if policy else None})


@transaction.atomic
def submit(actor, *, jurisdiction, category, service_area, title, description,
           address="", latitude=None, longitude=None, evidence_refs=(), submission_key=None):
    actor = lock_actor(actor, Role.CITIZEN)
    if len(set(evidence_refs)) != len(evidence_refs) or len(evidence_refs) > MAX_EVIDENCE_ITEMS:
        raise ValidationError({"evidence_refs": "Select distinct uploads within the evidence limit."})
    digest = ""
    if submission_key is not None:
        request_inputs = [jurisdiction.pk, category.pk, service_area.pk, title, description,
                          address, latitude, longitude, sorted(evidence_refs)]
        digest = sha256(json.dumps(request_inputs, cls=DjangoJSONEncoder).encode()).hexdigest()
        existing = models.Grievance.objects.filter(citizen=actor, submission_key=submission_key).first()
        if existing:
            if existing.submission_digest != digest:
                raise ValidationError({"submission_key": "This key was used for a different submission."})
            return existing, False

    jurisdiction = OperatingJurisdiction.objects.select_for_update().select_related("region").get(pk=jurisdiction.pk)
    area = ServiceArea.objects.select_for_update().get(pk=service_area.pk)
    if not jurisdiction.is_active or not jurisdiction.region.is_active:
        raise ValidationError({"jurisdiction": "Choose an active operating jurisdiction."})
    if area.jurisdiction_id != jurisdiction.pk or not _active_ancestors(area):
        raise ValidationError({"service_area": "Choose an active service area within the jurisdiction."})
    available = _availability(jurisdiction, category)
    if available is None:
        raise ValidationError({"category": "Choose a category enabled in this jurisdiction."})
    location_policy = models.CategoryAvailability.LocationRequirement
    if available.location_requirement == location_policy.ADDRESS and not address.strip():
        raise ValidationError({"address": "An address is required for this category."})
    if available.location_requirement == location_policy.COORDINATES and latitude is None:
        raise ValidationError({"latitude": "Coordinates are required for this category."})
    if (latitude is None) != (longitude is None):
        raise ValidationError({"latitude": "Supply both latitude and longitude."})
    uploads = list(models.EvidenceUpload.objects.select_for_update().filter(
        reference__in=evidence_refs, owner=actor, grievance__isnull=True
    ).order_by("pk"))
    if len(uploads) != len(evidence_refs):
        raise ValidationError({"evidence_refs": "One or more uploads are unavailable."})
    if available.requires_evidence and not uploads:
        raise ValidationError({"evidence_refs": "Evidence is required for this category."})

    grievance = models.Grievance.objects.create(
        citizen=actor, jurisdiction=jurisdiction, category=available.category, title=title, description=description,
        priority=available.priority, submission_key=submission_key, submission_digest=digest,
    )
    models.GrievanceLocation.objects.create(
        grievance=grievance, service_area=area, address=address, latitude=latitude, longitude=longitude,
    )
    for upload in uploads:
        upload.grievance = grievance
        upload.save(update_fields=["grievance"])
    _event(grievance, "submitted", actor, previous="", details={"evidence_count": len(uploads)})
    _suggest_duplicates(grievance, area, grievance.created_at)
    # Suggestions are advisory. Routing and SLA are independent of the Citizen's decision.
    _route(grievance, area)
    return grievance, True


@transaction.atomic
def decide_duplicate(actor, reference, target=None):
    actor = lock_actor(actor, Role.CITIZEN)
    grievance = get_object_or_404(
        models.Grievance.objects.select_for_update(), reference=reference, citizen=actor
    )
    if not grievance.suggestions.exists():
        raise ValidationError("There are no duplicate suggestions for this report.")
    existing = models.DuplicateDecision.objects.filter(grievance=grievance).select_related("target").first()
    if existing:
        if target == (existing.target.reference if existing.target else None):
            return existing
        raise ValidationError("A duplicate decision was already recorded.")
    candidate = None
    if target:
        candidate = models.Grievance.objects.select_for_update().filter(
            reference=target, pk__lt=grievance.pk, jurisdiction=grievance.jurisdiction,
            pk__in=grievance.suggestions.values("candidate_id"),
        ).exclude(status=GrievanceStatus.REJECTED).first()
        if candidate is None:
            raise ValidationError({"target": "This suggested report is unavailable."})
    decision = models.DuplicateDecision.objects.create(grievance=grievance, target=candidate, citizen=actor)
    _event(grievance, "duplicate_linked" if candidate else "duplicate_declined", actor)
    return decision


@transaction.atomic
def retry_routing(actor, reference):
    actor = lock_actor(actor, Role.ADMINISTRATOR)
    grievance = get_object_or_404(models.Grievance.objects.select_for_update(), reference=reference)
    if grievance.status != GrievanceStatus.UNRESOLVED:
        raise ValidationError("Only unresolved routing can be retried.")
    grievance.jurisdiction = OperatingJurisdiction.objects.select_for_update().select_related("region").get(
        pk=grievance.jurisdiction_id
    )
    area = ServiceArea.objects.select_for_update().get(pk=grievance.location.service_area_id)
    _route(grievance, area, actor)
    return grievance


@transaction.atomic
def review_intake(actor, reference, *, rejection_rule=None, explanation=""):
    actor = lock_actor(actor, Role.OFFICER)
    grievance = get_object_or_404(
        accessible_grievances(actor).select_for_update(of=("self",)), reference=reference
    )
    membership = MembershipPeriod.objects.select_for_update().filter(
        active_user_key=actor.pk, membership__department=grievance.department,
    ).first()
    if membership is None:
        raise PermissionDenied("An active membership in the responsible department is required.")
    previous = grievance.status
    if rejection_rule is None:
        if previous != GrievanceStatus.QUEUED:
            raise ValidationError("Only grievances queued for intake can be reviewed.")
        grievance.status = GrievanceStatus.REVIEWED
        grievance.save(update_fields=["status"])
        _event(grievance, "intake_reviewed", actor, previous=previous)
    else:
        rule = models.IntakeRejectionRule.objects.select_for_update().filter(
            pk=rejection_rule, is_active=True, availability__is_active=True,
            availability__jurisdiction=grievance.jurisdiction, availability__category=grievance.category,
            eligible_status=previous,
        ).first()
        if rule is None or previous not in (GrievanceStatus.QUEUED, GrievanceStatus.REVIEWED):
            raise ValidationError({"rejection_rule": "This rejection rule is ineligible for the grievance."})
        if not explanation.strip():
            raise ValidationError({"explanation": "A rejection explanation is required."})
        grievance.status = GrievanceStatus.REJECTED
        grievance.save(update_fields=["status"])
        _event(grievance, "intake_rejected", actor, previous=previous, rejection_rule=rule,
               message=explanation.strip(), details={"rule_code": rule.code, "rule_name": rule.name})
    return grievance
