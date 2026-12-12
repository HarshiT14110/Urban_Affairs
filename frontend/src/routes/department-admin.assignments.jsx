import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { DemoNote, Panel, PortalHeading } from "@/components/portal/PortalUI";
import { useStaffPortal } from "@/components/staff/StaffPortalContext";
import { AssignmentForm } from "@/components/staff/StaffForms";
import { HistoryList, PriorityBadge } from "@/components/staff/StaffUI";
import { ActivityFeed } from "@/components/staff/StaffViews";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { formatDateTime } from "@/data/citizenPortal";
import { departmentName, personName } from "@/data/staffPortal";

export const Route = createFileRoute("/department-admin/assignments")({
  head: () => ({ meta: [{ title: "Assignments — Department Admin · Urban Affairs" }] }),
  component: AssignmentsPage,
});

const ASSIGNMENT_EVENTS = ["assigned", "reassigned"];

function AssignmentsPage() {
  const { grievances } = useStaffPortal();
  const [selectedId, setSelectedId] = useState(null);
  const selected = grievances.find((g) => g.id === selectedId);
  const waiting = grievances.filter((g) => g.status === "Approved");
  const active = grievances.filter(
    (g) => g.officerId && !["Resolved", "Rejected"].includes(g.status),
  );

  return (
    <>
      <PortalHeading eyebrow="Department Admin" title="Assignments">
        Valid grievances are routed to a department, then assigned to an officer and field worker
        for the area.
      </PortalHeading>
      <div className="grid gap-8 [&>*]:min-w-0 2xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="space-y-8">
          <Panel title={`Awaiting assignment (${waiting.length})`}>
            {waiting.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted-foreground">
                Every approved grievance has been assigned.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {waiting.map((g) => (
                  <li
                    key={g.id}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-muted-foreground">
                        {g.id} · {g.locality} · {departmentName(g.department)}
                      </p>
                      <p className="mt-0.5 font-medium">{g.title}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <PriorityBadge priority={g.systemPriority} />
                      <Button onClick={() => setSelectedId(g.id)} className="px-4 py-2.5">
                        Assign
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={`Active assignments (${active.length})`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[46rem] text-left text-sm">
                <thead className="eyebrow border-b border-border text-[0.7rem] text-muted-foreground">
                  <tr>
                    {[
                      "Grievance",
                      "Department",
                      "Officer",
                      "Field worker",
                      "Area",
                      "Assigned",
                      "Status",
                      "",
                    ].map((h) => (
                      <th key={h} className="px-4 py-3 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {active.map((g) => {
                    const assignedOn =
                      g.history.find((e) => e.type === "assigned")?.date ?? g.sla?.start;
                    return (
                      <tr key={g.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs">{g.id}</span>
                          <br />
                          {g.title}
                        </td>
                        <td className="px-4 py-3">{departmentName(g.department)}</td>
                        <td className="px-4 py-3">{personName(g.officerId)}</td>
                        <td className="px-4 py-3">{personName(g.workerId)}</td>
                        <td className="px-4 py-3">{g.locality}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {assignedOn ? formatDateTime(assignedOn) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge status={g.status} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedId(g.id)}
                            className="mr-3 font-semibold underline underline-offset-4"
                          >
                            Reassign
                          </button>
                          <Link
                            to="/department-admin/grievances/$id"
                            params={{ id: g.id }}
                            className="underline underline-offset-4"
                          >
                            Details
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
        <div className="space-y-8">
          {selected ? (
            <Panel title={`${selected.officerId ? "Reassign" : "Assign"} ${selected.id}`}>
              <div className="space-y-5 p-5">
                <p className="font-medium">{selected.title}</p>
                <AssignmentForm
                  key={selected.id}
                  grievance={selected}
                  onDone={() => setSelectedId(null)}
                />
                <div className="border-t border-border pt-4">
                  <p className="eyebrow mb-3 text-muted-foreground">Assignment history</p>
                  <HistoryList
                    history={selected.history.filter((e) => ASSIGNMENT_EVENTS.includes(e.type))}
                  />
                </div>
              </div>
            </Panel>
          ) : (
            <Panel title="Assignment details">
              <p className="p-5 text-sm text-muted-foreground">
                Choose Assign or Reassign to open the assignment form.
              </p>
            </Panel>
          )}
          <Panel title="Recent assignment history">
            <ActivityFeed
              grievances={grievances}
              types={ASSIGNMENT_EVENTS}
              detailTo="/department-admin/grievances/$id"
              limit={6}
            />
          </Panel>
          <DemoNote>
            Assignments update this session only. Officers and workers are not actually notified.
          </DemoNote>
        </div>
      </div>
    </>
  );
}
