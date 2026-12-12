import { createFileRoute } from "@tanstack/react-router";
import { FieldWorkerLayout } from "@/components/fieldworker/FieldWorkerUI";

// Parent layout for every /field-worker/... page
export const Route = createFileRoute("/field-worker")({
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: FieldWorkerLayout,
});
