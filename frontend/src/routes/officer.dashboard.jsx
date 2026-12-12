import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { Panel } from "@/components/portal/PortalUI";
import { OfficerFeedback, OfficerInbox } from "@/components/staff/OfficerOperationsUI";
import { StatGrid } from "@/components/staff/StaffUI";
import { GrievanceMiniList } from "@/components/staff/StaffViews";
import {
  fieldworkPath,
  intakePath,
  officerDetail,
  useOfficerPage,
  useOfficerQuery,
  useOfficerRows,
} from "@/lib/officerApi";

export const Route = createFileRoute("/officer/dashboard")({
  head: () => ({ meta: [{ title: "Overview — Department Officer · Urban Affairs" }] }),
  component: OfficerDashboard,
});

function OfficerDashboard() {
  const { user } = useAuth();
  const grievances = useOfficerPage("grievances/");
  const intake = useOfficerPage(intakePath);
  const fieldwork = useOfficerPage(fieldworkPath);
  const inbox = useOfficerPage("notifications/");
  const departments = useOfficerQuery("departments/", { mode: "all" });
  const intakeRows = useOfficerRows(intake.isSuccess ? intake.data.results : []);
  const pending = fieldwork.isSuccess
    ? fieldwork.data.results.filter((row) => row.status === "awaiting_verification")
    : [];
  const verificationRows = useOfficerRows(pending);
  const fieldworkComplete = fieldwork.isSuccess && !fieldwork.data.next;

  return (
    <div className="space-y-8">
      <section className="border-b border-border pb-6">
        <p className="eyebrow text-muted-foreground">
          Department Officer
          {departments.isSuccess && departments.data.length > 0
            ? ` · ${departments.data.map((department) => department.name).join(", ")}`
            : ""}
        </p>
        <h1 className="mt-2 text-4xl">
          Welcome, <em className="font-normal">{user.name.split(" ")[0]}.</em>
        </h1>
        <p className="mt-2 text-charcoal/75">
          Grievances in your active department and jurisdiction.
        </p>
        <OfficerFeedback query={departments} label="your department" />
        {departments.isSuccess && departments.data.length === 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            No active department scope is available.
          </p>
        )}
      </section>
      <StatGrid
        stats={[
          {
            label: "Accessible grievances",
            value: grievances.isSuccess ? grievances.data.count : "—",
          },
          {
            label: "Awaiting intake",
            value: intake.isSuccess ? intake.data.count : "—",
            accent: "border-periwinkle",
          },
          {
            label: "Fieldwork queue",
            value: fieldwork.isSuccess ? fieldwork.data.count : "—",
            accent: "border-chartreuse",
          },
          {
            label: "In progress",
            value: fieldworkComplete
              ? fieldwork.data.results.filter((r) => r.status === "field_in_progress").length
              : "—",
            accent: "border-rose",
          },
          {
            label: "Evidence to verify",
            value: fieldworkComplete ? pending.length : "—",
            accent: "border-sage",
          },
          { label: "SLA warnings", value: "—", accent: "border-chartreuse" },
          { label: "Overdue", value: "—", accent: "border-destructive" },
        ]}
      />
      <OfficerFeedback query={grievances} label="grievance totals" />
      {fieldwork.isSuccess && fieldwork.data.next && (
        <p className="text-sm text-muted-foreground">
          Fieldwork status totals are unavailable across multiple pages.
        </p>
      )}
      <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-4">
        {intake.isSuccess ? (
          <GrievanceMiniList
            title="Intake preview"
            detailTo={officerDetail}
            grievances={intakeRows}
            empty="No grievances awaiting intake."
          />
        ) : (
          <Panel title="Intake preview">
            <OfficerFeedback query={intake} label="the intake queue" />
          </Panel>
        )}
        {fieldwork.isSuccess ? (
          <GrievanceMiniList
            title="Verification preview"
            detailTo={officerDetail}
            grievances={verificationRows}
            empty={
              fieldworkComplete
                ? "No completions awaiting review."
                : "No submissions on this page. Open Evidence Verification for the full queue."
            }
          />
        ) : (
          <Panel title="Verification preview">
            <OfficerFeedback query={fieldwork} label="the fieldwork queue" />
          </Panel>
        )}
        {["SLA warnings", "Overdue tasks"].map((title) => (
          <Panel key={title} title={title}>
            <p className="p-5 text-sm text-muted-foreground">
              Unavailable. Check recorded deadlines on individual grievances.
            </p>
          </Panel>
        ))}
      </div>
      <Panel title="Field worker progress">
        <OfficerInbox query={inbox} compact />
      </Panel>
    </div>
  );
}
