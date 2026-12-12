import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { WorkerInbox, WorkerPageNav } from "@/components/fieldworker/FieldWorkerLive";
import { useWorkerPage, workerPageSearch } from "@/lib/fieldWorkerApi";
export const Route = createFileRoute("/field-worker/notifications")({
  validateSearch: workerPageSearch,
  head: () => ({
    meta: [
      { title: "Notifications — Field Worker · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Notifications,
});

function Notifications() {
  const { page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useWorkerPage("notifications/", page);
  return (
    <>
      <PortalHeading eyebrow="Field Worker" title="Notifications">
        Updates about your current assignments.
      </PortalHeading>
      <Panel>
        <WorkerInbox query={query} />
      </Panel>
      <WorkerPageNav
        page={page}
        next={query.isSuccess && query.data.next}
        onPage={(next) => void navigate({ search: { page: next } })}
      />
    </>
  );
}
