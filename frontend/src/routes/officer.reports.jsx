import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { OfficerFeedback } from "@/components/staff/OfficerOperationsUI";
import { StatGrid } from "@/components/staff/StaffUI";
import { fieldworkPath, intakePath, useOfficerPage } from "@/lib/officerApi";

export const Route = createFileRoute("/officer/reports")({
  head: () => ({ meta: [{ title: "Reports — Department Officer · Urban Affairs" }] }),
  component: OfficerReports,
});

function OfficerReports() {
  const intake = useOfficerPage(intakePath);
  const fieldwork = useOfficerPage(fieldworkPath);
  return (
    <>
      <PortalHeading eyebrow="Department Officer" title="Reports">
        Current operational counts for your active scope.
      </PortalHeading>
      <div className="space-y-6">
        <StatGrid
          stats={[
            { label: "Awaiting intake", value: intake.isSuccess ? intake.data.count : "—" },
            { label: "Fieldwork queue", value: fieldwork.isSuccess ? fieldwork.data.count : "—" },
          ]}
        />
        <OfficerFeedback query={intake} label="the intake total" />
        <OfficerFeedback query={fieldwork} label="the fieldwork total" />
        <Panel title="Performance reports">
          <p className="p-5 text-sm text-muted-foreground">
            Historical trends and SLA aggregates are unavailable.
          </p>
        </Panel>
      </div>
    </>
  );
}
