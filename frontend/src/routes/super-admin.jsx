import { createFileRoute } from "@tanstack/react-router";
import { SuperAdminLayout } from "@/components/superadmin/SuperAdminUI";

// Parent layout for every /super-admin/... page
export const Route = createFileRoute("/super-admin")({
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: SuperAdminLayout,
});
