from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from config.api import ListPagination, StrictSerializer, validated

from . import serializers, services
from .models import User
from .permissions import IsAdministrator


@method_decorator((never_cache, csrf_protect), name="dispatch")
class PublicAuth(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfToken(PublicAuth):
    def get(self, request):
        return Response({"csrf_token": get_token(request)})


class Registration(PublicAuth):
    throttle_scope = "account_email"

    def post(self, request):
        services.register_citizen(**validated(request, serializers.EmailInput))
        return Response({"detail": "If the address is eligible, an email will be sent."}, status=status.HTTP_202_ACCEPTED)


class PasswordReset(PublicAuth):
    throttle_scope = "account_email"

    def post(self, request):
        services.request_password_reset(**validated(request, serializers.EmailInput))
        return Response({"detail": "If the address is eligible, an email will be sent."}, status=status.HTTP_202_ACCEPTED)


class TokenConfirmation(PublicAuth):
    throttle_scope = "account_token"
    generator = services.VERIFY

    def post(self, request):
        services.consume_token(**validated(request, serializers.TokenInput), generator=self.generator)
        return Response(status=status.HTTP_204_NO_CONTENT)


class InvitationAcceptance(TokenConfirmation):
    generator = services.INVITE


class PasswordResetConfirmation(TokenConfirmation):
    generator = services.RESET


class Login(PublicAuth):
    throttle_scope = "account_login"

    def post(self, request):
        data = validated(request, serializers.LoginInput)
        user = authenticate(request=request, email=data["email"], password=data["password"])
        if user is None:
            return Response({"detail": "Invalid email or password."}, status=status.HTTP_401_UNAUTHORIZED)
        login(request, user)
        request.session.set_expiry(settings.SESSION_COOKIE_AGE if data["remember_me"] else 0)
        return Response(serializers.Profile(user).data)


@method_decorator(never_cache, name="dispatch")
class Logout(APIView):
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(never_cache, name="dispatch")
class CurrentUser(APIView):
    def get(self, request):
        return Response(serializers.Profile(request.user).data)

    def patch(self, request):
        changes = validated(request, serializers.ProfileInput)
        user = request.user
        for name, value in changes.items():
            setattr(user, name, value)
        if changes:
            user.save(update_fields=list(changes))
        return Response(serializers.Profile(user).data)


class StaffList(generics.ListAPIView):
    permission_classes = [IsAdministrator]
    serializer_class = serializers.StaffProfile
    pagination_class = ListPagination
    queryset = User.objects.filter(role__in=services.STAFF_ROLES).order_by("id")


class StaffInvitation(APIView):
    permission_classes = [IsAdministrator]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "account_email"

    def post(self, request):
        services.invite_staff(request.user, **validated(request, serializers.StaffInvitationInput))
        return Response(status=status.HTTP_202_ACCEPTED)


class StaffRole(APIView):
    permission_classes = [IsAdministrator]

    def post(self, request, pk):
        user = services.set_staff_role(request.user, pk, **validated(request, serializers.RoleInput))
        return Response(serializers.StaffProfile(user).data)


class StaffDeactivation(APIView):
    permission_classes = [IsAdministrator]

    def post(self, request, pk):
        validated(request, StrictSerializer)
        user = services.deactivate_staff(request.user, pk)
        return Response(serializers.StaffProfile(user).data)
