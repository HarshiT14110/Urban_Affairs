from django.urls import path

from . import views


urlpatterns = [
    path("auth/csrf/", views.CsrfToken.as_view(), name="api-csrf"),
    path("auth/register/", views.Registration.as_view(), name="api-register"),
    path("auth/verify-email/", views.TokenConfirmation.as_view(), name="api-verify-email"),
    path("auth/login/", views.Login.as_view(), name="api-login"),
    path("auth/logout/", views.Logout.as_view(), name="api-logout"),
    path("auth/password-reset/", views.PasswordReset.as_view(), name="api-password-reset"),
    path("auth/password-reset/confirm/", views.PasswordResetConfirmation.as_view(), name="api-reset-confirm"),
    path("auth/invitations/accept/", views.InvitationAcceptance.as_view(), name="api-invitation-accept"),
    path("auth/me/", views.CurrentUser.as_view(), name="api-current-user"),
    path("staff/", views.StaffList.as_view(), name="api-staff"),
    path("staff/invitations/", views.StaffInvitation.as_view(), name="api-staff-invite"),
    path("staff/<int:pk>/role/", views.StaffRole.as_view(), name="api-staff-role"),
    path("staff/<int:pk>/deactivate/", views.StaffDeactivation.as_view(), name="api-staff-deactivate"),
]
