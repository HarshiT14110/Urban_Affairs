import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { Panel } from "@/components/portal/PortalUI";
import { FigureGrid } from "@/components/superadmin/SuperAdminUI";
import { apiPage } from "@/lib/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/super-admin/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SuperAdminDashboard,
});

function useDashboardCount(userId, path, load = readCount) {
  return useQuery({
    queryKey: ["administrator-dashboard", userId, path],
    queryFn: ({ signal }) => load(path, signal),
    retry: false,
  });
}

async function readCount(path, signal) {
  return (await apiPage(path, { signal })).count;
}

async function readActiveDepartments(path, signal) {
  let count = 0;
  while (path) {
    const page = await apiPage(path, { signal });
    count += page.results.filter((department) => department.is_active === true).length;
    path = page.next;
  }
  return count;
}

function Retry({ label, query }) {
  return (
    <span role="alert" className="block">
      Could not load {label}.
      <button
        type="button"
        className="block font-semibold underline underline-offset-4"
        disabled={query.isFetching}
        onClick={() => query.refetch()}
      >
        Retry {label}
      </button>
    </span>
  );
}

function CountValue({ label, query, empty }) {
  if (query.isPending || query.isError) {
    return (
      <span className="block font-sans text-sm text-muted-foreground">
        {query.isPending ? (
          <span role="status">Loading {label}…</span>
        ) : (
          <Retry label={label} query={query} />
        )}
      </span>
    );
  }
  return (
    <>
      {query.data.toLocaleString("en-IN")}
      {query.data === 0 && (
        <span className="block font-sans text-sm text-muted-foreground">{empty}</span>
      )}
    </>
  );
}

function Unavailable({ className, children }) {
  return (
    <p className={cn("p-5 text-sm text-muted-foreground", className)}>
      <strong className="font-semibold">Unavailable.</strong> {children}
    </p>
  );
}

function ReviewAlerts({ queues }) {
  return (
    <Panel title="System alerts">
      {queues.every(({ query }) => query.isSuccess && query.data === 0) ? (
        <p className="p-5 text-sm text-muted-foreground">
          No grievances need Administrator review.
        </p>
      ) : (
        <ul className="space-y-2 p-5">
          {queues.map(({ label, query, accent, queue }) => {
            if (query.isSuccess && query.data === 0) return null;
            return (
              <li key={label} className={cn("border-l-4 px-4 py-3 text-sm", accent)}>
                {query.isPending ? (
                  <span role="status">Loading {label}…</span>
                ) : query.isError ? (
                  <Retry label={label} query={query} />
                ) : (
                  <span className="flex flex-wrap items-center justify-between gap-x-3">
                    <Link
                      className="font-semibold underline underline-offset-4"
                      to="/super-admin/grievances"
                      search={{ queue, page: 1 }}
                    >
                      {label}
                    </Link>
                    <span>
                      {query.data.toLocaleString("en-IN")} {query.data === 1 ? "case" : "cases"}
                    </span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

const unavailableValue = (
  <span className="font-sans text-sm text-muted-foreground">Unavailable</span>
);

function SuperAdminDashboard() {
  const { user } = useAuth();
  const departments = useDashboardCount(user.id, "departments/", readActiveDepartments);
  const staff = useDashboardCount(user.id, "staff/");
  const grievances = useDashboardCount(user.id, "grievances/");
  const unresolved = useDashboardCount(user.id, "admin/grievances/unresolved-routing/");
  const sla = useDashboardCount(user.id, "admin/grievances/sla-review/");
  const reopened = useDashboardCount(user.id, "admin/grievances/reopened-scope-review/");

  return (
    <div className="space-y-8">
      <section className="border-b border-border pb-6">
        <p className="eyebrow text-muted-foreground">Administrator · Platform-wide</p>
        <h1 className="mt-2 text-4xl">
          Platform overview, <em className="font-normal">{user.name.split(" ")[0]}.</em>
        </h1>
        <p className="mt-2 text-charcoal/75">
          Counts cover the entire platform. Departments show active records, and staff includes all
          staff accounts.
        </p>
      </section>
      <FigureGrid
        stats={[
          { label: "Registered citizens", value: unavailableValue },
          {
            label: "Departments",
            value: (
              <CountValue label="departments" query={departments} empty="No active departments." />
            ),
            accent: "border-periwinkle",
          },
          {
            label: "Administrative staff",
            value: <CountValue label="staff" query={staff} empty="No staff accounts." />,
            accent: "border-sage",
          },
          {
            label: "Total grievances",
            value: (
              <CountValue label="grievances" query={grievances} empty="No grievances filed." />
            ),
            accent: "border-charcoal",
          },
          { label: "Resolved", value: unavailableValue, accent: "border-sage" },
          { label: "Pending", value: unavailableValue, accent: "border-chartreuse" },
          { label: "Overdue", value: unavailableValue, accent: "border-destructive" },
          { label: "Resolution rate", value: unavailableValue, accent: "border-periwinkle" },
        ]}
      />

      <ReviewAlerts
        queues={[
          {
            label: "Unresolved routing",
            queue: "routing",
            query: unresolved,
            accent: "border-destructive bg-rose/40",
          },
          {
            label: "SLA review",
            queue: "sla",
            query: sla,
            accent: "border-chartreuse bg-chartreuse/25",
          },
          {
            label: "Reopened scope review",
            queue: "reopened",
            query: reopened,
            accent: "border-periwinkle bg-periwinkle/30",
          },
        ]}
      />

      <Panel title="Grievance trends">
        <Unavailable className="flex h-72 flex-col justify-center gap-1 text-center">
          Grievance trend data is not available from the API.
        </Unavailable>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Department performance (SLA compliance %)">
          <Unavailable>Department SLA compliance data is not available from the API.</Unavailable>
        </Panel>
        <Panel title="Grievances by category">
          <Unavailable>Platform-wide category totals are not available from the API.</Unavailable>
        </Panel>
        <Panel title="SLA compliance overview">
          <div className="grid grid-cols-3 gap-px bg-border text-center">
            {[
              ["Within SLA", "border-sage"],
              ["Breached", "border-destructive"],
              ["Escalated", "border-charcoal"],
            ].map(([label, accent]) => (
              <div key={label} className={cn("border-t-4 bg-card px-2 py-5 sm:px-5", accent)}>
                <p className="text-sm text-muted-foreground">Unavailable</p>
                <p className="mt-1 text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          <Unavailable className="flex h-72 flex-col justify-center gap-1 text-center">
            SLA compliance metrics and trends are not available from the API.
          </Unavailable>
        </Panel>
        <Panel
          title="Recent platform activity"
          action={
            <Link
              to="/super-admin/audit-logs"
              className="text-sm font-semibold underline underline-offset-4"
            >
              Audit logs
            </Link>
          }
        >
          <Unavailable>A live platform activity feed is not available.</Unavailable>
        </Panel>
      </div>
    </div>
  );
}
