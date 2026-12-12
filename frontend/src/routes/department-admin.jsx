import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/components/staff/StaffLayouts";

// Parent layout for every /department-admin/... page
export const Route = createFileRoute("/department-admin")({
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: AdminLayout,
});
