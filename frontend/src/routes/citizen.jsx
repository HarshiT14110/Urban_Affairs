import { createFileRoute } from "@tanstack/react-router";
import { CitizenLayout } from "@/components/portal/CitizenLayout";

// Parent layout for every /citizen/... page (sidebar, header, demo guard).
export const Route = createFileRoute("/citizen")({
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: CitizenLayout,
});
