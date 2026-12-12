from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.contrib.sessions.models import Session
from django.db import connections
from django.test.runner import DiscoverRunner

from grievances import models as grievance
from organization import models as organization


def compare_emails(left, right):
    left, right = left.lower(), right.lower()
    return (left > right) - (left < right)


class ModelSchemaTestRunner(DiscoverRunner):
    """Create application test tables in SQLite without applying migrations."""

    def setup_databases(self, **kwargs):
        databases = connections.databases
        database = databases.get("default", {})
        if (
            set(databases) != {"default"}
            or database.get("ENGINE") != "django.db.backends.sqlite3"
            or database.get("NAME") != ":memory:"
        ):
            raise RuntimeError("Account scaffold tests require an in-memory SQLite database.")

        connection = connections["default"]
        user_model = get_user_model()
        connection.ensure_connection()
        # Approximate case and accent behavior for SQLite tests, outside MySQL's Unicode rules.
        connection.connection.create_collation(
            user_model._meta.get_field("email").db_collation, compare_emails
        )
        models_in_dependency_order = (
            ContentType, Permission, Group, user_model, Session,
            organization.StateOrUnionTerritory, organization.OperatingJurisdiction,
            organization.ServiceAreaKind, organization.ServiceAreaParentRule,
            organization.Department, organization.ServiceArea, organization.DepartmentMembership,
            organization.MembershipPeriod,
            grievance.GrievanceCategory, grievance.CategoryAvailability, grievance.DepartmentRoutingRule,
            grievance.MatchPolicy, grievance.SLAPolicy, grievance.IntakeRejectionRule,
            grievance.Grievance, grievance.GrievanceLocation, grievance.EvidenceUpload, grievance.EvidenceContent,
            grievance.DuplicateSuggestion, grievance.DuplicateDecision, grievance.GrievanceSLA,
            grievance.FieldAssignment, grievance.AssignmentEvidence, grievance.CompletionSubmission,
            grievance.CompletionPhoto, grievance.CompletionVerification, grievance.PublishedCompletionPhoto,
            grievance.CitizenResolutionDecision, grievance.RoutingTransfer,
            grievance.GrievanceEvent, grievance.Notification, grievance.ConfigurationEvent,
        )
        with connection.schema_editor() as editor:
            for model in models_in_dependency_order:
                editor.create_model(model)
        return connection

    def teardown_databases(self, old_config, **kwargs):
        # SQLite's wrapper keeps in-memory databases open on close().
        # Drop the wrapper from Django's connection registry after closing it.
        old_config.connection.close()
        del connections["default"]
