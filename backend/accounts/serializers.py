from rest_framework import serializers

from config.api import StrictSerializer

from .models import Role, User
from .services import STAFF_ROLES


class NormalizedEmail(serializers.EmailField):
    def to_internal_value(self, value):
        return User.objects.normalize_email(super().to_internal_value(value))


class EmailInput(StrictSerializer):
    email = NormalizedEmail(max_length=254)


class LoginInput(EmailInput):
    password = serializers.CharField(trim_whitespace=False, write_only=True, max_length=1024)
    remember_me = serializers.BooleanField(required=False, default=False)


class TokenInput(StrictSerializer):
    uid = serializers.CharField(max_length=32)
    token = serializers.CharField(max_length=128, write_only=True)
    password = serializers.CharField(trim_whitespace=False, write_only=True, max_length=1024)


class RoleInput(StrictSerializer):
    role = serializers.ChoiceField(choices=Role.choices)


class StaffInvitationInput(EmailInput):
    role = serializers.ChoiceField(choices=STAFF_ROLES)


class ProfileInput(StrictSerializer):
    first_name = serializers.CharField(max_length=150, allow_blank=True, required=False)
    last_name = serializers.CharField(max_length=150, allow_blank=True, required=False)


class Profile(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "email", "first_name", "last_name", "role")
        read_only_fields = fields


class StaffProfile(Profile):
    class Meta(Profile.Meta):
        fields = (*Profile.Meta.fields, "is_active", "date_joined")
        read_only_fields = fields
