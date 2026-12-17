"""Read-only Administrator projections. No reporting tables or event writes."""
from datetime import UTC, date, datetime, time, timedelta

from django.db.models import Count, Exists, OuterRef, Q
from django.db.models.functions import Coalesce, TruncMonth
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from accounts.permissions import IsAdministrator
from config.api import ListPagination, StrictSerializer
from organization.models import MembershipPeriod

from . import models


class DateRange(StrictSerializer):
    start = serializers.DateField(required=False)
    end = serializers.DateField(required=False)

    def validate(self, attrs):
        start, end = attrs.get("start"), attrs.get("end")
        if start and end and start > end:
            raise serializers.ValidationError("From must be on or before To.")
        if any(day and day.year < 1000 for day in (start, end)):
            raise serializers.ValidationError("Dates must be within the database date range.")
        return attrs

    def apply(self, records, field="created_at"):
        start, end = self.validated_data.get("start"), self.validated_data.get("end")
        if start:
            records = records.filter(**{field + "__gte": datetime.combine(start, time.min, UTC)})
        if end and end < date.max:
            records = records.filter(**{field + "__lt": datetime.combine(end + timedelta(days=1), time.min, UTC)})
        return records


class AnalyticsFilters(DateRange):
    jurisdiction = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)


def analytics(cases):
    # Keep one row per grievance. Joining attempts/events would multiply the totals.
    status = models.GrievanceStatus
    now = timezone.now()
    active = ~Q(status__in=[status.CLOSED, status.REJECTED])
    overdue = active & Q(sla__resolution_due_at__lt=now)
    reopened = models.GrievanceEvent.objects.filter(grievance_id=OuterRef("pk"), kind="resolution_rejected")
    totals = cases.aggregate(
        total=Count("pk"), closed=Count("pk", filter=Q(status=status.CLOSED)),
        rejected=Count("pk", filter=Q(status=status.REJECTED)),
        active=Count("pk", filter=active), with_deadlines=Count("sla"),
        past_resolution_deadline=Count("pk", filter=overdue),
        ever_reopened=Count("pk", filter=Exists(reopened)),
    )
    statuses = cases.values("status").annotate(value=Count("pk")).order_by("status")
    months = cases.annotate(month=TruncMonth("created_at", tzinfo=UTC)).values("month").annotate(
        received=Count("pk"), closed=Count("pk", filter=Q(status=status.CLOSED)),
    ).order_by("month")
    departments = cases.values(
        code=Coalesce("current_transfer__target_department__code", "department__code"),
        name=Coalesce("current_transfer__target_department__name", "department__name"),
        authority=Coalesce("current_transfer__target_jurisdiction__code", "jurisdiction__code"),
    ).annotate(total=Count("pk"), closed=Count("pk", filter=Q(status=status.CLOSED)),
               past_due=Count("pk", filter=overdue)).order_by("-total", "authority", "code")
    jurisdictions = cases.values(
        code=Coalesce("current_transfer__target_jurisdiction__code", "jurisdiction__code"),
        name=Coalesce("current_transfer__target_jurisdiction__name", "jurisdiction__name"),
    ).annotate(value=Count("pk")).order_by("-value", "code")
    attempts = models.FieldAssignment.objects.filter(grievance__in=cases)
    return {
        **totals, "as_of": now,
        "statuses": [{"label": status(row["status"]).label, "value": row["value"]} for row in statuses],
        "monthly": [{**row, "month": row["month"].strftime("%Y-%m")} for row in months],
        "departments": list(departments), "jurisdictions": list(jurisdictions),
        "workflow": attempts.aggregate(
            attempts=Count("pk"), open_attempts=Count("pk", filter=Q(ended_at__isnull=True)),
            submissions=Count("completion"),
            corrections=Count("pk", filter=Q(completion__verification__outcome=models.VerificationOutcome.CORRECTION)),
            approvals=Count("pk", filter=Q(completion__verification__outcome=models.VerificationOutcome.APPROVED)),
        ),
    }


@method_decorator(never_cache, name="dispatch")
class Analytics(APIView):
    permission_classes = [IsAdministrator]

    def get(self, request):
        filters = AnalyticsFilters(data=request.query_params)
        filters.is_valid(raise_exception=True)
        cases = filters.apply(models.Grievance.objects.all())
        scope = filters.validated_data.get("jurisdiction")
        if scope:
            cases = cases.alias(
                handling_scope=Coalesce("current_transfer__target_jurisdiction_id", "jurisdiction_id")
            ).filter(handling_scope=scope)
        return Response(analytics(cases))


class AuditFilters(DateRange):
    source = serializers.ChoiceField(choices=("workflow", "configuration", "membership_start", "membership_end"),
                                      default="workflow")
    actor_role = serializers.ChoiceField(choices=Role.choices, required=False)
    reference = serializers.UUIDField(required=False)
    page = serializers.IntegerField(min_value=1, required=False)

    def validate(self, attrs):
        if attrs["source"] != "workflow" and ("actor_role" in attrs or "reference" in attrs):
            raise serializers.ValidationError("Role and grievance filters require workflow events.")
        return super().validate(attrs)


class WorkflowEntry(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.get_full_name", read_only=True, default=None)
    grievance = serializers.UUIDField(source="grievance.reference")
    assignment = serializers.UUIDField(source="assignment.reference", default=None)
    verification = serializers.UUIDField(source="verification.reference", default=None)
    resolution = serializers.UUIDField(source="resolution.reference", default=None)
    transfer = serializers.UUIDField(source="routing_transfer.reference", default=None)
    rejection_reason = serializers.SerializerMethodField()

    def get_rejection_reason(self, event):
        return event.message if event.kind == "intake_rejected" else None

    class Meta:
        model = models.GrievanceEvent
        fields = ("id", "created_at", "kind", "actor_id", "actor_name", "actor_role", "grievance", "department_id",
                  "from_status", "to_status", "assignment", "verification", "resolution", "transfer",
                  "rejection_reason")


class ConfigurationEntry(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.get_full_name", read_only=True)
    kind = serializers.SerializerMethodField()

    def get_kind(self, event):
        return "configuration_created" if event.before is None else "configuration_updated"

    class Meta:
        model = models.ConfigurationEvent
        fields = ("id", "created_at", "actor_id", "actor_name", "kind", "object_type", "object_id")


class MembershipEntry(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.get_full_name", read_only=True)
    department_id = serializers.IntegerField(source="membership.department_id")

    class Meta:
        model = MembershipPeriod
        fields = ("id", "membership_id", "department_id", "user_id", "user_name", "started_at", "ended_at")


class AuditPagination(ListPagination):
    page_size = 8


@method_decorator(never_cache, name="dispatch")
class AuditLog(generics.ListAPIView):
    permission_classes = [IsAdministrator]
    pagination_class = AuditPagination

    def get_queryset(self):
        filters = AuditFilters(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        params = filters.validated_data
        source = params["source"]
        field = "created_at"
        if source == "workflow":
            records = models.GrievanceEvent.objects.select_related(
                "actor", "grievance", "assignment", "verification", "resolution", "routing_transfer"
            ).only("id", "created_at", "kind", "actor_id", "actor_role", "department_id", "message",
                   "from_status", "to_status", "grievance__reference", "assignment__reference",
                   "verification__reference", "resolution__reference", "routing_transfer__reference",
                   "actor__first_name", "actor__last_name")
            if "actor_role" in params:
                records = records.filter(actor_role=params["actor_role"])
            if "reference" in params:
                records = records.filter(grievance__reference=params["reference"])
        elif source == "configuration":
            records = models.ConfigurationEvent.objects.select_related("actor").only(
                "id", "created_at", "actor_id", "object_type", "object_id", "before",
                "actor__first_name", "actor__last_name",
            )
        else:
            field = "started_at" if source == "membership_start" else "ended_at"
            records = MembershipPeriod.objects.select_related("membership", "user").filter(**{field + "__isnull": False})
        return filters.apply(records, field).order_by("-" + field, "-pk")

    def get_serializer_class(self):
        return {"workflow": WorkflowEntry, "configuration": ConfigurationEntry}.get(
            self.request.query_params.get("source", "workflow"), MembershipEntry
        )
