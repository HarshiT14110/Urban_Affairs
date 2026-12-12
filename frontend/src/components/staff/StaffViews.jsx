import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { useAuth } from "@/auth/AuthContext";
import { ROLES } from "@/auth/roles";
import { DemoNote, Panel, PortalHeading } from "@/components/portal/PortalUI";
import { useStaffPortal } from "@/components/staff/StaffPortalContext";
import { BarList, StatGrid } from "@/components/staff/StaffUI";
import { PORTAL_CATEGORIES, formatDateTime } from "@/data/citizenPortal";
import {
  DEPARTMENTS,
  OFFICERS,
  WORKERS,
  computeStats,
  departmentName,
  slaState,
} from "@/data/staffPortal";

// Page bodies shared by the admin and officer portals; each works on the grievances the
// signed-in role can see (useStaffPortal().grievances).

export function ReportsView({ eyebrow }) {
  const { grievances, can } = useStaffPortal();
  const stats = computeStats(grievances);
  const byCategory = PORTAL_CATEGORIES.map((c) => ({
    label: c.name,
    value: grievances.filter((g) => g.category === c.slug).length,
  })).filter((r) => r.value);
  const statuses = [...new Set(grievances.map((g) => g.status))];
  const byStatus = statuses.map((s) => ({
    label: s,
    value: grievances.filter((g) => g.status === s).length,
  }));
  const isOpen = (g) =>
    !["Resolved", "Rejected", "Awaiting Citizen Verification"].includes(g.status);
  const workload = DEPARTMENTS.map((d) => ({
    label: d.name,
    value: grievances.filter((g) => g.department === d.id && isOpen(g)).length,
  }));

  // Officer and worker performance: assigned, resolved and breached counts
  const people = [
    ...OFFICERS.map((p) => ({ ...p, key: "officerId", role: "Officer" })),
    ...WORKERS.map((p) => ({ ...p, key: "workerId", role: "Field worker" })),
  ]
    .map((p) => {
      const mine = grievances.filter((g) => g[p.key] === p.id);
      return {
        ...p,
        assigned: mine.length,
        resolved: mine.filter((g) => !isOpen(g)).length,
        breached: mine.filter((g) => slaState(g) === "breached").length,
      };
    })
    .filter((p) => p.assigned > 0);

  return (
    <>
      <PortalHeading eyebrow={eyebrow} title="Reports and analytics">
        Figures are calculated from demonstration data as of 1 Dec 2026, 2:00 pm (simulated time).
      </PortalHeading>
      <div className="space-y-8">
        <StatGrid
          stats={[
            { label: "Total grievances", value: stats.total },
            { label: "Resolution rate", value: `${stats.resolutionRate}%`, accent: "border-sage" },
            {
              label: "Avg. resolution time",
              value: `${stats.avgResolutionDays} d`,
              accent: "border-periwinkle",
            },
            { label: "SLA compliance", value: `${stats.slaCompliance}%`, accent: "border-sage" },
            {
              label: "Pending / open",
              value:
                stats.newCount + stats.awaitingReview + stats.pendingAssignment + stats.inProgress,
              accent: "border-chartreuse",
            },
            { label: "Overdue", value: stats.breached, accent: "border-destructive" },
            { label: "Escalated", value: stats.escalated, accent: "border-rose" },
          ]}
        />
        <div className="grid gap-8 lg:grid-cols-2">
          <Panel title="Grievances by category">
            <div className="p-5">
              <BarList rows={byCategory} />
            </div>
          </Panel>
          <Panel title="Grievances by status">
            <div className="p-5">
              <BarList rows={byStatus} color="bg-periwinkle" />
            </div>
          </Panel>
        </div>
        {can("view_all") && (
          <Panel title="Department workload (open grievances)">
            <div className="p-5">
              <BarList rows={workload} color="bg-chartreuse" />
            </div>
          </Panel>
        )}
        <Panel title="Officer and field worker performance">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="eyebrow border-b border-border text-[0.7rem] text-muted-foreground">
                <tr>
                  {["Name", "Role", "Department", "Assigned", "Completed", "SLA breached"].map(
                    (h) => (
                      <th key={h} className="px-5 py-3 font-semibold">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-3 font-medium">{p.name}</td>
                    <td className="px-5 py-3">{p.role}</td>
                    <td className="px-5 py-3 text-charcoal/75">{departmentName(p.department)}</td>
                    <td className="px-5 py-3">{p.assigned}</td>
                    <td className="px-5 py-3">{p.resolved}</td>
                    <td className="px-5 py-3">{p.breached}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <DemoNote>
          These reports use simulated data. Live reporting will come from the Urban Affairs server.
        </DemoNote>
      </div>
    </>
  );
}

export function StaffNotifications({ eyebrow, detailTo }) {
  const { notifications, markRead, markAllRead, unreadCount } = useStaffPortal();
  return (
    <>
      <PortalHeading
        eyebrow={eyebrow}
        title="Notifications"
        actions={
          <Button
            variant="secondary"
            onClick={markAllRead}
            disabled={unreadCount === 0}
            className="disabled:opacity-40"
          >
            Mark all as read
          </Button>
        }
      >
        {unreadCount} unread.
      </PortalHeading>
      <Panel>
        <ul className="divide-y divide-border">
          {notifications.map((n) => (
            <li
              key={n.id}
              className={`border-l-4 px-5 py-4 ${n.read ? "border-transparent" : "border-charcoal bg-sage/20"}`}
            >
              <p className="text-xs text-muted-foreground">
                {formatDateTime(n.date)}{" "}
                {!n.read && (
                  <span className="ml-2 rounded-sm bg-charcoal px-1.5 text-[0.7rem] font-bold uppercase text-ivory">
                    New
                  </span>
                )}
              </p>
              <p className="mt-1">{n.message}</p>
              <div className="mt-2 flex gap-5 text-sm">
                <Link
                  to={detailTo}
                  params={{ id: n.grievanceId }}
                  onClick={() => markRead(n.id)}
                  className="font-semibold underline underline-offset-4"
                >
                  Open {n.grievanceId}
                </Link>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="underline underline-offset-4"
                  >
                    Mark as read
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <DemoNote className="mt-6">Notifications are simulated and reset when you reload.</DemoNote>
    </>
  );
}

export function StaffProfile({ eyebrow }) {
  const { user } = useAuth();
  const { officer } = useStaffPortal();
  const [prefs, setPrefs] = useState({ digest: true, sla: true });
  const rows = [
    ["Name", user.name],
    ["Email", user.email],
    ["Role", ROLES[user.role].label],
    [
      "Department",
      officer ? departmentName(officer.department) : "All departments · Pune West zone",
    ],
    ...(officer ? [["Areas", officer.areas.join(", ")]] : []),
  ];
  return (
    <>
      <PortalHeading eyebrow={eyebrow} title="Profile">
        Staff accounts are created and managed by administrators.
      </PortalHeading>
      <div className="grid gap-8 lg:grid-cols-2">
        <Panel title="Account details">
          <dl className="divide-y divide-border px-5">
            {rows.map(([label, value]) => (
              <div key={label} className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                <dt className="eyebrow text-[0.7rem] text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel title="Notification preferences">
          <div className="divide-y divide-border px-5">
            {[
              ["digest", "Daily summary of new grievances"],
              ["sla", "SLA warnings and breaches"],
            ].map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between gap-4 py-4"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={prefs[key]}
                  onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                  className="h-5 w-5 accent-charcoal"
                />
              </label>
            ))}
          </div>
          <DemoNote className="m-5 mt-1">
            Preferences and password changes will be available once the backend is connected.
          </DemoNote>
        </Panel>
      </div>
    </>
  );
}

// Compact grievance list for dashboard panels
export function GrievanceMiniList({
  title,
  grievances,
  detailTo,
  empty = "Nothing here right now.",
  meta,
}) {
  return (
    <Panel title={`${title} (${grievances.length})`}>
      {grievances.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {grievances.slice(0, 4).map((g) => (
            <li key={g.id}>
              <Link
                to={detailTo}
                params={{ id: g.id }}
                className="block px-5 py-3 hover:bg-sage/20"
              >
                <p className="font-mono text-xs text-muted-foreground">
                  {g.id} · {g.locality}
                </p>
                <p className="mt-0.5 text-sm font-medium">{g.title}</p>
                {meta && <div className="mt-1.5">{meta(g)}</div>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// Latest history entries across grievances, newest first
export function ActivityFeed({ grievances, types, detailTo, limit = 8 }) {
  const entries = grievances
    .flatMap((g) =>
      g.history
        .filter((e) => !types || types.includes(e.type))
        .map((e) => ({ ...e, grievance: g })),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
  return (
    <ol className="divide-y divide-border">
      {entries.map((e, i) => (
        <li key={i} className="px-5 py-3">
          <p className="text-xs text-muted-foreground">
            {formatDateTime(e.date)} · {e.actor}
          </p>
          <p className="mt-0.5 text-sm">{e.note}</p>
          <Link
            to={detailTo}
            params={{ id: e.grievance.id }}
            className="text-xs font-semibold underline underline-offset-4"
          >
            {e.grievance.id}
          </Link>
        </li>
      ))}
    </ol>
  );
}
