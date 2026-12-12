import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { Panel } from "@/components/portal/PortalUI";
import { useStaffPortal } from "@/components/staff/StaffPortalContext";
import { PriorityBadge, SlaBadge, StatGrid } from "@/components/staff/StaffUI";
import { ActivityFeed, GrievanceMiniList } from "@/components/staff/StaffViews";
import { computeStats, slaState } from "@/data/staffPortal";

export const Route = createFileRoute("/department-admin/dashboard")({
  head: () => ({ meta: [{ title: "Overview — Department Admin · Urban Affairs" }] }),
  component: AdminDashboard,
});

const DETAIL = "/department-admin/grievances/$id";

function AdminDashboard() {
  const { user } = useAuth();
  const { grievances } = useStaffPortal();
  const s = computeStats(grievances);
  const byNewest = [...grievances].sort((a, b) => b.submittedOn.localeCompare(a.submittedOn));
  const open = (g) => !["Resolved", "Rejected", "Awaiting Citizen Verification"].includes(g.status);

  return (
    <div className="space-y-8">
      <section className="border-b border-border pb-6">
        <p className="eyebrow text-muted-foreground">Department Admin · Pune West zone</p>
        <h1 className="mt-2 text-4xl">
          Good afternoon, <em className="font-normal">{user.name.split(" ")[0]}.</em>
        </h1>
        <p className="mt-2 text-charcoal/75">
          {s.newCount + s.awaitingReview} grievances need review and {s.pendingAssignment} are
          waiting for assignment.
        </p>
      </section>

      <StatGrid
        stats={[
          { label: "Total received", value: s.total },
          { label: "Newly submitted", value: s.newCount, accent: "border-periwinkle" },
          { label: "Awaiting review", value: s.awaitingReview, accent: "border-chartreuse" },
          { label: "In progress", value: s.inProgress, accent: "border-rose" },
          { label: "Resolved", value: s.resolved, accent: "border-sage" },
          { label: "Rejected", value: s.rejected, accent: "border-border" },
          { label: "SLA breached", value: s.breached, accent: "border-destructive" },
        ]}
      />

      <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-4">
        <GrievanceMiniList
          title="Recent incoming"
          detailTo={DETAIL}
          grievances={byNewest.filter((g) => ["New", "Awaiting Review"].includes(g.status))}
        />
        <GrievanceMiniList
          title="High priority"
          detailTo={DETAIL}
          grievances={byNewest.filter(
            (g) => open(g) && ["Critical", "High"].includes(g.systemPriority),
          )}
          meta={(g) => <PriorityBadge priority={g.systemPriority} />}
        />
        <GrievanceMiniList
          title="Overdue"
          detailTo={DETAIL}
          grievances={grievances.filter((g) => ["breached", "escalated"].includes(slaState(g)))}
          meta={(g) => <SlaBadge grievance={g} />}
        />
        <GrievanceMiniList
          title="Pending assignment"
          detailTo={DETAIL}
          grievances={grievances.filter((g) => g.status === "Approved")}
        />
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel title="Recent activity">
          <ActivityFeed
            grievances={grievances}
            detailTo={DETAIL}
            types={[
              "approved",
              "rejected",
              "assigned",
              "reassigned",
              "status",
              "escalated",
              "evidence_approved",
              "rework",
            ]}
          />
        </Panel>
        <div className="space-y-8">
          <Panel title="Department performance">
            <dl className="grid grid-cols-2 gap-px bg-border">
              {[
                ["Handled", s.total - s.newCount - s.awaitingReview],
                ["Resolution rate", `${s.resolutionRate}%`],
                ["Avg. resolution", `${s.avgResolutionDays} days`],
                ["SLA compliance", `${s.slaCompliance}%`],
              ].map(([label, value]) => (
                <div key={label} className="bg-card p-4">
                  <dt className="eyebrow text-[0.7rem] text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-serif text-2xl">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="Quick actions">
            <div className="divide-y divide-border">
              {[
                ["Review new grievances", "/department-admin/grievances", { status: "New" }],
                ["Manage assignments", "/department-admin/assignments", undefined],
                ["Monitor SLA", "/department-admin/sla", undefined],
                ["View reports", "/department-admin/reports", undefined],
              ].map(([label, to, search]) => (
                <Link
                  key={label}
                  to={to}
                  search={search}
                  className="block px-5 py-3.5 font-semibold hover:bg-sage/25"
                >
                  {label} →
                </Link>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
