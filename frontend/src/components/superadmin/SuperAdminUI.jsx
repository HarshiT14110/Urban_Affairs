import {
  BarChart3,
  Building2,
  FileSearch,
  LayoutGrid,
  MapPinned,
  ScrollText,
  Settings,
  Timer,
  Users,
  UserRound,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Navigate, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/forms/TextField";
import { PortalShell, RoleGate } from "@/components/portal/PortalShell";

const LINKS = [
  { label: "Dashboard", to: "/super-admin/dashboard", icon: LayoutGrid },
  { label: "Users and Roles", to: "/super-admin/users", icon: Users },
  { label: "Departments", to: "/super-admin/departments", icon: Building2 },
  { label: "Service Areas", to: "/super-admin/service-areas", icon: MapPinned },
  { label: "Grievance Monitoring", to: "/super-admin/grievances", icon: FileSearch },
  { label: "SLA Settings", to: "/super-admin/sla-settings", icon: Timer },
  { label: "Analytics", to: "/super-admin/analytics", icon: BarChart3 },
  { label: "Audit Logs", to: "/super-admin/audit-logs", icon: ScrollText },
  { label: "Platform Settings", to: "/super-admin/settings", icon: Settings },
  { label: "Profile", to: "/super-admin/profile", icon: UserRound },
];

export function SuperAdminLayout() {
  const { user, ready, sessionError } = useAuth();
  const requestedPath = useRouterState({
    select: ({ location }) => (location.pathname === "/login" ? null : location.href),
  });
  if (ready && !user && !sessionError) {
    return requestedPath ? (
      <Navigate to="/login" search={{ redirect: requestedPath }} replace />
    ) : null;
  }
  return (
    <RoleGate role="administrator">
      <div key={user?.id}>
        <PortalShell
          portalLabel="Administrator"
          links={LINKS}
          notificationsTo="/super-admin/audit-logs"
        />
      </div>
    </RoleGate>
  );
}

// Labelled <select>. options: [[value, label]]; allLabel adds an "all" option.
export function SelectField({ id, label, value, onChange, options, allLabel, error }) {
  return (
    <div>
      <label htmlFor={id} className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass(error)}
      >
        {allLabel && <option value="all">{allLabel}</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder }) {
  return (
    <div>
      <label htmlFor="q" className="eyebrow mb-1 block text-[0.7rem] text-muted-foreground">
        Search
      </label>
      <input
        id="q"
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass(false)}
      />
    </div>
  );
}

export function ActiveBadge({ active, labels = ["Active", "Inactive"] }) {
  return (
    <span
      className={cn(
        "inline-block rounded-sm px-2 py-0.5 text-xs font-semibold",
        active ? "bg-sage" : "bg-muted text-charcoal/70",
      )}
    >
      {active ? labels[0] : labels[1]}
    </span>
  );
}

// Page-number pagination; returns the visible slice through render-prop children
export const PAGE_SIZE = 8;
export function Pagination({ page, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages === 1) return null;
  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm"
    >
      <span className="text-muted-foreground">
        Page {page} of {pages} · {total} records
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="rounded-sm border border-charcoal px-3 py-1.5 font-semibold disabled:opacity-30"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          className="rounded-sm border border-charcoal px-3 py-1.5 font-semibold disabled:opacity-30"
        >
          Next
        </button>
      </div>
    </nav>
  );
}

// Line chart for monthly trends. lines: [{ key, name, color }] with CSS variable colours from the theme.
export function TrendChart({ data, xKey, lines, unit = "" }) {
  return (
    <div className="h-72 w-full px-2 py-4">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12 }} stroke="var(--muted-foreground)" />
          <YAxis tick={{ fontSize: 12 }} stroke="var(--muted-foreground)" unit={unit} width={48} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {lines.map((l) => (
            <Line
              key={l.key}
              type="monotone"
              dataKey={l.key}
              name={l.name}
              stroke={l.color}
              strokeWidth={2}
              dot={{ r: 3 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// Even grid of figures (2 → 4 columns); used where StatGrid's 7-column layout doesn't fit
export function FigureGrid({ stats }) {
  return (
    <section
      className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-4"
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
