import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { OfficerInbox, OfficerPageNav } from "@/components/staff/OfficerOperationsUI";
import { pageSearch, useOfficerPage } from "@/lib/officerApi";

export const Route = createFileRoute("/officer/notifications")({
  validateSearch: pageSearch,
  head: () => ({ meta: [{ title: "Notifications — Department Officer · Urban Affairs" }] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useOfficerPage("notifications/", page);
  return (
    <>
      <PortalHeading eyebrow="Department Officer" title="Notifications">
        Case activity for your authorized scope.
      </PortalHeading>
      <Panel>
        <OfficerInbox query={query} />
      </Panel>
      <OfficerPageNav
        page={page}
        next={query.isSuccess && query.data.next}
        onPage={(next) => navigate({ search: { page: next } })}
      />
    </>
  );
}
