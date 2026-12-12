import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { OfficerFeedback, OfficerHistory } from "@/components/staff/OfficerOperationsUI";
import { OfficerVerification } from "@/components/staff/OfficerWorkflow";
import { casePath, fieldworkPath, officerDetail, useOfficerQuery } from "@/lib/officerApi";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/officer/verification")({
  head: () => ({ meta: [{ title: "Evidence Verification — Department Officer · Urban Affairs" }] }),
  component: VerificationPage,
});

function VerificationPage() {
  const fieldwork = useOfficerQuery(fieldworkPath, { mode: "all" });
  const queue = fieldwork.isSuccess
    ? fieldwork.data.filter((row) => row.status === "awaiting_verification")
    : [];
  const [selected, setSelected] = useState(null);

  return (
    <>
      <PortalHeading eyebrow="Department Officer" title="Evidence Verification">
        Review completion notes and evidence from your authorized scope before sending a resolution
        to the Citizen.
      </PortalHeading>
      <div className="grid gap-8 xl:grid-cols-[20rem_minmax(0,1fr)]">
        <Panel
          title={
            fieldwork.isSuccess
              ? `Awaiting verification (${queue.length})`
              : "Awaiting verification"
          }
          className="self-start"
        >
          <OfficerFeedback query={fieldwork} label="the verification queue" />
          {fieldwork.isSuccess &&
            (queue.length ? (
              <ul className="divide-y divide-border">
                {queue.map((row) => (
                  <li key={row.reference}>
                    <button
                      type="button"
                      onClick={() => setSelected(row.reference)}
                      aria-pressed={selected === row.reference}
                      className={cn(
                        "block w-full px-5 py-3 text-left hover:bg-sage/20",
                        selected === row.reference && "bg-sage/30",
                      )}
                    >
                      <span className="block break-all font-mono text-xs text-muted-foreground">
                        {row.reference}
                      </span>
                      <span className="block text-sm font-medium">{row.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-sm text-muted-foreground">
                No evidence is waiting for review.
              </p>
            ))}
        </Panel>
        {selected ? (
          <SelectedVerification key={selected} reference={selected} />
        ) : (
          <Panel>
            <p className="p-5 text-muted-foreground">Select a submission to review its evidence.</p>
          </Panel>
        )}
      </div>
    </>
  );
}

function SelectedVerification({ reference }) {
  const grievance = useOfficerQuery(casePath(reference));
  return (
    <div className="space-y-8">
      <OfficerFeedback query={grievance} label="this grievance" />
      {grievance.isSuccess && (
        <>
          <Panel
            title={grievance.data.title}
            action={
              <Link
                to={officerDetail}
                params={{ id: reference }}
                className="text-sm font-semibold underline underline-offset-4"
              >
                Full details
              </Link>
            }
          />
          <OfficerVerification grievance={grievance.data} />
          <OfficerHistory reference={reference} />
        </>
      )}
    </div>
  );
}
