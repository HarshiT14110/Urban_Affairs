import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
export const Route = createFileRoute("/field-worker/history")({
  head: () => ({
    meta: [
      { title: "History — Field Worker · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FieldWorkerHistory,
});

function FieldWorkerHistory() {
  return (
    <>
      <PortalHeading eyebrow="Field Worker" title="Work History" />
      <Panel title="Past assignments">
        <p className="p-5 text-sm text-muted-foreground">
          Past assignments are unavailable in the Field Worker portal. Your Officer can review the
          retained assignment history.
        </p>
        <Link className="mx-5 mb-5 inline-block underline" to="/field-worker/tasks">
          Back to assigned tasks
        </Link>
      </Panel>
    </>
  );
}
