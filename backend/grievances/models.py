import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from organization.models import CodedRecord, Department, OperatingJurisdiction, ServiceArea


MAX_EVIDENCE_BYTES = 5 * 1024 * 1024


class GrievanceCategory(CodedRecord):
    jurisdiction = models.ForeignKey(OperatingJurisdiction, on_delete=models.PROTECT, null=True, blank=True)
    parent = models.ForeignKey("self", on_delete=models.PROTECT, null=True, blank=True, related_name="subcategories")
    protected_fields = CodedRecord.protected_fields | {"jurisdiction", "jurisdiction_id", "parent", "parent_id"}
    retain_history = True

    def delete(self, *args, **kwargs):
        raise ValidationError("Deactivate a category to preserve its history and code.")

    def _validate_record(self, using, stored=None, update_fields=None, lock=False):
        if stored and (stored.parent_id, stored.jurisdiction_id) != (self.parent_id, self.jurisdiction_id):
            raise ValidationError("Category parent and jurisdiction cannot change.")
        if not stored and self.parent_id is not None:
            parent = type(self).objects.using(using).filter(pk=self.parent_id).first()
            if parent is None or self.parent_id == self.pk or parent.jurisdiction_id not in (None, self.jurisdiction_id):
                raise ValidationError({"parent": "Choose a national category or one in the same jurisdiction."})


class CategoryAvailability(models.Model):
    class LocationRequirement(models.TextChoices):
        AREA = "area", "Service area"
        ADDRESS = "address", "Service area and address"
        COORDINATES = "coordinates", "Service area and coordinates"

    jurisdiction = models.ForeignKey(OperatingJurisdiction, on_delete=models.PROTECT)
    category = models.ForeignKey(GrievanceCategory, on_delete=models.PROTECT)
    is_active = models.BooleanField(default=True)
    location_requirement = models.CharField(max_length=12, choices=LocationRequirement.choices)
    requires_evidence = models.BooleanField()
    priority = models.SlugField(max_length=40, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["jurisdiction", "category"], name="grv_unique_category_availability"),
        ]

    def clean(self):
        if self.category.jurisdiction_id not in (None, self.jurisdiction_id):
            raise ValidationError({"category": "Choose a national category or one in this jurisdiction."})


class DepartmentRoutingRule(models.Model):
    jurisdiction = models.ForeignKey(OperatingJurisdiction, on_delete=models.PROTECT)
    category = models.ForeignKey(GrievanceCategory, on_delete=models.PROTECT)
    service_area = models.ForeignKey(ServiceArea, on_delete=models.PROTECT)
    department = models.ForeignKey(Department, on_delete=models.PROTECT)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["jurisdiction", "category", "service_area", "department"],
                                    name="grv_unique_route"),
        ]

    def clean(self):
        if self.category.jurisdiction_id not in (None, self.jurisdiction_id):
            raise ValidationError({"category": "Choose a category in this jurisdiction."})
        if self.service_area.jurisdiction_id != self.jurisdiction_id:
            raise ValidationError({"service_area": "Choose a service area in this jurisdiction."})
        if self.department.jurisdiction_id != self.jurisdiction_id:
            raise ValidationError({"department": "Choose a department in this jurisdiction."})


class MatchPolicy(models.Model):
    jurisdiction = models.OneToOneField(OperatingJurisdiction, on_delete=models.PROTECT)
    threshold = models.DecimalField(max_digits=4, decimal_places=3,
                                    validators=[MinValueValidator(0), MaxValueValidator(1)])
    lookback_hours = models.PositiveIntegerField(validators=[MinValueValidator(1), MaxValueValidator(87600)])
    same_service_area = models.BooleanField()
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(threshold__gte=0, threshold__lte=1, lookback_hours__gt=0),
                                   name="grv_match_policy_valid"),
        ]


class SLAPolicy(models.Model):
    routing_rule = models.OneToOneField(DepartmentRoutingRule, on_delete=models.PROTECT)
    response_minutes = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    resolution_minutes = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(response_minutes__gt=0, resolution_minutes__gt=0),
                                   name="grv_sla_positive_targets"),
        ]


class GrievanceStatus(models.TextChoices):
    UNRESOLVED = "routing_unresolved", "Routing unresolved"
    QUEUED = "intake_queued", "Queued for intake"
    REVIEWED = "intake_reviewed", "Intake reviewed"
    REJECTED = "intake_rejected", "Intake rejected"
    FIELD_OFFERED = "field_offered", "Field assignment offered"
    FIELD_ACCEPTED = "field_accepted", "Field assignment accepted"
    FIELD_IN_PROGRESS = "field_in_progress", "Field work in progress"
    FIELD_TRIAGE = "field_triage", "Awaiting Officer assignment"
    AWAITING_VERIFICATION = "awaiting_verification", "Awaiting Officer verification"
    AWAITING_CITIZEN = "awaiting_citizen", "Awaiting Citizen confirmation"
    REOPENED = "reopened", "Reopened"
    CLOSED = "closed", "Closed"


class IntakeRejectionRule(CodedRecord):
    availability = models.ForeignKey(CategoryAvailability, on_delete=models.PROTECT)
    eligible_status = models.CharField(max_length=24, choices=[
        (GrievanceStatus.QUEUED, GrievanceStatus.QUEUED.label),
        (GrievanceStatus.REVIEWED, GrievanceStatus.REVIEWED.label),
    ])
    protected_fields = CodedRecord.protected_fields | {"availability", "availability_id", "eligible_status"}

    def _validate_record(self, using, stored=None, update_fields=None, lock=False):
        if stored and (stored.availability_id, stored.eligible_status) != (
            self.availability_id, self.eligible_status
        ):
            raise ValidationError("The scope and intake status of a rejection rule cannot change.")


class Grievance(models.Model):
    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    citizen = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="grievances")
    jurisdiction = models.ForeignKey(OperatingJurisdiction, on_delete=models.PROTECT)
    category = models.ForeignKey(GrievanceCategory, on_delete=models.PROTECT)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, null=True)
    current_transfer = models.ForeignKey("RoutingTransfer", on_delete=models.PROTECT, null=True, related_name="+")
    title = models.CharField(max_length=180)
    description = models.TextField()
    priority = models.SlugField(max_length=40, blank=True)
    status = models.CharField(max_length=24, choices=GrievanceStatus.choices, default=GrievanceStatus.UNRESOLVED)
    created_at = models.DateTimeField(auto_now_add=True)
    routed_at = models.DateTimeField(null=True)
    sla_review_required = models.BooleanField(default=False)
    submission_key = models.UUIDField(null=True)
    submission_digest = models.CharField(max_length=64, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=["department", "status", "created_at"], name="grv_department_queue_idx"),
            models.Index(fields=["jurisdiction", "category", "created_at"], name="grv_candidate_lookup_idx"),
        ]
        constraints = [
            models.UniqueConstraint(fields=["citizen", "submission_key"], name="grv_unique_submission_key"),
            models.CheckConstraint(
                condition=(models.Q(status=GrievanceStatus.UNRESOLVED, department__isnull=True,
                                    routed_at__isnull=True, sla_review_required=False, current_transfer__isnull=True)
                           | models.Q(status__in=[value for value in GrievanceStatus.values
                                                   if value != GrievanceStatus.UNRESOLVED],
                                      department__isnull=False, routed_at__isnull=False)),
                name="grv_status_requires_routing",
            ),
        ]

    @property
    def handling_department(self):
        return self.current_transfer.target_department if self.current_transfer_id else self.department

    @property
    def handling_department_id(self):
        return self.current_transfer.target_department_id if self.current_transfer_id else self.department_id

    @property
    def handling_jurisdiction(self):
        return self.current_transfer.target_jurisdiction if self.current_transfer_id else self.jurisdiction

    @property
    def handling_jurisdiction_id(self):
        return self.current_transfer.target_jurisdiction_id if self.current_transfer_id else self.jurisdiction_id


class GrievanceLocation(models.Model):
    grievance = models.OneToOneField(Grievance, on_delete=models.PROTECT, related_name="location")
    service_area = models.ForeignKey(ServiceArea, on_delete=models.PROTECT)
    address = models.CharField(max_length=300, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=(models.Q(latitude__isnull=True, longitude__isnull=True)
                           | models.Q(latitude__isnull=False, longitude__isnull=False, latitude__gte=-90,
                                      latitude__lte=90, longitude__gte=-180, longitude__lte=180)),
                name="grv_valid_coordinate_pair",
            ),
        ]


class EvidenceUpload(models.Model):
    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    grievance = models.ForeignKey(Grievance, on_delete=models.PROTECT, null=True, related_name="evidence")
    media_type = models.CharField(max_length=32)
    size = models.PositiveIntegerField()
    digest = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(size__gt=0, size__lte=MAX_EVIDENCE_BYTES),
                                   name="grv_evidence_size_bound"),
        ]


class AppendOnlyWrites(models.QuerySet):
    def update(self, *args, **kwargs):
        raise ValidationError("Grievance history is append-only.")

    def bulk_update(self, *args, **kwargs):
        raise ValidationError("Grievance history is append-only.")

    def delete(self):
        raise ValidationError("Grievance history is append-only.")

    def bulk_create(self, *args, **kwargs):
        raise ValidationError("Use the grievance workflow to record history.")


class AppendOnly(models.Model):
    objects = AppendOnlyWrites.as_manager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if not self._state.adding or kwargs.get("force_update") or kwargs.get("update_fields") is not None:
            raise ValidationError("Grievance history is append-only.")
        kwargs["force_insert"] = True
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Grievance history is append-only.")


class EvidenceContent(AppendOnly):
    upload = models.OneToOneField(EvidenceUpload, on_delete=models.PROTECT, primary_key=True, related_name="content")
    data = models.BinaryField()


class DuplicateSuggestion(AppendOnly):
    grievance = models.ForeignKey(Grievance, on_delete=models.PROTECT, related_name="suggestions")
    candidate = models.ForeignKey(Grievance, on_delete=models.PROTECT, related_name="+")
    score = models.DecimalField(max_digits=4, decimal_places=3)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["grievance", "candidate"], name="grv_unique_duplicate_candidate"),
            models.CheckConstraint(condition=~models.Q(grievance=models.F("candidate")), name="grv_candidate_not_self"),
            models.CheckConstraint(condition=models.Q(score__gte=0, score__lte=1), name="grv_candidate_score_bound"),
        ]


class DuplicateDecision(AppendOnly):
    grievance = models.OneToOneField(Grievance, on_delete=models.PROTECT, related_name="duplicate_decision")
    target = models.ForeignKey(Grievance, on_delete=models.PROTECT, null=True, related_name="+")
    citizen = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(target__isnull=True) | ~models.Q(grievance=models.F("target")),
                                   name="grv_decision_not_self"),
        ]


class GrievanceSLA(AppendOnly):
    grievance = models.OneToOneField(Grievance, on_delete=models.PROTECT, related_name="sla")
    policy = models.ForeignKey(SLAPolicy, on_delete=models.PROTECT)
    started_at = models.DateTimeField()
    response_minutes = models.PositiveIntegerField()
    resolution_minutes = models.PositiveIntegerField()
    response_due_at = models.DateTimeField()
    resolution_due_at = models.DateTimeField()

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(response_minutes__gt=0, resolution_minutes__gt=0,
                                   response_due_at__gt=models.F("started_at"), resolution_due_at__gt=models.F("started_at")),
                name="grv_snapshot_valid_deadlines",
            ),
        ]


class GrievanceEvent(AppendOnly):
    grievance = models.ForeignKey(Grievance, on_delete=models.PROTECT, related_name="events")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True)
    actor_role = models.CharField(max_length=20, blank=True)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, null=True)
    rejection_rule = models.ForeignKey(IntakeRejectionRule, on_delete=models.PROTECT, null=True)
    assignment = models.ForeignKey("FieldAssignment", on_delete=models.PROTECT, null=True, related_name="events")
    verification = models.ForeignKey("CompletionVerification", on_delete=models.PROTECT, null=True)
    resolution = models.ForeignKey("CitizenResolutionDecision", on_delete=models.PROTECT, null=True)
    routing_transfer = models.ForeignKey("RoutingTransfer", on_delete=models.PROTECT, null=True)
    citizen_visible = models.BooleanField(default=True)
    kind = models.CharField(max_length=32)
    from_status = models.CharField(max_length=24, blank=True)
    to_status = models.CharField(max_length=24)
    message = models.TextField(blank=True)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ConfigurationEvent(AppendOnly):
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    object_type = models.CharField(max_length=48)
    object_id = models.PositiveBigIntegerField()
    before = models.JSONField(null=True)
    after = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)


class AssignmentStatus(models.TextChoices):
    OFFERED = "offered", "Offered"
    ACCEPTED = "accepted", "Accepted"
    IN_PROGRESS = "in_progress", "In progress"
    DECLINED = "declined", "Declined"
    INTERRUPTED = "interrupted", "Interrupted"
    SUPERSEDED = "superseded", "Reassigned"
    SUBMITTED = "submitted", "Submitted for verification"


OPEN_ASSIGNMENT_STATUSES = (AssignmentStatus.OFFERED, AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS)


class FieldAssignment(AppendOnly):
    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    grievance = models.ForeignKey(Grievance, on_delete=models.PROTECT, related_name="assignments")
    worker = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="field_assignments")
    membership_period = models.ForeignKey("organization.MembershipPeriod", on_delete=models.PROTECT)
    assigned_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="issued_assignments")
    previous = models.OneToOneField("self", on_delete=models.PROTECT, null=True, related_name="replacement")
    status = models.CharField(max_length=16, choices=AssignmentStatus.choices, default=AssignmentStatus.OFFERED)
    offered_at = models.DateTimeField(auto_now_add=True)
    accepted_at = models.DateTimeField(null=True)
    started_at = models.DateTimeField(null=True)
    ended_at = models.DateTimeField(null=True)
    active_worker_key = models.GeneratedField(
        expression=models.Case(models.When(ended_at__isnull=True, then=models.F("worker_id"))),
        output_field=models.BigIntegerField(), db_persist=False, null=True,
    )
    active_grievance_key = models.GeneratedField(
        expression=models.Case(models.When(ended_at__isnull=True, then=models.F("grievance_id"))),
        output_field=models.BigIntegerField(), db_persist=False, null=True,
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["active_worker_key"], name="grv_assignment_worker_slot"),
            models.UniqueConstraint(fields=["active_grievance_key"], name="grv_assignment_grievance_slot"),
            models.CheckConstraint(
                condition=(models.Q(status__in=OPEN_ASSIGNMENT_STATUSES, ended_at__isnull=True)
                           | models.Q(status__in=[AssignmentStatus.DECLINED, AssignmentStatus.INTERRUPTED,
                                                  AssignmentStatus.SUPERSEDED, AssignmentStatus.SUBMITTED],
                                      ended_at__gte=models.F("offered_at"), ended_at__isnull=False)),
                name="grv_assignment_end_state",
            ),
            models.CheckConstraint(
                condition=(models.Q(accepted_at__isnull=True) | models.Q(accepted_at__gte=models.F("offered_at")))
                & (models.Q(started_at__isnull=True) | models.Q(accepted_at__isnull=False,
                                                               started_at__gte=models.F("accepted_at")))
                & (models.Q(ended_at__isnull=True) | models.Q(accepted_at__isnull=True)
                   | models.Q(ended_at__gte=models.F("accepted_at")))
                & (models.Q(ended_at__isnull=True) | models.Q(started_at__isnull=True)
                   | models.Q(ended_at__gte=models.F("started_at")))
                & (~models.Q(status__in=[AssignmentStatus.ACCEPTED, AssignmentStatus.IN_PROGRESS,
                                         AssignmentStatus.SUBMITTED]) | models.Q(accepted_at__isnull=False))
                & (~models.Q(status__in=[AssignmentStatus.IN_PROGRESS, AssignmentStatus.SUBMITTED])
                   | models.Q(started_at__isnull=False)),
                name="grv_assignment_time_order",
            ),
        ]

    def _transition(self, status, *, now):
        self.status = status
        fields = ["status"]
        if status == AssignmentStatus.ACCEPTED:
            self.accepted_at = now
            fields.append("accepted_at")
        elif status == AssignmentStatus.IN_PROGRESS:
            self.started_at = now
            fields.append("started_at")
        elif status not in OPEN_ASSIGNMENT_STATUSES:
            self.ended_at = now
            fields.append("ended_at")
        models.Model.save(self, using=self._state.db, update_fields=fields)


class PhotoStage(models.TextChoices):
    BEFORE = "before", "Before work"
    AFTER = "after", "After work"


class AssignmentEvidence(AppendOnly):
    assignment = models.ForeignKey(FieldAssignment, on_delete=models.PROTECT, related_name="photos")
    upload = models.OneToOneField(EvidenceUpload, on_delete=models.PROTECT, related_name="field_photo")
    stage = models.CharField(max_length=6, choices=PhotoStage.choices)

    class Meta:
        constraints = [models.CheckConstraint(condition=models.Q(stage__in=PhotoStage.values),
                                               name="grv_assignment_photo_stage")]


class CompletionSubmission(AppendOnly):
    assignment = models.OneToOneField(FieldAssignment, on_delete=models.PROTECT, related_name="completion")
    note = models.TextField()
    submitted_at = models.DateTimeField(auto_now_add=True)


class CompletionPhoto(AppendOnly):
    submission = models.ForeignKey(CompletionSubmission, on_delete=models.PROTECT, related_name="photos")
    evidence = models.OneToOneField(AssignmentEvidence, on_delete=models.PROTECT, related_name="completion_photo")


class VerificationOutcome(models.TextChoices):
    APPROVED = "approved", "Approved"
    CORRECTION = "correction", "Correction required"


class CompletionVerification(AppendOnly):
    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    completion = models.OneToOneField(CompletionSubmission, on_delete=models.PROTECT, related_name="verification")
    officer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    outcome = models.CharField(max_length=12, choices=VerificationOutcome.choices)
    notes_reviewed = models.BooleanField(default=False)
    evidence_reviewed = models.BooleanField(default=False)
    addresses_grievance = models.BooleanField(default=False)
    summary = models.CharField(max_length=2000, blank=True)
    correction_reason = models.CharField(max_length=1000, blank=True)
    decided_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.CheckConstraint(
            condition=(models.Q(outcome=VerificationOutcome.APPROVED, notes_reviewed=True, evidence_reviewed=True,
                                addresses_grievance=True, correction_reason="") & ~models.Q(summary=""))
            | (models.Q(outcome=VerificationOutcome.CORRECTION, summary="") & ~models.Q(correction_reason="")),
            name="grv_valid_verification_decision",
        )]


class PublishedCompletionPhoto(AppendOnly):
    verification = models.ForeignKey(CompletionVerification, on_delete=models.PROTECT, related_name="published_photos")
    photo = models.OneToOneField(CompletionPhoto, on_delete=models.PROTECT)
    public_content = models.BinaryField()


class ResolutionOutcome(models.TextChoices):
    CONFIRMED = "confirmed", "Confirmed"
    REJECTED = "rejected", "Rejected"


class CitizenResolutionDecision(AppendOnly):
    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    verification = models.OneToOneField(CompletionVerification, on_delete=models.PROTECT, related_name="response")
    citizen = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    outcome = models.CharField(max_length=12, choices=ResolutionOutcome.choices)
    reason = models.CharField(max_length=1000, blank=True)
    decided_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.CheckConstraint(
            condition=models.Q(outcome=ResolutionOutcome.CONFIRMED, reason="")
            | (models.Q(outcome=ResolutionOutcome.REJECTED) & ~models.Q(reason="")),
            name="grv_valid_resolution_decision",
        )]


class RoutingTransfer(AppendOnly):
    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    grievance = models.ForeignKey(Grievance, on_delete=models.PROTECT, related_name="transfers")
    reopening = models.ForeignKey(CitizenResolutionDecision, on_delete=models.PROTECT)
    revision = models.PositiveIntegerField()
    from_jurisdiction = models.ForeignKey(OperatingJurisdiction, on_delete=models.PROTECT, related_name="+")
    from_department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="+")
    target_jurisdiction = models.ForeignKey(OperatingJurisdiction, on_delete=models.PROTECT, related_name="+")
    target_department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="+")
    authorized_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    reason = models.CharField(max_length=1000)
    authorized_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["grievance", "revision"], name="grv_unique_transfer_revision"),
            models.CheckConstraint(condition=models.Q(revision__gt=0) & ~models.Q(reason="")
                                   & ~models.Q(from_department=models.F("target_department")),
                                   name="grv_valid_transfer"),
        ]


class Notification(models.Model):
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    event = models.ForeignKey(GrievanceEvent, on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["recipient", "event"], name="grv_notification_once_per_event")]
        indexes = [models.Index(fields=["recipient", "-created_at"], name="grv_notification_inbox_idx")]
