from django.urls import path

from . import views


urlpatterns = [
    path("departments/", views.DepartmentList.as_view(), name="api-departments"),
    path("departments/<int:pk>/", views.DepartmentDetail.as_view(), name="api-department"),
    path("service-areas/", views.ServiceAreaList.as_view(), name="api-service-areas"),
    path("service-areas/<int:pk>/", views.ServiceAreaDetail.as_view(), name="api-service-area"),
    path("memberships/", views.MembershipList.as_view(), name="api-memberships"),
    path("memberships/<int:pk>/", views.MembershipDetail.as_view(), name="api-membership"),
    path("memberships/activate/", views.MembershipActivate.as_view(), name="api-membership-activate"),
    path("memberships/<int:pk>/deactivate/", views.MembershipDeactivate.as_view(), name="api-membership-deactivate"),
]
