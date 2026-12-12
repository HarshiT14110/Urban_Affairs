from django.urls import include, path


urlpatterns = [
    path("api/v1/", include("accounts.urls")),
    path("api/v1/", include("organization.urls")),
    path("api/v1/", include("grievances.urls")),
]
