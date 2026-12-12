import { createFileRoute } from "@tanstack/react-router";
import { PortalHeading } from "@/components/portal/PortalUI";
import { ReportWizard } from "@/components/portal/ReportWizard";

export const Route = createFileRoute("/citizen/report")({
  head: () => ({ meta: [{ title: "Report an Issue — Citizen portal · Urban Affairs" }] }),
  component: ReportPage,
});

function ReportPage() {
  return (
    <>
      <PortalHeading eyebrow="Citizen portal" title="Report a Grievance">
        Four short steps: describe the issue, add photographs, tell us where it is, then review
        before submitting.
      </PortalHeading>
      <ReportWizard />
    </>
  );
}
