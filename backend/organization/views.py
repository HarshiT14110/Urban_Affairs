from django.db import transaction
from django.db.models import Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.fields import IntegerField
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from accounts.permissions import IsAdministrator, MembershipAccess, OrganizationAccess
from config.api import ListPagination, StrictSerializer, validated

from . import serializers, services
from .models import Department, DepartmentMembership, MembershipPeriod, ServiceArea


def departments_for(user):
    queryset = Department.objects.order_by("id")
    if user.role == Role.ADMINISTRATOR:
        return queryset
    queryset = queryset.filter(is_active=True).filter(
        Q(jurisdiction__isnull=True) | Q(jurisdiction__is_active=True, jurisdiction__region__is_active=True)
    )
    if user.role == Role.CITIZEN:
        return queryset
    return queryset.filter(pk__in=services.current_departments(user))


def service_areas_for(user, jurisdiction=None):
    queryset = ServiceArea.objects.order_by("id")
    if jurisdiction is not None:
        queryset = queryset.filter(jurisdiction_id=jurisdiction)
    if user.role == Role.ADMINISTRATOR:
        return queryset
    if user.role != Role.CITIZEN:
        active_department = departments_for(user).first()
        if active_department is None or active_department.jurisdiction_id is None:
            return queryset.none()
        queryset = queryset.filter(jurisdiction_id=active_department.jurisdiction_id)
    queryset = queryset.filter(
        Q(jurisdiction__isnull=True) | Q(jurisdiction__is_active=True, jurisdiction__region__is_active=True)
    )
    # Discover active branches by following configured parent links rather than a fixed depth.
    children = {}
    for pk, parent_id in queryset.filter(is_active=True).filter(
        Q(kind__isnull=True) | Q(kind__is_active=True)
    ).values_list("pk", "parent_id"):
        children.setdefault(parent_id, []).append(pk)
    enabled = []
    pending = children.get(None, [])[:]
    while pending:
        pk = pending.pop()
        enabled.append(pk)
        pending.extend(children.get(pk, []))
    return queryset.filter(pk__in=enabled)


def memberships_for(user):
    queryset = DepartmentMembership.objects.order_by("id").prefetch_related(
        Prefetch("periods", queryset=MembershipPeriod.objects.order_by("started_at", "id"))
    )
    if user.role == Role.ADMINISTRATOR:
        return queryset
    if user.role == Role.OFFICER:
        return queryset.filter(department_id__in=departments_for(user))
    return queryset.filter(user=user)


class OrganizationCollection(generics.ListCreateAPIView):
    permission_classes = [OrganizationAccess]
    pagination_class = ListPagination

    def create(self, request, *args, **kwargs):
        serializer = self.input_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        record = serializer.save()
        return Response(self.get_serializer(record).data, status=status.HTTP_201_CREATED)


class OrganizationDetail(generics.RetrieveAPIView):
    permission_classes = [OrganizationAccess]

    @transaction.atomic
    def patch(self, request, pk):
        record = get_object_or_404(self.get_queryset().select_for_update(), pk=pk)
        serializer = self.input_serializer(record, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(self.get_serializer(serializer.save()).data)


class JurisdictionFilter(StrictSerializer):
    jurisdiction = IntegerField(min_value=1, max_value=2**63 - 1)


def requested_jurisdiction(request):
    if "jurisdiction" not in request.query_params:
        return None
    scope = JurisdictionFilter(data={"jurisdiction": request.query_params["jurisdiction"]})
    scope.is_valid(raise_exception=True)
    return scope.validated_data["jurisdiction"]


class DepartmentList(OrganizationCollection):
    serializer_class = serializers.DepartmentOutput
    input_serializer = serializers.DepartmentInput

    def get_queryset(self):
        queryset = departments_for(self.request.user)
        scope = requested_jurisdiction(self.request)
        return queryset.filter(jurisdiction_id=scope) if scope is not None else queryset


class DepartmentDetail(OrganizationDetail):
    serializer_class = serializers.DepartmentOutput
    input_serializer = serializers.DepartmentUpdate

    def get_queryset(self):
        return departments_for(self.request.user)


class ServiceAreaList(OrganizationCollection):
    serializer_class = serializers.ServiceAreaOutput
    input_serializer = serializers.ServiceAreaInput

    def get_queryset(self):
        return service_areas_for(self.request.user, requested_jurisdiction(self.request))


class ServiceAreaDetail(OrganizationDetail):
    serializer_class = serializers.ServiceAreaOutput
    input_serializer = serializers.ServiceAreaUpdate

    def get_queryset(self):
        return service_areas_for(self.request.user)


class MembershipList(generics.ListAPIView):
    permission_classes = [MembershipAccess]
    serializer_class = serializers.MembershipOutput
    pagination_class = ListPagination

    def get_queryset(self):
        return memberships_for(self.request.user)


class MembershipDetail(generics.RetrieveAPIView):
    permission_classes = [MembershipAccess]
    serializer_class = serializers.MembershipOutput

    def get_queryset(self):
        return memberships_for(self.request.user)


class MembershipActivate(APIView):
    permission_classes = [IsAdministrator]

    def post(self, request):
        membership = services.activate_operational_membership(**validated(request, serializers.MembershipActivation))
        record = memberships_for(request.user).get(pk=membership.pk)
        return Response(serializers.MembershipOutput(record).data)


class MembershipDeactivate(APIView):
    permission_classes = [IsAdministrator]

    def post(self, request, pk):
        validated(request, StrictSerializer)
        membership = get_object_or_404(DepartmentMembership, pk=pk)
        services.deactivate_membership(membership, actor=request.user)
        record = memberships_for(request.user).get(pk=membership.pk)
        return Response(serializers.MembershipOutput(record).data)
