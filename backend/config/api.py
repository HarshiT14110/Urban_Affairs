from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import JsonResponse
from django.views.csrf import csrf_failure
from rest_framework import serializers
from rest_framework.pagination import PageNumberPagination
from rest_framework.views import exception_handler as drf_exception_handler


def private_api_responses(get_response):
    """Keep session-scoped JSON and error responses out of HTTP caches."""
    def middleware(request):
        response = get_response(request)
        if request.path_info.startswith("/api/v1/"):
            response["Cache-Control"] = "private, no-store"
        return response

    return middleware


class StrictSerializer(serializers.Serializer):
    def to_internal_value(self, data):
        if hasattr(data, "keys"):
            allowed = {name for name, field in self.fields.items() if not field.read_only}
            unexpected = set(data) - allowed
            if unexpected:
                raise serializers.ValidationError({key: "Unexpected field." for key in sorted(unexpected)})
        return super().to_internal_value(data)


class ListPagination(PageNumberPagination):
    page_size = 50


def validated(request, serializer_class):
    serializer = serializer_class(data=request.data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


def exception_handler(error, context):
    if isinstance(error, DjangoValidationError):
        error = serializers.ValidationError(
            error.message_dict if hasattr(error, "error_dict") else {"non_field_errors": error.messages}
        )
    return drf_exception_handler(error, context)


def csrf_error(request, reason=""):
    if request.path.startswith("/api/v1/"):
        return JsonResponse({"detail": "CSRF verification failed."}, status=403)
    return csrf_failure(request, reason=reason)
