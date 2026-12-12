import { createFileRoute } from "@tanstack/react-router";
import { StaffProfile } from "@/components/staff/StaffViews";

export const Route = createFileRoute("/department-admin/profile")({
  head: () => ({ meta: [{ title: "Profile — Department Admin · Urban Affairs" }] }),
  component: () => <StaffProfile eyebrow="Department Admin" />,
});
