from django.db import IntegrityError, transaction
from django.db.models import OuterRef, Q, Subquery
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from accounts.permissions import IsAdministrator
from config.api import ListPagination, StrictSerializer, validated
from organization.models import OperatingJurisdiction, StateOrUnionTerritory
from organization.services import current_departments
from organization.views import departments_for

from . import models, serializers, services


class GrievanceAccess(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return user.is_authenticated and user.is_active and user.role in view.allowed_roles


class GrievanceAPI:
    permission_classes = [GrievanceAccess]
    allowed_roles = (Role.CITIZEN, Role.OFFICER, Role.ADMINISTRATOR)

    def grievance_queryset(self):
        records = services.accessible_grievances(self.request.user).select_related("location", "sla", "current_transfer")
        if self.request.user.role in (Role.OFFICER, Role.ADMINISTRATOR):
            latest = models.FieldAssignment.objects.filter(grievance_id=OuterRef("pk")).order_by("-pk")
            return records.annotate(fieldwork_anchor=Subquery(latest.values("reference")[:1]))
        return records

    def grievance(self):
        return get_object_or_404(self.grievance_queryset(), reference=self.kwargs["reference"])


class GrievanceList(GrievanceAPI, generics.ListAPIView):
    serializer_class = serializers.GrievanceOutput
    pagination_class = ListPagination

    def get_queryset(self):
        return self.grievance_queryset().order_by("-created_at", "-pk")

    def post(self, request):
        if request.user.role != Role.CITIZEN:
            raise PermissionDenied("Only Citizens can submit grievances.")
        grievance, created = services.submit(request.user, **validated(request, serializers.Submission))
        return Response(self.get_serializer(grievance).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class GrievanceDetail(GrievanceAPI, APIView):
    def get(self, request, reference):
        return Response(serializers.GrievanceOutput(self.grievance(), context={"request": request}).data)


class GrievanceHistory(GrievanceAPI, generics.ListAPIView):
    pagination_class = ListPagination

    def get_serializer_class(self):
        if self.request.user.role == Role.CITIZEN:
            return serializers.CitizenHistoryOutput
        return serializers.StaffHistoryOutput

    def get_queryset(self):
        grievance = self.grievance()
        events = grievance.events.order_by("id")
        if self.request.user.role == Role.CITIZEN:
            return events.filter(citizen_visible=True)
        events = events.select_related("actor", "verification", "resolution", "routing_transfer")
        if self.request.user.role == Role.OFFICER and grievance.current_transfer_id:
            return events.filter(department_id=grievance.handling_department_id)
        return events


class EvidenceCollection(GrievanceAPI, generics.ListAPIView):
    serializer_class = serializers.EvidenceOutput
    pagination_class = ListPagination

    def get_queryset(self):
        evidence = self.grievance().evidence.order_by("id")
        return evidence.filter(evidence_scope(self.request.user))


def evidence_scope(user):
    if user.role == Role.CITIZEN:
        return Q(field_photo__isnull=True)
    if user.role == Role.OFFICER:
        return Q(field_photo__isnull=True) | Q(
            field_photo__assignment__membership_period__membership__department_id__in=current_departments(user),
        )
    return Q()


class UploadEvidence(GrievanceAPI, APIView):
    allowed_roles = (Role.CITIZEN,)
    parser_classes = (MultiPartParser,)

    def post(self, request):
        upload = services.upload_evidence(request.user, **validated(request, serializers.EvidenceInput))
        return Response(serializers.EvidenceOutput(upload).data, status=status.HTTP_201_CREATED)


class EvidenceDownload(GrievanceAPI, APIView):
    def get(self, request, reference):
        allowed = Q(grievance__in=services.accessible_grievances(request.user))
        if request.user.role == Role.CITIZEN:
            allowed |= Q(owner=request.user, grievance__isnull=True)
        upload = get_object_or_404(models.EvidenceUpload.objects.select_related("content").filter(
            allowed & evidence_scope(request.user)),
                                   reference=reference)
        return evidence_response(upload)


def evidence_response(upload):
    return private_download(upload.reference, upload.content.data)


def private_download(reference, data, *, content_type="application/octet-stream"):
    response = HttpResponse(bytes(data), content_type=content_type)
    extension = {"image/jpeg": ".jpg", "image/png": ".png"}.get(content_type, "")
    response["Content-Disposition"] = f'attachment; filename="evidence-{reference}{extension}"'
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


class Suggestions(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.CITIZEN,)
    serializer_class = serializers.SuggestionOutput
    pagination_class = ListPagination

    def get_queryset(self):
        grievance = self.grievance()
        return grievance.suggestions.select_related("candidate__category").filter(
            candidate__jurisdiction=grievance.jurisdiction
        ).exclude(candidate__status=models.GrievanceStatus.REJECTED).order_by("-score", "-candidate_id")


class DuplicateDecision(GrievanceAPI, APIView):
    allowed_roles = (Role.CITIZEN,)

    def post(self, request, reference):
        data = validated(request, serializers.DuplicateInput)
        decision = services.decide_duplicate(request.user, reference, data.get("target"))
        return Response(serializers.DecisionOutput(decision).data)


class OfficerQueue(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.OFFICER,)
    serializer_class = serializers.GrievanceOutput
    pagination_class = ListPagination

    def get_queryset(self):
        return self.grievance_queryset().filter(status=models.GrievanceStatus.QUEUED).order_by("created_at", "pk")


class IntakeReview(GrievanceAPI, APIView):
    allowed_roles = (Role.OFFICER,)

    def post(self, request, reference):
        validated(request, StrictSerializer)
        grievance = services.review_intake(request.user, reference)
        return Response(serializers.GrievanceOutput(grievance).data)


class IntakeRejection(GrievanceAPI, APIView):
    allowed_roles = (Role.OFFICER,)

    def post(self, request, reference):
        grievance = services.review_intake(request.user, reference, **validated(request, serializers.RejectionInput))
        return Response(serializers.GrievanceOutput(grievance).data)


class RejectionOptions(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.OFFICER,)
    serializer_class = serializers.RejectionConfig
    pagination_class = ListPagination

    def get_queryset(self):
        grievance = self.grievance()
        return models.IntakeRejectionRule.objects.filter(
            availability__jurisdiction=grievance.jurisdiction, availability__category=grievance.category,
            availability__is_active=True, is_active=True, eligible_status=grievance.status,
        ).order_by("code")


class AdministratorQueue(GrievanceAPI, generics.ListAPIView):
    allowed_roles = (Role.ADMINISTRATOR,)
    serializer_class = serializers.GrievanceOutput
    pagination_class = ListPagination
    sla_only = False

    def get_queryset(self):
        records = self.grievance_queryset().order_by("created_at", "pk")
        if self.sla_only:
            return records.filter(sla_review_required=True)
        return records.filter(status=models.GrievanceStatus.UNRESOLVED)


class RetryRouting(GrievanceAPI, APIView):
    allowed_roles = (Role.ADMINISTRATOR,)

    def post(self, request, reference):
        validated(request, StrictSerializer)
        grievance = services.retry_routing(request.user, reference)
        return Response(serializers.GrievanceOutput(grievance).data)


class JurisdictionDirectory(generics.ListAPIView):
    serializer_class = serializers.JurisdictionConfig
    pagination_class = ListPagination
    def get_queryset(self):
        return published_jurisdictions(self.request.user).order_by("name", "id")


class RegionDirectory(generics.ListAPIView):
    serializer_class = serializers.RegionConfig
    pagination_class = ListPagination
    def get_queryset(self):
        regions = StateOrUnionTerritory.objects.filter(is_active=True).order_by("name", "id")
        if self.request.user.role in (Role.OFFICER, Role.FIELD_WORKER):
            return regions.filter(pk__in=published_jurisdictions(self.request.user).values("region_id"))
        return regions


def published_jurisdictions(user):
    scopes = OperatingJurisdiction.objects.filter(is_active=True, region__is_active=True)
    if user.role in (Role.OFFICER, Role.FIELD_WORKER):
        return scopes.filter(pk__in=departments_for(user).values("jurisdiction_id"))
    return scopes


class CategoryDirectory(generics.ListAPIView):
    serializer_class = serializers.CategoryOption
    pagination_class = ListPagination

    def get_queryset(self):
        jurisdiction = get_object_or_404(published_jurisdictions(self.request.user), pk=self.kwargs["jurisdiction"])
        rows = models.CategoryAvailability.objects.filter(
            jurisdiction=jurisdiction, is_active=True, category__is_active=True,
        ).select_related("category").order_by("category__name", "id")
        return [item for item in rows if services.category_available(item.category, jurisdiction)]


CONFIGURATION = {
    "regions": serializers.RegionConfig,
    "jurisdictions": serializers.JurisdictionConfig,
    "service-area-types": serializers.AreaKindConfig,
    "service-area-parent-rules": serializers.ParentRuleConfig,
    "categories": serializers.CategoryConfig,
    "category-availability": serializers.AvailabilityConfig,
    "routing-rules": serializers.RoutingConfig,
    "duplicate-policies": serializers.MatchConfig,
    "sla-policies": serializers.SLAConfig,
    "rejection-rules": serializers.RejectionConfig,
}


class ConfigurationResource:
    permission_classes = [IsAdministrator]

    def get_serializer_class(self):
        try:
            return CONFIGURATION[self.kwargs["resource"]]
        except KeyError as error:
            raise Http404 from error

    def get_queryset(self):
        return self.get_serializer_class().Meta.model.objects.order_by("pk")

    def lock_scope(self, values, instance=None):
        scope = values.get("jurisdiction") or getattr(instance, "jurisdiction", None)
        relation = {"sla-policies": "routing_rule", "rejection-rules": "availability",
                    "service-area-parent-rules": "child_kind"}.get(self.kwargs["resource"])
        if relation and scope is None:
            linked = values.get(relation) or getattr(instance, relation, None)
            scope = linked.jurisdiction if linked else None
        if scope:
            OperatingJurisdiction.objects.select_for_update().get(pk=scope.pk)

    def save_config(self, serializer, before):
        record = serializer.save()
        models.ConfigurationEvent.objects.create(
            actor=self.request.user, object_type=record._meta.label_lower, object_id=record.pk,
            before=before, after=dict(serializer.data),
        )


class ConfigurationList(ConfigurationResource, generics.ListCreateAPIView):
    pagination_class = ListPagination

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                services.lock_actor(self.request.user, Role.ADMINISTRATOR)
                self.lock_scope(serializer.validated_data)
                self.save_config(serializer, None)
        except IntegrityError as error:
            if error.args and (error.args[0] == 1062 or str(error).startswith("UNIQUE constraint failed:")):
                raise ValidationError("This configuration already exists.") from error
            raise


class ConfigurationDetail(ConfigurationResource, generics.RetrieveAPIView):
    def patch(self, request, resource, pk):
        with transaction.atomic():
            services.lock_actor(request.user, Role.ADMINISTRATOR)
            current = self.get_object()
            self.lock_scope({}, current)
            row = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
            before = dict(self.get_serializer(row).data)
            serializer = self.get_serializer(row, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            self.save_config(serializer, before)
        return Response(serializer.data)
