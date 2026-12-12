import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { useAuth } from "@/auth/AuthContext";
import { StatGrid } from "@/components/staff/StaffUI";
import { TaskList } from "@/components/fieldworker/FieldWorkerUI";
import { WorkerFeedback, WorkerInbox } from "@/components/fieldworker/FieldWorkerLive";
import { assignmentQueue, useWorkerPage } from "@/lib/fieldWorkerApi";
export const Route = createFileRoute("/field-worker/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Field Worker · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FieldWorkerDashboard,
});

function FieldWorkerDashboard() {
  const { user } = useAuth();
  const assignments = useWorkerPage(assignmentQueue);
  const notifications = useWorkerPage("notifications/");
  const page = assignments.isSuccess ? assignments.data : null;
  const count = (status) =>
    page && page.results.length === page.count
      ? page.results.filter((task) => task.status === status).length
      : "—";

  return (
    <div className="space-y-8">
      <PortalHeading eyebrow="Field Worker" title="Dashboard">
        Welcome, {user.first_name || user.email}.
      </PortalHeading>
      <StatGrid
        stats={[
          { label: "Active assignments", value: page?.count ?? "—" },
          { label: "New assignments", value: count("offered"), accent: "border-periwinkle" },
          { label: "Accepted", value: count("accepted"), accent: "border-sage" },
          { label: "In progress", value: count("in_progress"), accent: "border-rose" },
        ]}
      />
      <Panel
        title="Assigned work"
        action={
          <Link to="/field-worker/tasks" className="underline">
            View tasks
          </Link>
        }
      >
        <WorkerFeedback query={assignments} label="assigned work" />
        {page && <TaskList tasks={page.results} />}
      </Panel>
      <Panel
        title="Notifications"
        action={
          <Link to="/field-worker/notifications" className="underline">
            View notifications
          </Link>
        }
      >
        <WorkerInbox query={notifications} compact />
      </Panel>
    </div>
  );
}
