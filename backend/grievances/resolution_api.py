from django.db.models import F, OuterRef, Subquery
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import generics, serializers, status
from rest_framework.response import Response
from rest_framework.reverse import reverse
from rest_framework.views import APIView

from accounts.models import Role
from config.api import ListPagination, StrictSerializer, validated

from . import models, resolution
from .fieldwork_api import CompletionOutput, ReasonInput, VerificationChecklist
from .serializers import GrievanceOutput
from .views import GrievanceAPI, private_download


class ApprovalInput(StrictSerializer):
    expected_completion = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    checklist = VerificationChecklist()
    summary = serializers.CharField(max_length=2000)
    photo_refs = serializers.ListField(child=serializers.UUIDField(), max_length=40, required=False)


class CitizenResponseInput(StrictSerializer):
    expected_verification = serializers.UUIDField()


class RejectResolutionInput(CitizenResponseInput, ReasonInput):
    pass


class TransferInput(ReasonInput):
    expected_resolution = serializers.UUIDField()
    expected_transfer = serializers.UUIDField(required=False, allow_null=True)
    target_jurisdiction = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    target_department = serializers.IntegerField(min_value=1, max_value=2**63 - 1)


class VerificationOutput(serializers.ModelSerializer):
    class Meta:
        model = models.CompletionVerification
        fields = ("reference", "completion", "officer", "outcome", "notes_reviewed", "evidence_reviewed",
                  "addresses_grievance", "summary", "correction_reason", "decided_at")


class CitizenResponseOutput(serializers.ModelSerializer):
    verification = serializers.UUIDField(source="verification.reference")
    closed_at = serializers.SerializerMethodField()

    def get_closed_at(self, result):
        if result.outcome == models.ResolutionOutcome.CONFIRMED:
            return serializers.DateTimeField().to_representation(result.decided_at)
        return None

    class Meta:
        model = models.CitizenResolutionDecision
        fields = ("reference", "verification", "outcome", "reason", "decided_at", "closed_at")


class CitizenResolutionOutput(serializers.ModelSerializer):
    verified_at = serializers.DateTimeField(source="decided_at")
    submitted_at = serializers.DateTimeField(source="completion.submitted_at")
    response = CitizenResponseOutput(read_only=True)
    photos = serializers.SerializerMethodField()
    actionable = serializers.SerializerMethodField()

    def get_photos(self, verification):
        request = self.context["request"]
        grievance = self.context["grievance"]
        return [{"reference": str(item.photo.evidence.upload.reference), "stage": item.photo.evidence.stage,
                 "media_type": item.photo.evidence.upload.media_type,
                 "url": reverse("api-resolution-photo", kwargs={"reference": grievance.reference,
                                "verification": verification.reference, "photo": item.photo.evidence.upload.reference},
                                request=request)} for item in verification.published_photos.all()]

    def get_actionable(self, verification):
        return (self.context["grievance"].status == models.GrievanceStatus.AWAITING_CITIZEN
                and not hasattr(verification, "response"))

    class Meta:
        model = models.CompletionVerification
        fields = ("reference", "summary", "submitted_at", "verified_at", "photos", "actionable", "response")


class TransferOutput(serializers.ModelSerializer):
    reopening = serializers.UUIDField(source="reopening.reference")

    class Meta:
        model = models.RoutingTransfer
        fields = ("reference", "reopening", "revision", "from_jurisdiction", "from_department", "target_jurisdiction",
                  "target_department", "authorized_by", "reason", "authorized_at")


class ReopenedScopeOutput(GrievanceOutput):
    expected_resolution = serializers.UUIDField()
    expected_transfer = serializers.UUIDField(source="current_transfer.reference", allow_null=True)

    class Meta(GrievanceOutput.Meta):
        fields = (*GrievanceOutput.Meta.fields, "expected_resolution", "expected_transfer")


class VerificationDetail(GrievanceAPI, APIView):
    allowed_roles = (Role.OFFICER, Role.ADMINISTRATOR)

    def get(self, request, reference):
        grievance = self.grievance()
        latest = grievance.assignments.order_by("-pk").first()
        if latest is None:
            return Response({"completion": None, "verification": None, "response": None})
        if (request.user.role == Role.OFFICER
                and latest.membership_period.membership.department_id != grievance.handling_department_id):
            return Response({"completion": None, "verification": None, "response": None})
        completion = getattr(latest, "completion", None)
        verification = getattr(completion, "verification", None)
        response = getattr(verification, "response", None)
        return Response({"completion": CompletionOutput(completion).data if completion else None,
                         "verification": VerificationOutput(verification).data if verification else None,
                         "response": CitizenResponseOutput(response).data if response else None})


class Approve(GrievanceAPI, APIView):
    allowed_roles = (Role.OFFICER,)

    def post(self, request, reference):
        verification = resolution.verify(request.user, reference, outcome=models.VerificationOutcome.APPROVED,
                                         **validated(request, ApprovalInput))
        return Response(VerificationOutput(verification).data)


class ResolutionDetail(GrievanceAPI, APIView):
    allowed_roles = (Role.CITIZEN,)

    def get(self, request, reference):
        grievance = self.grievance()
        approvals = models.CompletionVerification.objects.filter(
            completion__assignment__grievance=grievance, outcome=models.VerificationOutcome.APPROVED,
        ).select_related("completion", "response").prefetch_related("published_photos__photo__evidence__upload")
        approval = approvals.order_by("-completion__assignment_id").first()
        if approval is None:
            raise Http404
        return Response(CitizenResolutionOutput(approval, context={"request": request, "grievance": grievance}).data)


class CitizenPhoto(GrievanceAPI, APIView):
    allowed_roles = (Role.CITIZEN,)

    def get(self, request, reference, verification, photo):
        grievance = self.grievance()
        publication = get_object_or_404(
            models.PublishedCompletionPhoto.objects.select_related("photo__evidence__upload").filter(
                verification__completion__assignment__grievance=grievance,
                verification__outcome=models.VerificationOutcome.APPROVED,
                verification__completion_id=F("photo__submission_id"),
                photo__evidence__assignment__grievance=grievance,
            ), verification__reference=verification, photo__evidence__upload__reference=photo,
        )
        return private_download(photo, publication.public_content, content_type=publication.photo.evidence.upload.media_type)


class CitizenRespond(GrievanceAPI, APIView):
    allowed_roles = (Role.CITIZEN,)
    outcome = None

    def post(self, request, reference):
        schema = RejectResolutionInput if self.outcome == models.ResolutionOutcome.REJECTED else CitizenResponseInput
        result = resolution.respond(request.user, reference, outcome=self.outcome, **validated(request, schema))
        return Response(CitizenResponseOutput(result).data)


class ReopenedScopeQueue(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.ADMINISTRATOR,)
    serializer_class = ReopenedScopeOutput
    pagination_class = ListPagination

    def get_queryset(self):
        latest = models.GrievanceEvent.objects.filter(
            grievance_id=OuterRef("pk"), kind="resolution_rejected",
        ).order_by("-pk").values("resolution__reference")[:1]
        return self.grievance_queryset().filter(pk__in=resolution.inactive_reopened_grievances()).annotate(
            expected_resolution=Subquery(latest),
        ).order_by("created_at", "pk")


class RoutingTransfers(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.ADMINISTRATOR,)
    serializer_class = TransferOutput
    pagination_class = ListPagination

    def get_queryset(self):
        return self.grievance().transfers.select_related("reopening").order_by("revision")

    def post(self, request, reference):
        transfer = resolution.authorize_transfer(request.user, reference, **validated(request, TransferInput))
        return Response(self.get_serializer(transfer).data, status=status.HTTP_200_OK)
