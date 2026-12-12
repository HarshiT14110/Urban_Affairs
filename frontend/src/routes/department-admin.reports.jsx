import { createFileRoute } from "@tanstack/react-router";
import { ReportsView } from "@/components/staff/StaffViews";

export const Route = createFileRoute("/department-admin/reports")({
  head: () => ({ meta: [{ title: "Reports — Department Admin · Urban Affairs" }] }),
  component: () => <ReportsView eyebrow="Department Admin" />,
});
