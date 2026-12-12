import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { OfficerInbox, OfficerQueue } from "@/components/staff/OfficerOperationsUI";
import { fieldworkPath, pageSearch, useOfficerPage } from "@/lib/officerApi";

export const Route = createFileRoute("/officer/assignments")({
  validateSearch: pageSearch,
  head: () => ({ meta: [{ title: "Assignments — Department Officer · Urban Affairs" }] }),
  component: OfficerAssignments,
});

function OfficerAssignments() {
  const { page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const tasks = useOfficerPage(fieldworkPath, page);
  const inbox = useOfficerPage("notifications/");
  return (
    <>
      <PortalHeading eyebrow="Department Officer" title="Assignments">
        Open a grievance to choose an eligible Field Worker and review assignment attempts and their
        history.
      </PortalHeading>
      <div className="space-y-8">
        <OfficerQueue
          query={tasks}
          label="the fieldwork queue"
          page={page}
          onPage={(next) => navigate({ search: { page: next } })}
          empty="No grievances in the fieldwork queue."
        />
        <Panel title="Recent notifications">
          <OfficerInbox query={inbox} compact />
        </Panel>
      </div>
    </>
  );
}
