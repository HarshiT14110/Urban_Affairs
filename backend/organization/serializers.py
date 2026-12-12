from django.db import IntegrityError
from rest_framework import serializers

from accounts.models import User
from config.api import StrictSerializer

from . import services
from .models import (
    AreaType, Department, DepartmentMembership, MembershipPeriod, OperatingJurisdiction, ServiceArea, ServiceAreaKind,
)


class CodeInput(StrictSerializer):
    code = serializers.SlugField(max_length=40)
    name = serializers.CharField(max_length=120)
    is_active = serializers.BooleanField(required=False)

    def validate_code(self, value):
        return value.lower()

    def create(self, validated_data):
        try:
            return self.create_record(**validated_data)
        except IntegrityError as error:
            sqlite_constraint = f"UNIQUE constraint failed: {self.table}.code"
            if (error.args and error.args[0] == 1062) or sqlite_constraint in str(error):
                raise serializers.ValidationError({"code": "This code is already in use."}) from error
            raise


class DepartmentInput(CodeInput):
    description = serializers.CharField(allow_blank=True, required=False)
    jurisdiction = serializers.PrimaryKeyRelatedField(queryset=OperatingJurisdiction.objects.all())
    create_record = staticmethod(services.create_department)
    table = Department._meta.db_table


class DepartmentUpdate(StrictSerializer):
    name = serializers.CharField(max_length=120, required=False)
    description = serializers.CharField(allow_blank=True, required=False)
    is_active = serializers.BooleanField(required=False)
    jurisdiction = serializers.PrimaryKeyRelatedField(queryset=OperatingJurisdiction.objects.all(), required=False)

    def update(self, instance, validated_data):
        values = {name: getattr(instance, name) for name in ("name", "description", "is_active")}
        return services.update_department(instance, **(values | validated_data))


class DepartmentOutput(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ("id", "code", "name", "description", "jurisdiction", "is_active", "created_at", "updated_at")
        read_only_fields = fields


class ServiceAreaInput(CodeInput):
    area_type = serializers.ChoiceField(choices=AreaType.choices)
    parent = serializers.PrimaryKeyRelatedField(queryset=ServiceArea.objects.all(), allow_null=True, required=False)
    jurisdiction = serializers.PrimaryKeyRelatedField(queryset=OperatingJurisdiction.objects.all(), required=False)
    kind = serializers.PrimaryKeyRelatedField(queryset=ServiceAreaKind.objects.all(), allow_null=True, required=False)
    create_record = staticmethod(services.create_service_area)
    table = ServiceArea._meta.db_table


class ServiceAreaUpdate(StrictSerializer):
    name = serializers.CharField(max_length=120, required=False)
    is_active = serializers.BooleanField(required=False)
    area_type = serializers.ChoiceField(choices=AreaType.choices, required=False)
    parent = serializers.PrimaryKeyRelatedField(queryset=ServiceArea.objects.all(), allow_null=True, required=False)
    jurisdiction = serializers.PrimaryKeyRelatedField(queryset=OperatingJurisdiction.objects.all(), required=False)
    kind = serializers.PrimaryKeyRelatedField(queryset=ServiceAreaKind.objects.all(), allow_null=True, required=False)

    def update(self, instance, validated_data):
        values = {name: getattr(instance, name) for name in ("name", "area_type", "parent", "is_active", "kind")}
        return services.update_service_area(instance, **(values | validated_data))


class ServiceAreaOutput(serializers.ModelSerializer):
    class Meta:
        model = ServiceArea
        fields = ("id", "code", "name", "area_type", "parent", "jurisdiction", "kind", "is_active",
                  "created_at", "updated_at")
        read_only_fields = fields


class MembershipActivation(StrictSerializer):
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all())


class PeriodOutput(serializers.ModelSerializer):
    class Meta:
        model = MembershipPeriod
        fields = ("id", "started_at", "ended_at")
        read_only_fields = fields


class MembershipOutput(serializers.ModelSerializer):
    periods = PeriodOutput(many=True, read_only=True)
    is_active = serializers.SerializerMethodField()

    class Meta:
        model = DepartmentMembership
        fields = ("id", "user", "department", "created_at", "is_active", "periods")
        read_only_fields = fields

    def get_is_active(self, membership):
        return any(period.ended_at is None for period in membership.periods.all())
