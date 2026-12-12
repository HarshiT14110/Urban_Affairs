import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { Panel } from "@/components/portal/PortalUI";
import { ResolutionEvidence } from "@/components/portal/ResolutionReview";
import { useStaffPortal } from "@/components/staff/StaffPortalContext";
import {
  AssignmentForm,
  EscalationForm,
  EvidenceReview,
  ReviewDecision,
} from "@/components/staff/StaffForms";
import { HistoryList, PriorityBadge, SlaBadge, SlaRemaining } from "@/components/staff/StaffUI";
import { categoryName, formatDateTime } from "@/data/citizenPortal";
import { departmentName, personName, slaState } from "@/data/staffPortal";

// Grievance review screen shared by both staff portals. Which action panels appear depends on
// the grievance's stage and the role's demo permissions.
export function StaffGrievanceDetail({ id, backTo, backLabel }) {
  const { getGrievance, can } = useStaffPortal();
  const [editingAssignment, setEditingAssignment] = useState(false);
  const g = getGrievance(id);

  if (!g) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <p className="eyebrow text-muted-foreground">{id}</p>
        <h1 className="mt-3 text-4xl">Grievance not available</h1>
        <p className="mt-3 text-charcoal/75">It doesn't exist, or it isn't assigned to you.</p>
        <Button to={backTo} className="mt-8">
          {backLabel}
        </Button>
      </div>
    );
  }

  const open = !["Resolved", "Rejected", "Awaiting Citizen Verification"].includes(g.status);
  const canReview = can("review") && ["New", "Awaiting Review"].includes(g.status);
  const canAssign = can("assign") && (g.status === "Approved" || (g.officerId && open));
  const canChangeWorker =
    can("reassign_worker") && g.officerId && open && g.status !== "Resolution Submitted"; // officer: worker only
  const canEscalate = can("escalate") && open && ["breached", "approaching"].includes(slaState(g));

  return (
    <div className="space-y-8">
      <div>
        <Link to={backTo} className="text-sm text-muted-foreground hover:text-charcoal">
          ← {backLabel}
        </Link>
        <div className="mt-4 flex flex-col gap-3 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-sm text-muted-foreground">{g.id}</p>
            <h1 className="mt-1 text-3xl sm:text-4xl">{g.title}</h1>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <SlaBadge grievance={g} />
            <StatusBadge
              status={g.status}
              className="rounded-sm border border-border bg-card px-3 py-2"
            />
          </div>
        </div>
      </div>

      {canReview && (
        <Panel title="Review and validation">
          <div className="p-5">
            <ReviewDecision grievance={g} />
          </div>
        </Panel>
      )}
      {g.status === "Rejected" && (
        <div className="border-l-4 border-destructive bg-rose/40 p-5">
          <p className="eyebrow">Rejected</p>
          <p className="mt-2">{g.rejectionReason}</p>
        </div>
      )}
      {can("verify_evidence") && g.status === "Resolution Submitted" && g.resolution && (
        <Panel title="Resolution evidence awaiting your verification">
          <div className="p-5">
            <EvidenceReview grievance={g} />
          </div>
        </Panel>
      )}

      <div className="grid gap-8 [&>*]:min-w-0 2xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-8">
          <Panel title="Citizen submission">
            <div className="space-y-5 p-5">
              <p className="leading-relaxed">{g.description}</p>
              <dl className="grid gap-x-6 gap-y-4 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-3">
                <Fact label="Category">{categoryName(g.category)}</Fact>
                <Fact label="Submitted">{formatDateTime(g.submittedOn)}</Fact>
                <Fact label="Location">
                  {g.locality}, {g.city}
                </Fact>
                <Fact label="Address">{g.address}</Fact>
                <Fact label="Citizen-reported urgency">{g.urgency || "Not given"}</Fact>
                <Fact label="System-classified priority">
                  <PriorityBadge priority={g.systemPriority} />
                </Fact>
              </dl>
              {g.images.length > 0 && (
                <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                  {g.images.map((src) => (
                    <img
                      key={src}
                      src={src}
                      alt={`Photograph for ${g.title}`}
                      className="aspect-[4/3] w-full rounded-sm object-cover"
                    />
                  ))}
                </div>
              )}
            </div>
          </Panel>

          <Panel title="Duplicate check">
            <div className="space-y-3 p-5 text-sm">
              {g.duplicateCheck.matches.length === 0 ? (
                <p>No similar open grievances were found nearby.</p>
              ) : (
                <ul className="divide-y divide-border border-y border-border">
                  {g.duplicateCheck.matches.map((m) => (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
                    >
                      <span>
                        <span className="font-mono text-xs">{m.id}</span> · {m.title}
                      </span>
                      <StatusBadge status={m.status} />
                    </li>
                  ))}
                </ul>
              )}
              {g.linkedReports.length > 0 && (
                <p>
                  <strong>Linked reports:</strong> {g.linkedReports.join(", ")} (kept as supporting
                  evidence)
                </p>
              )}
              <p className="text-muted-foreground">
                Simulated result. Duplicate detection will run on the server.
              </p>
            </div>
          </Panel>

          {g.resolution && !(can("verify_evidence") && g.status === "Resolution Submitted") && (
            <Panel title="Resolution evidence">
              <div className="p-5">
                <ResolutionEvidence resolution={g.resolution} />
              </div>
            </Panel>
          )}
        </div>

        <div className="space-y-8">
          <Panel
            title="Assignment and SLA"
            action={
              ((canAssign && g.officerId) || canChangeWorker) &&
              !editingAssignment && (
                <button
                  type="button"
                  onClick={() => setEditingAssignment(true)}
                  className="text-sm font-semibold underline underline-offset-4"
                >
                  Reassign
                </button>
              )
            }
          >
            <div className="space-y-4 p-5">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <Fact label="Department">{departmentName(g.department)}</Fact>
                <Fact label="Officer">{personName(g.officerId)}</Fact>
                <Fact label="Field worker">{personName(g.workerId)}</Fact>
                <Fact label="SLA target">
                  {g.sla ? `${g.sla.targetHours} hours` : "Starts on assignment"}
                </Fact>
                {g.sla && <Fact label="Deadline">{formatDateTime(g.sla.deadline)}</Fact>}
                {g.sla && (
                  <Fact label="Remaining">
                    <SlaRemaining grievance={g} />
                  </Fact>
                )}
              </dl>
              {g.sla?.escalation && (
                <p className="border-l-4 border-charcoal bg-chartreuse/40 p-3 text-sm">
                  Escalated to {g.sla.escalation.to}: {g.sla.escalation.reason}.
                </p>
              )}
              {((canAssign && g.status === "Approved") || editingAssignment) && (
                <div className="border-t border-border pt-4">
                  <AssignmentForm
                    grievance={g}
                    workerOnly={!can("assign")}
                    onDone={g.officerId ? () => setEditingAssignment(false) : undefined}
                  />
                </div>
              )}
            </div>
          </Panel>
          {canEscalate && (
            <Panel title="Escalate">
              <div className="p-5">
                <EscalationForm grievance={g} />
              </div>
            </Panel>
          )}
          <Panel title="Activity history">
            <div className="p-5">
              <HistoryList history={g.history} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, children }) {
  return (
    <div>
      <dt className="eyebrow text-[0.7rem] text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
