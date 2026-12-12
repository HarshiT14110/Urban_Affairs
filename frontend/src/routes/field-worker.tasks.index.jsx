import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { TaskList } from "@/components/fieldworker/FieldWorkerUI";
import { WorkerFeedback, WorkerPageNav } from "@/components/fieldworker/FieldWorkerLive";
import { assignmentQueue, useWorkerPage, workerPageSearch } from "@/lib/fieldWorkerApi";
export const Route = createFileRoute("/field-worker/tasks/")({
  validateSearch: workerPageSearch,
  head: () => ({
    meta: [
      { title: "Assigned Tasks — Field Worker · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AssignedTasks,
});

function AssignedTasks() {
  const { page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useWorkerPage(assignmentQueue, page);
  return (
    <>
      <PortalHeading eyebrow="Field Worker" title="Assigned Tasks">
        Open an assignment to respond, record progress or submit evidence.
      </PortalHeading>
      <Panel
        title={query.isSuccess ? `Active assignments (${query.data.count})` : "Active assignments"}
      >
        <WorkerFeedback query={query} label="assignments" />
        {query.isSuccess && <TaskList tasks={query.data.results} />}
      </Panel>
      <WorkerPageNav
        page={page}
        next={query.isSuccess && query.data.next}
        onPage={(next) => void navigate({ search: { page: next } })}
      />
    </>
  );
}
