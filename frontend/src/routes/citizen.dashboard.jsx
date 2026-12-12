import { createFileRoute, Link } from "@tanstack/react-router";
import { FileText, PlusSquare, Search } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useAuth } from "@/auth/AuthContext";
import { GrievanceTable, Panel } from "@/components/portal/PortalUI";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { NotificationItem } from "@/components/portal/NotificationItem";
import { formatDateTime } from "@/data/citizenPortal";
import {
  citizenEvent,
  grievancePath,
  grievanceRow,
  useCitizenQuery,
  useGrievanceCategories,
} from "@/lib/citizenApi";

export const Route = createFileRoute("/citizen/dashboard")({
  head: () => ({ meta: [{ title: "Overview — Citizen portal · Urban Affairs" }] }),
  component: CitizenDashboard,
});

function CitizenDashboard() {
  const { user } = useAuth();
  const reports = useCitizenQuery("grievances/?page=1", { page: true });
  const inbox = useCitizenQuery("notifications/", { page: true });
  const recent = reports.data?.results.slice(0, 5) ?? [];
  const categories = useGrievanceCategories(recent);
  const rows = recent.map((row) => grievanceRow(row, categories));
  const latest = recent[0];
  const history = useCitizenQuery(latest && grievancePath(latest.reference, "history/"), {
    all: true,
  });
  const countIn = (...statuses) =>
    reports.isSuccess && !reports.data.next
      ? reports.data.results.filter((g) => statuses.includes(g.status)).length
      : "—";
  const stats = [
    { label: "Total submitted", value: reports.data?.count ?? "—", accent: "border-charcoal" },
    {
      label: "Pending",
      value: countIn("routing_unresolved", "intake_queued", "intake_reviewed", "reopened"),
      accent: "border-chartreuse",
    },
    {
      label: "In progress",
      value: countIn("field_in_progress", "awaiting_verification", "awaiting_citizen"),
      accent: "border-periwinkle",
    },
    { label: "Closed", value: countIn("closed"), accent: "border-sage" },
  ];

  const activity = history.data?.slice(-6).reverse().map(citizenEvent) ?? [];
  const important = (inbox.data?.results ?? []).filter((n) => !n.read_at).slice(0, 4);

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow text-muted-foreground">Citizen portal · Overview</p>
          <h1 className="mt-2 text-4xl sm:text-5xl">
            Welcome back, <em className="font-normal">{user.name.split(" ")[0]}.</em>
          </h1>
          <p className="mt-3 max-w-xl text-charcoal/75">
            Follow your grievances from submission to closure, respond to verification requests and
            report anything new in your neighbourhood.
          </p>
        </div>
        <Button to="/citizen/report" className="shrink-0">
          <PlusSquare className="h-4 w-4" /> Report an Issue
        </Button>
      </section>
      {reports.data?.next && (
        <p className="text-sm text-muted-foreground">
          Status totals are unavailable across multiple pages.
        </p>
      )}

      <section
        className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border lg:grid-cols-4"
        aria-label="Statistics"
      >
        {stats.map((stat) => (
          <div key={stat.label} className={`border-t-4 bg-card p-5 ${stat.accent}`}>
            <p className="eyebrow text-muted-foreground">{stat.label}</p>
            <p className="mt-2 font-serif text-4xl">{stat.value}</p>
          </div>
        ))}
      </section>

      <Panel title="Quick actions">
        <div className="grid divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
          {[
            {
              label: "Report a Grievance",
              text: "File a new issue with photos and location.",
              to: "/citizen/report",
              icon: PlusSquare,
            },
            {
              label: "My Grievances",
              text: "Browse everything you've reported.",
              to: "/citizen/grievances",
              icon: FileText,
            },
            {
              label: "Track a Grievance",
              text: "Find a grievance by its reference ID.",
              to: "/citizen/grievances",
              icon: Search,
            },
          ].map(({ label, text, to, icon: Icon }) => (
            <Link
              key={label}
              to={to}
              className="flex items-start gap-4 px-5 py-4 transition-colors hover:bg-sage/30"
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0" />
              <span className="min-w-0">
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-charcoal/70">{text}</span>
              </span>
            </Link>
          ))}
        </div>
      </Panel>
      <Panel
        title="Recent grievances"
        action={
          <Link
            to="/citizen/grievances"
            className="text-sm font-semibold underline underline-offset-4"
          >
            View all
          </Link>
        }
      >
        <QueryFeedback
          query={reports}
          loading="Loading your grievances…"
          failure="Could not load your grievances."
        />
        {reports.isSuccess && (
          <GrievanceTable grievances={rows} empty="You haven’t submitted a grievance yet." />
        )}
      </Panel>

      <div className="grid gap-8 lg:grid-cols-2">
        <Panel title="Activity on your latest grievance">
          {latest && (
            <QueryFeedback
              query={history}
              loading="Loading activity…"
              failure="Could not load activity."
            />
          )}
          {((reports.isSuccess && !latest) || (history.isSuccess && !activity.length)) && (
            <p className="p-5 text-muted-foreground">No activity to show.</p>
          )}
          <ol className="px-5 py-2">
            {activity.map((entry, index) => (
              <li key={index} className="relative border-l border-border py-3 pl-5">
                <span className="absolute -left-[5px] top-4 h-2.5 w-2.5 rotate-45 bg-charcoal" />
                <p className="text-xs text-muted-foreground">{formatDateTime(entry.created_at)}</p>
                <p className="mt-0.5 text-sm font-semibold">{entry.label}</p>
                <Link
                  to="/citizen/grievances/$id"
                  params={{ id: latest.reference }}
                  className="text-sm text-charcoal/75 hover:underline"
                >
                  {latest.title}
                </Link>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel
          title="Notifications"
          action={
            <Link
              to="/citizen/notifications"
              className="text-sm font-semibold underline underline-offset-4"
            >
              All notifications
            </Link>
          }
        >
          <QueryFeedback
            query={inbox}
            loading="Loading notifications…"
            failure="Could not load notifications."
          />
          {inbox.isSuccess &&
            (important.length === 0 ? (
              <p className="px-5 py-8 text-center text-muted-foreground">
                No unread notifications on the latest page.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {important.map((n) => (
                  <NotificationItem key={n.id} notification={n} />
                ))}
              </ul>
            ))}
        </Panel>
      </div>
    </div>
  );
}
