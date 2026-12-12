import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/forms/TextField";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { categoryName, formatDateTime, PORTAL_CATEGORIES } from "@/data/citizenPortal";
import { formatDate } from "@/data/issues";
import {
  LOCALITIES,
  PRIORITIES,
  STAFF_TAB_OF,
  departmentName,
  remainingLabel,
  slaState,
} from "@/data/staffPortal";

// Building blocks shared by the Department Admin and Officer portals.

export function StatGrid({ stats }) {
  return (
    <section
      className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-4 xl:grid-cols-7 [&>*:last-child]:col-span-full xl:[&>*:last-child]:col-span-1"
      aria-label="Statistics"
    >
      {stats.map((stat) => (
        <div
          key={stat.label}
          className={cn("border-t-4 bg-card p-4", stat.accent ?? "border-charcoal")}
        >
          <p className="eyebrow text-[0.7rem] text-muted-foreground">{stat.label}</p>
          <p className="mt-2 font-serif text-3xl">{stat.value}</p>
        </div>
      ))}
    </section>
  );
}

const PRIORITY_STYLES = {
  Critical: "bg-charcoal text-ivory",
  High: "bg-rose",
  Medium: "bg-chartreuse",
  Low: "bg-sage",
};
export function PriorityBadge({ priority }) {
  if (!priority) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        "inline-block rounded-sm px-2 py-0.5 text-xs font-semibold",
        PRIORITY_STYLES[priority],
      )}
    >
      {priority}
    </span>
  );
}

export const SLA_LABELS = {
  within: "Within SLA",
  approaching: "Approaching deadline",
  breached: "SLA breached",
  escalated: "Escalated",
  completed: "Completed",
  none: "Not started",
};
const SLA_STYLES = {
  within: "bg-sage",
  approaching: "bg-chartreuse",
  breached: "bg-destructive text-ivory",
  escalated: "bg-charcoal text-ivory",
  completed: "bg-periwinkle",
  none: "bg-muted",
};
export function SlaBadge({ grievance }) {
  const state = slaState(grievance);
  return (
    <span
      className={cn(
        "inline-block whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-semibold",
        SLA_STYLES[state],
      )}
    >
      {SLA_LABELS[state]}
    </span>
  );
}

export function SlaRemaining({ grievance }) {
  if (!grievance.sla || ["completed"].includes(slaState(grievance)))
    return <span className="text-muted-foreground">—</span>;
  return <span>{remainingLabel(grievance.sla.deadline)}</span>;
}

// Activity history, newest first
export function HistoryList({ history }) {
  return (
    <ol aria-label="Activity history">
      {[...history].reverse().map((entry, index) => (
        <li key={index} className="relative border-l-2 border-charcoal/70 pb-5 pl-5 last:pb-0">
          <span
            className={cn(
              "absolute -left-[6px] top-1 h-2.5 w-2.5 rotate-45",
              ["rejected", "escalated", "rework", "sla_breached", "reopened"].includes(entry.type)
                ? "bg-destructive"
                : "bg-charcoal",
            )}
          />
          <p className="text-xs text-muted-foreground">
            {formatDateTime(entry.date)} · {entry.actor}
          </p>
          <p className="mt-0.5 text-sm">{entry.note}</p>
        </li>
      ))}
    </ol>
  );
}

// Simple horizontal bar chart: rows of { label, value }
export function BarList({ rows, color = "bg-sage" }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li
          key={row.label}
          className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm"
        >
          <span className="truncate">{row.label}</span>
          <span className="h-3 rounded-sm bg-muted">
            <span
              className={cn("block h-3 rounded-sm", color)}
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </span>
          <span className="text-right font-semibold">{row.value}</span>
        </li>
      ))}
    </ul>
  );
}

// Grievance table for staff. `detailTo` is the detail route of the current portal.
export function StaffGrievanceTable({ grievances, detailTo, showSla = false }) {
  if (grievances.length === 0)
    return (
      <p className="px-5 py-10 text-center text-muted-foreground">
        No grievances match these filters.
      </p>
    );
  const ReviewLink = ({ id }) => (
    <Link
      to={detailTo}
      params={{ id }}
      className="whitespace-nowrap text-sm font-semibold underline underline-offset-4"
    >
      Review
    </Link>
  );
  return (
    <>
      <div className="hidden overflow-x-auto xl:block">
        <table className="w-full text-left text-sm">
          <thead className="eyebrow border-b border-border text-[0.7rem] text-muted-foreground">
            <tr>
              {[
                "Grievance ID",
                "Issue",
                "Category",
                "Location",
                "Submitted",
                "Priority",
                "Status",
                "Department",
              ].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">
                  {h}
                </th>
              ))}
              {showSla && <th className="px-4 py-3 font-semibold">SLA</th>}
              <th className="px-4 py-3">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {grievances.map((g) => (
              <tr key={g.id} className="border-b border-border last:border-0 hover:bg-sage/15">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{g.id}</td>
                <td className="min-w-48 px-4 py-3 font-medium">{g.title}</td>
                <td className="px-4 py-3 text-charcoal/75">
                  {g.categoryLabel ?? categoryName(g.category)}
                </td>
                <td className="px-4 py-3 text-charcoal/75">{g.locality}</td>
                <td className="whitespace-nowrap px-4 py-3 text-charcoal/75">
                  {formatDate(g.submittedOn)}
                </td>
                <td className="px-4 py-3">
                  <PriorityBadge priority={g.systemPriority} />
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={g.status} />
                </td>
                <td className="px-4 py-3 text-charcoal/75">
                  {g.departmentLabel ?? departmentName(g.department)}
                </td>
                {showSla && (
                  <td className="px-4 py-3">{g.slaLabel ?? <SlaBadge grievance={g} />}</td>
                )}
                <td className="px-4 py-3 text-right">
                  <ReviewLink id={g.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-border xl:hidden">
        {grievances.map((g) => (
          <li key={g.id} className="px-5 py-4">
            <p className="font-mono text-xs text-muted-foreground">
              {g.id} · {formatDate(g.submittedOn)} · {g.locality}
            </p>
            <p className="mt-1 font-medium">{g.title}</p>
            <p className="mt-1 text-sm text-charcoal/75">
              {g.categoryLabel ?? categoryName(g.category)} ·{" "}
              {g.departmentLabel ?? departmentName(g.department)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <PriorityBadge priority={g.systemPriority} />
              <StatusBadge status={g.status} />
              {showSla && (g.slaLabel ?? <SlaBadge grievance={g} />)}
              <span className="ml-auto">
                <ReviewLink id={g.id} />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

// ---- List filters (kept in the URL by the admin and officer list routes) ----

const text = (value, fallback = "") => (typeof value === "string" ? value : fallback);
export function validateStaffSearch(search) {
  return {
    q: text(search["q"]),
    status: text(search["status"], "All"),
    category: text(search["category"], "all"),
    priority: text(search["priority"], "all"),
    locality: text(search["locality"], "all"),
    from: text(search["from"]),
    to: text(search["to"]),
    sort: text(search["sort"], "newest"),
  };
}

const PRIORITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };
export function filterGrievances(grievances, f) {
  const query = f.q.trim().toLowerCase();
  const day = (iso) => iso.slice(0, 10);
  return grievances
    .filter(
      (g) => !query || g.id.toLowerCase().includes(query) || g.title.toLowerCase().includes(query),
    )
    .filter(
      (g) =>
        f.status === "All" ||
        (f.status === "Escalated"
          ? Boolean(g.sla?.escalation)
          : STAFF_TAB_OF[g.status] === f.status),
    )
    .filter((g) => f.category === "all" || g.category === f.category)
    .filter((g) => f.priority === "all" || g.systemPriority === f.priority)
    .filter((g) => f.locality === "all" || g.locality === f.locality)
    .filter(
      (g) => (!f.from || day(g.submittedOn) >= f.from) && (!f.to || day(g.submittedOn) <= f.to),
    )
    .sort((a, b) => {
      if (f.sort === "oldest") return a.submittedOn.localeCompare(b.submittedOn);
      if (f.sort === "priority")
        return (PRIORITY_RANK[a.systemPriority] ?? 9) - (PRIORITY_RANK[b.systemPriority] ?? 9);
      return b.submittedOn.localeCompare(a.submittedOn);
    });
}

export function GrievanceFilters({ filters, setFilter, tabs, counts }) {
  const select = (id, label, options, allLabel) => (
    <div>
      <label htmlFor={id} className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={filters[id]}
        onChange={(e) => setFilter({ [id]: e.target.value })}
        className={inputClass(false)}
      >
        {allLabel && <option value="all">{allLabel}</option>}
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <div className="mb-5 space-y-4">
      <div
        className="flex gap-1 overflow-x-auto border-b border-border"
        role="tablist"
        aria-label="Status"
      >
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={filters.status === tab}
            onClick={() => setFilter({ status: tab })}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-semibold",
              filters.status === tab
                ? "border-charcoal"
                : "border-transparent text-charcoal/60 hover:text-charcoal",
            )}
          >
            {tab} <span className="ml-1 text-xs text-muted-foreground">{counts[tab]}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        <div className="sm:col-span-2 lg:col-span-4 2xl:col-span-1">
          <label htmlFor="q" className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
            Search
          </label>
          <input
            id="q"
            type="search"
            value={filters.q}
            placeholder="Grievance ID or title"
            onChange={(e) => setFilter({ q: e.target.value })}
            className={inputClass(false)}
          />
        </div>
        {select(
          "category",
          "Category",
          PORTAL_CATEGORIES.map((c) => [c.slug, c.name]),
          "All categories",
        )}
        {select(
          "priority",
          "Priority",
          PRIORITIES.map((p) => [p, p]),
          "All priorities",
        )}
        {select(
          "locality",
          "Location",
          LOCALITIES.map((l) => [l, l]),
          "All locations",
        )}
        <div>
          <label htmlFor="from" className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
            Submitted from
          </label>
          <input
            id="from"
            type="date"
            value={filters.from}
            onChange={(e) => setFilter({ from: e.target.value })}
            className={inputClass(false)}
          />
        </div>
        <div>
          <label htmlFor="to" className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
            Submitted to
          </label>
          <input
            id="to"
            type="date"
            value={filters.to}
            onChange={(e) => setFilter({ to: e.target.value })}
            className={inputClass(false)}
          />
        </div>
        {select("sort", "Sort by", [
          ["newest", "Newest first"],
          ["oldest", "Oldest first"],
          ["priority", "Highest priority"],
        ])}
      </div>
    </div>
  );
}

// Tab counts for the status tabs
export function tabCounts(grievances, tabs) {
  return Object.fromEntries(
    tabs.map((tab) => [
      tab,
      filterGrievances(grievances, { ...validateStaffSearch({}), status: tab }).length,
    ]),
  );
}
