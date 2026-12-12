from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import Role, User
from organization.models import (
    AreaType, Department, DepartmentMembership, OperatingJurisdiction, ServiceArea, StateOrUnionTerritory,
)
from organization.services import activate_membership


API = "/api/v1/"


class OrganizationApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user("admin@example.com", role=Role.ADMINISTRATOR)
        cls.citizen = User.objects.create_user("citizen@example.com")
        cls.officer = User.objects.create_user("officer@example.com", role=Role.OFFICER)
        cls.worker = User.objects.create_user("worker@example.com", role=Role.FIELD_WORKER)
        cls.other_officer = User.objects.create_user("other-officer@example.com", role=Role.OFFICER)
        cls.unassigned = User.objects.create_user("unassigned@example.com", role=Role.FIELD_WORKER)
        cls.inactive_user = User.objects.create_user("inactive@example.com", role=Role.FIELD_WORKER, is_active=False)
        region = StateOrUnionTerritory.objects.create(code="test-region", name="Test region", kind="state")
        cls.scope = OperatingJurisdiction.objects.create(
            code="test-scope", name="Test scope", region=region, locality_code="test-city", authority_code="authority",
        )
        cls.roads = Department.objects.create(code="roads", name="Roads")
        cls.water = Department.objects.create(code="water", name="Water")
        cls.inactive_department = Department.objects.create(code="retired", name="Retired", is_active=False)
        cls.officer_membership = activate_membership(cls.officer, cls.roads)
        cls.worker_membership = activate_membership(cls.worker, cls.roads)
        cls.other_membership = activate_membership(cls.other_officer, cls.water)

    def setUp(self):
        self.client = APIClient()

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def ids(self, endpoint):
        response = self.client.get(API + endpoint)
        self.assertEqual(response.status_code, 200)
        return {row["id"] for row in response.json()["results"]}

    def test_organization_endpoints_require_authentication_and_admin_writes(self):
        for collection, payload in (
            ("departments/", {"name": "Example", "code": "example"}),
            ("service-areas/", {"name": "Example", "code": "example", "area_type": "city"}),
            ("memberships/activate/", {"user": self.unassigned.pk, "department": self.roads.pk}),
        ):
            with self.subTest(collection=collection):
                self.assertEqual(self.client.get(API + collection).status_code, 403)
                self.assertEqual(self.client.post(API + collection, payload).status_code, 403)
                for user in (self.citizen, self.officer, self.worker):
                    self.authenticate(user)
                    self.assertEqual(self.client.post(API + collection, payload).status_code, 403)
                self.authenticate(None)

    def test_session_authenticated_administrator_still_requires_csrf_to_write(self):
        browser = APIClient(enforce_csrf_checks=True)
        browser.force_login(self.admin)
        payload = {"name": "Health", "code": "health", "jurisdiction": self.scope.pk}
        self.assertEqual(browser.post(API + "departments/", payload, format="json").status_code, 403)
        csrf = browser.get(API + "auth/csrf/").json()["csrf_token"]
        self.assertEqual(
            browser.post(API + "departments/", payload, format="json", HTTP_X_CSRFTOKEN=csrf).status_code, 201
        )

    def test_department_reads_are_scoped_and_inactive_departments_are_admin_only(self):
        for user, expected in (
            (self.admin, {self.roads.pk, self.water.pk, self.inactive_department.pk}),
            (self.citizen, {self.roads.pk, self.water.pk}),
            (self.officer, {self.roads.pk}),
            (self.worker, {self.roads.pk}),
            (self.unassigned, set()),
        ):
            with self.subTest(role=user.role):
                self.authenticate(user)
                self.assertEqual(self.ids("departments/"), expected)
        self.authenticate(self.officer)
        self.assertEqual(self.client.get(API + f"departments/{self.water.pk}/").status_code, 404)
        self.assertEqual(self.client.patch(API + f"departments/{self.roads.pk}/", {"name": "Blocked"}).status_code, 403)

    def test_administrator_manages_department_without_changing_code_or_deleting_it(self):
        self.authenticate(self.admin)
        payload = {"name": "Traffic", "code": " TRAFFIC "}
        self.assertEqual(self.client.post(API + "departments/", payload).status_code, 400)
        payload["jurisdiction"] = self.scope.pk
        response = self.client.post(API + "departments/", payload)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["code"], "traffic")
        self.assertEqual(response.json()["jurisdiction"], self.scope.pk)
        self.assertEqual(self.client.post(API + "departments/", payload | {"name": "Duplicate"}).status_code, 400)
        url = API + f"departments/{response.json()['id']}/"
        self.assertEqual(self.client.patch(url, {"code": "changed"}).status_code, 400)
        self.assertEqual(self.client.patch(url, {"is_active": False, "name": "Renamed"}).json()["is_active"], False)
        self.assertEqual(self.client.patch(url, {"is_active": True}).json()["is_active"], True)
        self.assertEqual(self.client.delete(url).status_code, 405)

    def test_service_area_creation_updates_and_visibility_preserve_hierarchy(self):
        self.authenticate(self.admin)
        url = API + "service-areas/"
        city = self.client.post(url, {"code": "city", "name": "City", "area_type": "city"})
        self.assertEqual(city.status_code, 201)
        city_id = city.json()["id"]
        self.assertEqual(self.client.post(url, {"code": "orphan", "name": "Zone", "area_type": "zone"}).status_code, 400)
        self.assertEqual(self.client.post(url, {"code": "bad", "name": "City", "area_type": "city", "parent": city_id}).status_code, 400)
        zone = self.client.post(url, {"code": "zone", "name": "Zone", "area_type": "zone", "parent": city_id})
        self.assertEqual(zone.status_code, 201)
        zone_id = zone.json()["id"]
        ward = self.client.post(url, {"code": "ward", "name": "Ward", "area_type": "ward", "parent": zone_id})
        self.assertEqual(ward.status_code, 201)
        ward_id = ward.json()["id"]
        self.assertEqual(self.client.patch(f"{url}{zone_id}/", {"parent": zone_id}).status_code, 400)
        self.assertEqual(self.client.patch(f"{url}{zone_id}/", {"parent": ward_id}).status_code, 400)
        self.assertEqual(self.client.patch(f"{url}{zone_id}/", {"area_type": "ward"}).status_code, 400)
        self.assertEqual(self.client.patch(f"{url}{ward_id}/", {"parent": city_id}).status_code, 200)
        self.assertEqual(self.client.patch(f"{url}{city_id}/", {"is_active": False}).status_code, 200)
        self.assertEqual(ServiceArea.objects.get(pk=ward_id).parent_id, city_id)
        self.authenticate(self.officer)
        self.assertEqual(self.ids("service-areas/"), set())
        self.assertEqual(self.client.get(f"{url}{ward_id}/").status_code, 404)
        self.assertEqual(self.client.patch(f"{url}{zone_id}/", {"area_type": AreaType.WARD}).status_code, 403)

    def test_membership_history_is_scoped_to_department_or_worker(self):
        for user, expected in (
            (self.admin, {self.officer_membership.pk, self.worker_membership.pk, self.other_membership.pk}),
            (self.officer, {self.officer_membership.pk, self.worker_membership.pk}),
            (self.worker, {self.worker_membership.pk}),
            (self.unassigned, set()),
        ):
            with self.subTest(role=user.role):
                self.authenticate(user)
                self.assertEqual(self.ids("memberships/"), expected)
        self.authenticate(self.officer)
        self.assertEqual(self.client.get(API + f"memberships/{self.other_membership.pk}/").status_code, 404)
        self.assertEqual(self.client.post(API + f"memberships/{self.worker_membership.pk}/deactivate/", {}).status_code, 403)
        self.authenticate(self.worker)
        self.assertEqual(self.client.get(API + f"memberships/{self.officer_membership.pk}/").status_code, 404)
        self.authenticate(self.citizen)
        self.assertEqual(self.client.get(API + "memberships/").status_code, 403)

    def test_membership_activation_rejects_ineligible_or_inactive_accounts_and_conflicts(self):
        self.authenticate(self.admin)
        for member in (self.citizen, self.admin, self.inactive_user, self.officer):
            with self.subTest(member=member.email):
                response = self.client.post(API + "memberships/activate/", {"user": member.pk, "department": self.water.pk})
                self.assertEqual(response.status_code, 400)
        response = self.client.post(API + "memberships/activate/", {"user": self.unassigned.pk, "department": self.inactive_department.pk})
        self.assertEqual(response.status_code, 400)
        self.assertFalse(DepartmentMembership.objects.filter(user=self.unassigned).exists())

    def test_activation_deactivation_reactivation_preserve_membership_history(self):
        self.authenticate(self.admin)
        endpoint = API + "memberships/activate/"
        payload = {"user": self.unassigned.pk, "department": self.roads.pk}
        active = self.client.post(endpoint, payload)
        self.assertEqual(active.status_code, 200)
        data = active.json()
        url = API + f"memberships/{data['id']}/"
        self.assertEqual(self.client.post(endpoint, payload).json(), data)
        self.assertEqual(self.client.patch(url, {"periods": []}, format="json").status_code, 405)
        invalid = self.client.post(url + "deactivate/", {"ended_at": "2025-04-09"}, format="json")
        self.assertEqual(invalid.status_code, 400)
        inactive = self.client.post(url + "deactivate/", {}).json()
        self.assertFalse(inactive["is_active"])
        self.assertIsNotNone(inactive["periods"][0]["ended_at"])
        reactivated = self.client.post(endpoint, payload).json()
        self.assertEqual(reactivated["id"], data["id"])
        self.assertTrue(reactivated["is_active"])
        self.assertEqual(reactivated["periods"][0], inactive["periods"][0])
        self.assertEqual(len(reactivated["periods"]), 2)
        self.assertIsNone(reactivated["periods"][1]["ended_at"])

    def test_no_unscoped_service_area_access_for_operational_staff(self):
        area = ServiceArea.objects.create(code="legacy", name="Legacy", area_type="city")
        for actor in (self.unassigned, self.officer, self.worker):
            self.authenticate(actor)
            self.assertEqual(self.ids("service-areas/"), set())
            self.assertEqual(self.client.get(f"{API}service-areas/{area.pk}/").status_code, 404)
        self.authenticate(self.admin)
        self.assertIn(area.pk, self.ids("service-areas/"))

    def test_inactive_authority_or_region_blocks_new_memberships(self):
        self.authenticate(self.admin)
        unit = Department.objects.create(code="scoped", name="Scoped", jurisdiction=self.scope)
        for record in (self.scope, self.scope.region):
            record.is_active = False
            record.save(update_fields=["is_active"])
            result = self.client.post(API + "memberships/activate/", {
                "department": unit.pk, "user": self.unassigned.pk,
            })
            self.assertEqual(result.status_code, 400)
            self.assertFalse(DepartmentMembership.objects.filter(user=self.unassigned).exists())
            record.is_active = True
            record.save(update_fields=["is_active"])

    def test_private_json_and_permission_denials_are_not_cacheable(self):
        for actor, expected in ((self.admin, 200), (self.citizen, 403), (None, 403)):
            self.authenticate(actor)
            response = self.client.get(API + "memberships/")
            self.assertEqual(response.status_code, expected)
            self.assertEqual(response["Cache-Control"], "private, no-store")
