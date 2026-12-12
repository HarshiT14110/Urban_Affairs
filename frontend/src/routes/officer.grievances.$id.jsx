import { createFileRoute, Link } from "@tanstack/react-router";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { PrivateAttachment } from "@/components/portal/CitizenApiUI";
import { Panel } from "@/components/portal/PortalUI";
import { OfficerFeedback, OfficerHistory } from "@/components/staff/OfficerOperationsUI";
import {
  Fact,
  OfficerAssignment,
  OfficerIntake,
  OfficerVerification,
} from "@/components/staff/OfficerWorkflow";
import { formatDateTime } from "@/data/citizenPortal";
import { casePath, evidencePath, useOfficerQuery, useOfficerRows } from "@/lib/officerApi";

export const Route = createFileRoute("/officer/grievances/$id")({
  head: ({ params }) => ({
    meta: [{ title: `${params.id} — Department Officer · Urban Affairs` }],
  }),
  component: DetailPage,
});

function DetailPage() {
  const { id } = Route.useParams();
  const query = useOfficerQuery(casePath(id));
  const grievance = query.isSuccess ? query.data : null;
  const [row] = useOfficerRows(grievance ? [grievance] : []);
  return (
    <div className="space-y-8">
      <Link to="/officer/grievances" className="text-sm text-muted-foreground hover:text-charcoal">
        ← Assigned Grievances
      </Link>
      <OfficerFeedback query={query} label="this grievance" />
      {grievance && <GrievanceDetails key={id} grievance={grievance} row={row} />}
    </div>
  );
}

function GrievanceDetails({ grievance, row }) {
  const { reference, status, location, fieldwork_anchor: anchor } = grievance;
  const evidence = useOfficerQuery(casePath(reference, "evidence/"), { mode: "all" });
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-6">
        <div className="min-w-0">
          <p className="break-all font-mono text-sm text-muted-foreground">{reference}</p>
          <h1 className="mt-1 text-3xl sm:text-4xl">{grievance.title}</h1>
        </div>
        <StatusBadge
          status={row.status}
          className="rounded-sm border border-border bg-card px-3 py-2"
        />
      </div>
      <div className="grid gap-8 [&>*]:min-w-0 2xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-8">
          <Panel title="Citizen submission">
            <div className="space-y-5 p-5">
              <p className="whitespace-pre-wrap leading-relaxed">{grievance.description}</p>
              <dl className="grid gap-4 border-t border-border pt-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <Fact label="Category">{row.categoryLabel}</Fact>
                <Fact label="Submitted">{formatDateTime(grievance.created_at)}</Fact>
                <Fact label="Service area">{row.locality}</Fact>
                <Fact label="Address">{location?.address || "Not provided"}</Fact>
                {location?.latitude != null && location?.longitude != null && (
                  <Fact label="Coordinates">
                    {location.latitude}, {location.longitude}
                  </Fact>
                )}
                <Fact label="Priority">{grievance.priority || "Not configured"}</Fact>
              </dl>
              <OfficerFeedback query={evidence} label="grievance evidence" />
              {evidence.isSuccess &&
                (evidence.data.length ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {evidence.data.map((file, index) => (
                      <PrivateAttachment
                        key={file.reference}
                        path={evidencePath(file.reference)}
                        mediaType={file.media_type}
                        label={`View attachment ${index + 1}`}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No evidence attached.</p>
                ))}
            </div>
          </Panel>
          <OfficerIntake grievance={grievance} />
          {(anchor || status === "awaiting_verification") && (
            <OfficerVerification grievance={grievance} />
          )}
        </div>
        <div className="space-y-8">
          <OfficerAssignment grievance={grievance} department={row.departmentLabel} />
          <OfficerHistory reference={reference} />
        </div>
      </div>
    </>
  );
}
