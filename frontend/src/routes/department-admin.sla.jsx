import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { DemoNote, Panel, PortalHeading } from "@/components/portal/PortalUI";
import { useStaffPortal } from "@/components/staff/StaffPortalContext";
import { EscalationForm } from "@/components/staff/StaffForms";
import { HistoryList, SLA_LABELS, SlaBadge, SlaRemaining } from "@/components/staff/StaffUI";
import { formatDateTime } from "@/data/citizenPortal";
import { personName, slaState } from "@/data/staffPortal";

export const Route = createFileRoute("/department-admin/sla")({
  head: () => ({ meta: [{ title: "SLA Monitoring — Department Admin · Urban Affairs" }] }),
  component: SlaPage,
});

const FILTERS = ["all", "within", "approaching", "breached", "escalated"];
const SLA_EVENTS = [
  "assigned",
  "reassigned",
  "status",
  "sla_breached",
  "sla_restarted",
  "escalated",
  "evidence_submitted",
  "evidence_approved",
  "rework",
  "reopened",
];

function SlaPage() {
  const { grievances } = useStaffPortal();
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  // Only grievances whose SLA clock is running or was escalated
  const tracked = grievances.filter((g) => g.sla && slaState(g) !== "completed");
  const rows = tracked
    .filter((g) => filter === "all" || slaState(g) === filter)
    .sort((a, b) => a.sla.deadline.localeCompare(b.sla.deadline));
  const selected = tracked.find((g) => g.id === selectedId);

  return (
    <>
      <PortalHeading eyebrow="Department Admin" title="SLA Monitoring">
        Deadlines are measured against a fixed demonstration time (1 Dec 2026, 2:00 pm). No timers
        run and nothing escalates automatically.
      </PortalHeading>
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="SLA status">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-sm border px-3 py-2 text-sm font-semibold",
              filter === f
                ? "border-charcoal bg-charcoal text-ivory"
                : "border-border hover:border-charcoal",
            )}
          >
            {f === "all" ? "All tracked" : SLA_LABELS[f]}{" "}
            <span className="ml-1 opacity-70">
              {f === "all" ? tracked.length : tracked.filter((g) => slaState(g) === f).length}
            </span>
          </button>
        ))}
      </div>
      <div className="grid gap-8 [&>*]:min-w-0 2xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <thead className="eyebrow border-b border-border text-[0.7rem] text-muted-foreground">
                <tr>
                  {[
                    "Grievance",
                    "Officer",
                    "Worker",
                    "SLA target",
                    "Start",
                    "Deadline",
                    "Remaining",
                    "Status",
                    "SLA",
                  ].map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((g) => (
                  <tr
                    key={g.id}
                    onClick={() => setSelectedId(g.id)}
                    className={cn(
                      "cursor-pointer border-b border-border last:border-0 hover:bg-sage/20",
                      selectedId === g.id && "bg-sage/30",
                    )}
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        className="text-left"
                        onClick={() => setSelectedId(g.id)}
                      >
                        <span className="font-mono text-xs">{g.id}</span>
                        <br />
                        <span className="font-medium">{g.title}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3">{personName(g.officerId)}</td>
                    <td className="px-4 py-3">{personName(g.workerId)}</td>
                    <td className="px-4 py-3">{g.sla.targetHours} h</td>
                    <td className="whitespace-nowrap px-4 py-3">{formatDateTime(g.sla.start)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {formatDateTime(g.sla.deadline)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <SlaRemaining grievance={g} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge status={g.status} />
                    </td>
                    <td className="px-4 py-3">
                      <SlaBadge grievance={g} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="px-5 py-8 text-center text-muted-foreground">
                No grievances in this SLA state.
              </p>
            )}
          </div>
        </Panel>
        <div className="space-y-6">
          {selected ? (
            <Panel
              title={`SLA detail · ${selected.id}`}
              action={
                <Link
                  to="/department-admin/grievances/$id"
                  params={{ id: selected.id }}
                  className="text-sm font-semibold underline underline-offset-4"
                >
                  Open grievance
                </Link>
              }
            >
              <div className="space-y-5 p-5">
                <p className="font-medium">{selected.title}</p>
                {selected.sla.escalation ? (
                  <div className="border-l-4 border-charcoal bg-chartreuse/40 p-4 text-sm">
                    <p className="font-semibold">Escalated to {selected.sla.escalation.to}</p>
                    <p className="mt-1">
                      {selected.sla.escalation.reason} — {selected.sla.escalation.remarks}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {formatDateTime(selected.sla.escalation.date)} · {selected.sla.escalation.by}
                    </p>
                  </div>
                ) : ["breached", "approaching"].includes(slaState(selected)) ? (
                  <div className="border-t border-border pt-4">
                    <p className="eyebrow mb-3">Escalate to a higher authority</p>
                    <EscalationForm key={selected.id} grievance={selected} />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Within SLA. Escalation is available once the deadline is near or breached.
                  </p>
                )}
                <div className="border-t border-border pt-4">
                  <p className="eyebrow mb-3 text-muted-foreground">SLA history</p>
                  <HistoryList
                    history={[
                      {
                        date: selected.sla.start,
                        actor: "System",
                        type: "sla",
                        note: `SLA clock started · ${selected.sla.targetHours}-hour target.`,
                      },
                      ...selected.history.filter(
                        (e) => SLA_EVENTS.includes(e.type) && e.date >= selected.sla.start,
                      ),
                    ]}
                  />
                </div>
              </div>
            </Panel>
          ) : (
            <Panel title="SLA detail">
              <p className="p-5 text-sm text-muted-foreground">
                Select a grievance to see its SLA history and escalation options.
              </p>
            </Panel>
          )}
          <DemoNote>
            SLA dates and timers are simulated. Automatic SLA tracking and escalation will be
            handled by the server.
          </DemoNote>
        </div>
      </div>
    </>
  );
}
