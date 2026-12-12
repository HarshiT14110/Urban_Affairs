import { createFileRoute } from "@tanstack/react-router";
import { StaffNotifications } from "@/components/staff/StaffViews";

export const Route = createFileRoute("/department-admin/notifications")({
  head: () => ({ meta: [{ title: "Notifications — Department Admin · Urban Affairs" }] }),
  component: () => (
    <StaffNotifications eyebrow="Department Admin" detailTo="/department-admin/grievances/$id" />
  ),
});
