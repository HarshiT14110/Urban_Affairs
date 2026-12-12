import { createFileRoute } from "@tanstack/react-router";
import { OfficerLayout } from "@/components/staff/StaffLayouts";

// Parent layout for every /officer/... page
export const Route = createFileRoute("/officer")({
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: OfficerLayout,
});
