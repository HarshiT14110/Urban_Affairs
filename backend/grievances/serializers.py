from rest_framework import serializers

from accounts.models import Role
from config.api import StrictSerializer
from organization import models as org

from . import models


def citizen_status(status):
    if status in (models.GrievanceStatus.FIELD_OFFERED, models.GrievanceStatus.FIELD_ACCEPTED,
                  models.GrievanceStatus.FIELD_TRIAGE):
        return models.GrievanceStatus.REVIEWED.value
    return status


class Submission(StrictSerializer):
    jurisdiction = serializers.PrimaryKeyRelatedField(queryset=org.OperatingJurisdiction.objects.all())
    category = serializers.PrimaryKeyRelatedField(queryset=models.GrievanceCategory.objects.all())
    service_area = serializers.PrimaryKeyRelatedField(queryset=org.ServiceArea.objects.all())
    title = serializers.CharField(max_length=180)
    description = serializers.CharField(max_length=5000)
    address = serializers.CharField(max_length=300, required=False, allow_blank=True)
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=-90, max_value=90,
                                        required=False, allow_null=True)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=-180, max_value=180,
                                         required=False, allow_null=True)
    evidence_refs = serializers.ListField(child=serializers.UUIDField(), required=False)
    submission_key = serializers.UUIDField(required=False)


class EvidenceInput(StrictSerializer):
    file = serializers.FileField(allow_empty_file=False)


class DuplicateInput(StrictSerializer):
    action = serializers.ChoiceField(choices=("link", "continue"))
    target = serializers.UUIDField(required=False)

    def validate(self, attrs):
        if (attrs["action"] == "link") != ("target" in attrs):
            raise serializers.ValidationError({"target": "Supply a target only when linking."})
        return attrs


class RejectionInput(StrictSerializer):
    rejection_rule = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    explanation = serializers.CharField(max_length=1000)


class LocationOutput(serializers.ModelSerializer):
    class Meta:
        model = models.GrievanceLocation
        fields = ("service_area", "address", "latitude", "longitude")
        read_only_fields = fields


class SLAOutput(serializers.ModelSerializer):
    class Meta:
        model = models.GrievanceSLA
        fields = ("started_at", "response_minutes", "resolution_minutes", "response_due_at", "resolution_due_at")
        read_only_fields = fields


class GrievanceOutput(serializers.ModelSerializer):
    location = LocationOutput(read_only=True)
    sla = SLAOutput(read_only=True)

    class Meta:
        model = models.Grievance
        fields = ("reference", "jurisdiction", "category", "department", "title", "description", "priority",
                  "status", "created_at", "routed_at", "sla_review_required", "location", "sla")
        read_only_fields = fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if request and request.user.role == Role.CITIZEN:
            data["status"] = citizen_status(data["status"])
        if request and request.user.role in (Role.OFFICER, Role.ADMINISTRATOR):
            data["handling_jurisdiction"] = instance.handling_jurisdiction_id
            data["handling_department"] = instance.handling_department_id
            anchor = getattr(instance, "fieldwork_anchor", None)
            data["fieldwork_anchor"] = str(anchor) if anchor else None
        return data


class EvidenceOutput(serializers.ModelSerializer):
    class Meta:
        model = models.EvidenceUpload
        fields = ("reference", "media_type", "size", "created_at")
        read_only_fields = fields


class SuggestionOutput(serializers.ModelSerializer):
    reference = serializers.UUIDField(source="candidate.reference")
    category = serializers.CharField(source="candidate.category.name")
    filed_on = serializers.SerializerMethodField()

    def get_filed_on(self, suggestion):
        return suggestion.candidate.created_at.date().isoformat()

    class Meta:
        model = models.DuplicateSuggestion
        fields = ("reference", "category", "filed_on")
        read_only_fields = fields


class DecisionOutput(serializers.ModelSerializer):
    target = serializers.UUIDField(source="target.reference", allow_null=True)

    class Meta:
        model = models.DuplicateDecision
        fields = ("target", "created_at")
        read_only_fields = fields


class HistoryOutput(serializers.ModelSerializer):
    class Meta:
        model = models.GrievanceEvent
        fields = ("kind", "from_status", "to_status", "message", "created_at")
        read_only_fields = fields


class StaffHistoryOutput(HistoryOutput):
    actor_name = serializers.CharField(source="actor.get_full_name", read_only=True, default=None)
    verification = serializers.SerializerMethodField()
    resolution = serializers.SerializerMethodField()
    routing_transfer = serializers.SerializerMethodField()

    def get_verification(self, event):
        decision = event.verification
        if decision is None:
            return None
        return {"reference": str(decision.reference), "completion": decision.completion_id, "outcome": decision.outcome,
                "summary": decision.summary, "correction_reason": decision.correction_reason,
                "notes_reviewed": decision.notes_reviewed, "evidence_reviewed": decision.evidence_reviewed,
                "addresses_grievance": decision.addresses_grievance}

    def get_resolution(self, event):
        decision = event.resolution
        if decision is None:
            return None
        return {"reference": str(decision.reference), "outcome": decision.outcome, "reason": decision.reason}

    def get_routing_transfer(self, event):
        transfer = event.routing_transfer
        if transfer is None:
            return None
        # The administrator history exposes the transfer reason and both scopes.
        # Target officers receive the operational handover without the earlier scope's internal reasoning.
        request = self.context.get("request")
        data = {"reference": str(transfer.reference), "revision": transfer.revision,
                "target_jurisdiction": transfer.target_jurisdiction_id, "target_department": transfer.target_department_id}
        if request and request.user.role == Role.ADMINISTRATOR:
            data.update(reason=transfer.reason, from_jurisdiction=transfer.from_jurisdiction_id,
                        from_department=transfer.from_department_id)
        return data

    class Meta(HistoryOutput.Meta):
        fields = (*HistoryOutput.Meta.fields, "actor", "actor_name", "actor_role", "department", "rejection_rule", "assignment",
                  "verification", "resolution", "routing_transfer", "details")
        read_only_fields = fields


class CitizenHistoryOutput(HistoryOutput):
    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.kind == "intake_rejected":
            data["message"] = "The grievance was rejected during intake review."
        data["from_status"] = citizen_status(data["from_status"])
        data["to_status"] = citizen_status(data["to_status"])
        return data


class CategoryOption(serializers.ModelSerializer):
    code = serializers.CharField(source="category.code")
    name = serializers.CharField(source="category.name")
    parent = serializers.IntegerField(source="category.parent_id")

    class Meta:
        model = models.CategoryAvailability
        fields = ("category", "code", "name", "parent", "location_requirement", "requires_evidence")
        read_only_fields = fields


class ConfigurationInput(StrictSerializer, serializers.ModelSerializer):
    mutable_fields = ("is_active",)

    def validate_code(self, value):
        return value.lower()

    def to_internal_value(self, data):
        if self.instance is not None and hasattr(data, "keys"):
            immutable = set(data) & (set(self.fields) - set(self.mutable_fields))
            if immutable:
                raise serializers.ValidationError({name: "This field cannot be changed." for name in sorted(immutable)})
        return super().to_internal_value(data)

    def create(self, validated_data):
        record = self.Meta.model(**validated_data)
        record.full_clean()
        record.save(force_insert=True)
        return record

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.full_clean()
        if validated_data:
            time_field = ("updated_at",) if isinstance(instance, org.CodedRecord) else ()
            instance.save(update_fields=(*validated_data, *time_field))
        return instance


class RegionConfig(ConfigurationInput):
    mutable_fields = ("name", "is_active")

    class Meta:
        model = org.StateOrUnionTerritory
        fields = ("id", "code", "name", "kind", "is_active")


class JurisdictionConfig(ConfigurationInput):
    mutable_fields = ("name", "is_active")

    class Meta:
        model = org.OperatingJurisdiction
        fields = ("id", "code", "name", "region", "locality_code", "authority_code", "is_active")


class AreaKindConfig(ConfigurationInput):
    mutable_fields = ("name", "is_active")

    class Meta:
        model = org.ServiceAreaKind
        fields = ("id", "code", "name", "rank", "jurisdiction", "is_active")


class ParentRuleConfig(ConfigurationInput):
    mutable_fields = ()

    class Meta:
        model = org.ServiceAreaParentRule
        fields = ("id", "child_kind", "parent_kind")


class CategoryConfig(ConfigurationInput):
    mutable_fields = ("name", "is_active")

    class Meta:
        model = models.GrievanceCategory
        fields = ("id", "code", "name", "jurisdiction", "parent", "is_active")


class AvailabilityConfig(ConfigurationInput):
    mutable_fields = ("location_requirement", "requires_evidence", "priority", "is_active")

    class Meta:
        model = models.CategoryAvailability
        fields = ("id", "jurisdiction", "category", "location_requirement", "requires_evidence", "priority", "is_active")


class RoutingConfig(ConfigurationInput):
    class Meta:
        model = models.DepartmentRoutingRule
        fields = ("id", "jurisdiction", "category", "service_area", "department", "is_active")


class MatchConfig(ConfigurationInput):
    mutable_fields = ("threshold", "lookback_hours", "same_service_area", "is_active")

    class Meta:
        model = models.MatchPolicy
        fields = ("id", "jurisdiction", "threshold", "lookback_hours", "same_service_area", "is_active")


class SLAConfig(ConfigurationInput):
    mutable_fields = ("response_minutes", "resolution_minutes", "is_active")

    class Meta:
        model = models.SLAPolicy
        fields = ("id", "routing_rule", "response_minutes", "resolution_minutes", "is_active")


class RejectionConfig(ConfigurationInput):
    mutable_fields = ("name", "is_active")

    class Meta:
        model = models.IntakeRejectionRule
        fields = ("id", "code", "name", "availability", "eligible_status", "is_active")
