from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Role


class IsAdministrator(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return user.is_authenticated and user.is_active and user.role == Role.ADMINISTRATOR


class OrganizationAccess(IsAdministrator):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return request.user.is_authenticated and request.user.is_active
        return super().has_permission(request, view)


class MembershipAccess(IsAdministrator):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            user = request.user
            return user.is_authenticated and user.is_active and user.role in (
                Role.ADMINISTRATOR, Role.OFFICER, Role.FIELD_WORKER,
            )
        return super().has_permission(request, view)
