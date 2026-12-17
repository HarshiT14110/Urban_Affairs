from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role, User
from config.api import ListPagination, StrictSerializer, validated

from . import fieldwork, models, resolution, services
from .serializers import GrievanceOutput, LocationOutput
from .views import GrievanceAccess, GrievanceAPI, evidence_response


class OfferInput(StrictSerializer):
    worker_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1)


class ReasonInput(StrictSerializer):
    reason = serializers.CharField(max_length=1000)


class CorrectionInput(ReasonInput):
    expected_assignment = serializers.UUIDField()


class ReassignmentInput(CorrectionInput, OfferInput):
    pass


class VerificationChecklist(StrictSerializer):
    notes_reviewed = serializers.BooleanField()
    evidence_reviewed = serializers.BooleanField()
    addresses_grievance = serializers.BooleanField()


class VerificationCorrectionInput(ReasonInput):
    expected_completion = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)
    expected_assignment = serializers.UUIDField(required=False)
    checklist = VerificationChecklist(required=False)

    def validate(self, attrs):
        if not ("expected_completion" in attrs or "expected_assignment" in attrs):
            raise serializers.ValidationError({"expected_completion": "Identify the current completion."})
        return attrs


class NoteInput(StrictSerializer):
    note = serializers.CharField(max_length=2000)


class CompletionInput(NoteInput):
    before_photos = serializers.ListField(child=serializers.UUIDField(), min_length=1,
                                          max_length=fieldwork.MAX_PHOTOS_PER_STAGE)
    after_photos = serializers.ListField(child=serializers.UUIDField(), min_length=1,
                                         max_length=fieldwork.MAX_PHOTOS_PER_STAGE)


class PhotoInput(StrictSerializer):
    stage = serializers.ChoiceField(choices=models.PhotoStage.choices)
    file = serializers.FileField(allow_empty_file=False)


class PhotoOutput(serializers.ModelSerializer):
    reference = serializers.UUIDField(source="upload.reference")
    created_at = serializers.DateTimeField(source="upload.created_at")

    class Meta:
        model = models.AssignmentEvidence
        fields = ("reference", "stage", "created_at")


class CompletionOutput(serializers.ModelSerializer):
    photos = serializers.SerializerMethodField()

    def get_photos(self, completion):
        return PhotoOutput([item.evidence for item in completion.photos.all()], many=True).data

    class Meta:
        model = models.CompletionSubmission
        fields = ("id", "note", "submitted_at", "photos")


class AssignmentOutput(serializers.ModelSerializer):
    worker_name = serializers.CharField(source="worker.get_full_name", read_only=True)
    previous = serializers.UUIDField(source="previous.reference", allow_null=True)
    completion = CompletionOutput(read_only=True)

    class Meta:
        model = models.FieldAssignment
        fields = ("reference", "status", "worker", "worker_name", "membership_period", "assigned_by", "previous", "offered_at",
                  "accepted_at", "started_at", "ended_at", "completion")


class TaskOutput(serializers.ModelSerializer):
    title = serializers.CharField(source="grievance.title")
    category = serializers.IntegerField(source="grievance.category_id")
    service_area = serializers.IntegerField(source="grievance.location.service_area_id")
    description = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()

    def get_description(self, attempt):
        return attempt.grievance.description if attempt.accepted_at else None

    def get_location(self, attempt):
        return LocationOutput(attempt.grievance.location).data if attempt.accepted_at else None

    class Meta:
        model = models.FieldAssignment
        fields = ("reference", "status", "title", "category", "service_area", "description", "location", "offered_at",
                  "accepted_at", "started_at", "ended_at")


class WorkerOutput(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "first_name", "last_name")


class OfficerFieldworkQueue(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.OFFICER,)
    serializer_class = GrievanceOutput
    pagination_class = ListPagination

    def get_queryset(self):
        states = models.GrievanceStatus
        return self.grievance_queryset().filter(status__in=(
            states.REVIEWED, states.FIELD_TRIAGE, states.FIELD_OFFERED, states.FIELD_ACCEPTED,
            states.FIELD_IN_PROGRESS, states.AWAITING_VERIFICATION, states.REOPENED,
        )).order_by("created_at", "pk")


class EligibleWorkers(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.OFFICER,)
    serializer_class = WorkerOutput
    pagination_class = ListPagination

    def get_queryset(self):
        return fieldwork.eligible_workers(self.grievance())


class AssignmentCollection(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.OFFICER, Role.ADMINISTRATOR)
    serializer_class = AssignmentOutput
    pagination_class = ListPagination

    def get_queryset(self):
        grievance = self.grievance()
        attempts = grievance.assignments.all()
        if self.request.user.role == Role.OFFICER:
            attempts = attempts.filter(membership_period__membership__department_id=grievance.handling_department_id)
        return attempts.select_related("worker", "previous", "completion").prefetch_related(
            "completion__photos__evidence__upload"
        ).order_by("id")

    def post(self, request, reference):
        if request.user.role != Role.OFFICER:
            self.permission_denied(request)
        attempt = fieldwork.offer(request.user, reference, **validated(request, OfferInput))
        return Response(AssignmentOutput(attempt).data, status=status.HTTP_201_CREATED)


class Reassign(GrievanceAPI, APIView):
    allowed_roles = (Role.OFFICER,)

    def post(self, request, reference):
        attempt = fieldwork.offer(request.user, reference, **validated(request, ReassignmentInput))
        return Response(AssignmentOutput(attempt).data, status=status.HTTP_201_CREATED)


class RequestCorrection(GrievanceAPI, APIView):
    allowed_roles = (Role.OFFICER,)

    def post(self, request, reference):
        result = resolution.verify(request.user, reference, outcome=models.VerificationOutcome.CORRECTION,
                                   **validated(request, VerificationCorrectionInput))
        payload = GrievanceOutput(result.completion.assignment.grievance).data
        payload["verification"] = {"reference": str(result.reference), "completion": result.completion_id,
                                   "outcome": result.outcome, "decided_at": result.decided_at}
        return Response(payload)


class WorkerAPI:
    allowed_roles = (Role.FIELD_WORKER,)
    permission_classes = [GrievanceAccess]
    serializer_class = TaskOutput

    def task_queryset(self):
        return fieldwork.worker_assignments(self.request.user).select_related("grievance__location").order_by("id")

    def get_queryset(self):
        return self.task_queryset()

    def assignment(self):
        return get_object_or_404(self.task_queryset(), reference=self.kwargs["reference"])


class WorkerTasks(WorkerAPI, generics.ListAPIView):
    pagination_class = ListPagination


class WorkerTask(WorkerAPI, generics.RetrieveAPIView):
    lookup_field = "reference"


class WorkerAction(WorkerAPI, APIView):
    action = ""
    operations = {
        "accept": (StrictSerializer, fieldwork.respond, {"accept": True}),
        "decline": (ReasonInput, fieldwork.respond, {"accept": False}),
        "start": (StrictSerializer, fieldwork.start, {}),
        "progress": (NoteInput, fieldwork.progress, {}),
        "submit": (CompletionInput, fieldwork.submit_completion, {}),
    }

    def post(self, request, reference):
        input_serializer, service, options = self.operations[self.action]
        attempt = service(request.user, reference, **options, **validated(request, input_serializer))
        return Response(TaskOutput(attempt).data)


class WorkerPhotos(WorkerAPI, generics.ListAPIView):
    serializer_class = PhotoOutput
    pagination_class = ListPagination
    parser_classes = (MultiPartParser,)

    def get_queryset(self):
        return self.assignment().photos.filter(upload__owner=self.request.user).select_related("upload").order_by("id")

    def post(self, request, reference):
        photo = fieldwork.upload_photo(request.user, reference, **validated(request, PhotoInput))
        return Response(PhotoOutput(photo).data, status=status.HTTP_201_CREATED)


class WorkerPhotoDownload(WorkerAPI, APIView):
    def get(self, request, reference, photo):
        attempt = self.assignment()
        evidence = get_object_or_404(attempt.photos.select_related("upload__content"),
                                    upload__reference=photo, upload__owner=request.user)
        return evidence_response(evidence.upload)


class NotificationOutput(serializers.ModelSerializer):
    kind = serializers.CharField(source="event.kind")
    grievance = serializers.UUIDField(source="event.grievance.reference")
    assignment = serializers.UUIDField(source="event.assignment.reference", allow_null=True)
    message = serializers.SerializerMethodField()

    def get_message(self, notification):
        return {
            "assignment_offered": "A field assignment is awaiting your response.",
            "assignment_declined": "A field assignment was declined and needs Officer review.",
            "assignment_interrupted": "A field assignment was interrupted and needs Officer review.",
            "field_work_started": "Field work started.",
            "field_completion_submitted": "Field work was submitted for Officer verification.",
            "resolution_verified": "Your grievance resolution was verified and is ready for review.",
            "resolution_confirmed": "The resolution was confirmed and the grievance was closed.",
            "resolution_rejected": "The grievance was reopened after the Citizen rejected the resolution.",
            "reopened_scope_review": "A reopened grievance needs review because its handling scope is inactive.",
            "routing_transfer_authorized": "A reopened grievance was transferred to your department.",
        }.get(notification.event.kind, "A grievance was updated.")

    class Meta:
        model = models.Notification
        fields = ("id", "kind", "grievance", "assignment", "message", "created_at", "read_at")


class CitizenNotificationOutput(NotificationOutput):
    class Meta(NotificationOutput.Meta):
        fields = tuple(field for field in NotificationOutput.Meta.fields if field != "assignment")


class NotificationAccess:
    permission_classes = [GrievanceAccess]
    allowed_roles = Role.values

    def get_serializer_class(self):
        return CitizenNotificationOutput if self.request.user.role == Role.CITIZEN else NotificationOutput

    def get_queryset(self):
        user = self.request.user
        inbox = models.Notification.objects.filter(recipient=user).select_related("event__grievance", "event__assignment")
        if user.role == Role.FIELD_WORKER:
            inbox = inbox.filter(event__assignment__in=fieldwork.worker_assignments(user))
        else:
            inbox = inbox.filter(event__grievance__in=services.accessible_grievances(user))
        if user.role == Role.CITIZEN:
            inbox = inbox.filter(event__citizen_visible=True)
        return inbox.order_by("-created_at", "-pk")


class NotificationInbox(NotificationAccess, generics.ListAPIView):
    pagination_class = ListPagination


class NotificationRead(NotificationAccess, APIView):
    def post(self, request, pk):
        validated(request, StrictSerializer)
        receipt = get_object_or_404(self.get_queryset(), pk=pk)
        self.get_queryset().filter(pk=pk, read_at__isnull=True).update(read_at=timezone.now())
        receipt = get_object_or_404(self.get_queryset(), pk=receipt.pk)
        return Response(self.get_serializer_class()(receipt).data)
