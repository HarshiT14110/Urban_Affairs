import { createFileRoute } from "@tanstack/react-router";
import { StaffGrievanceDetail } from "@/components/staff/StaffGrievanceDetail";

export const Route = createFileRoute("/department-admin/grievances/$id")({
  head: ({ params }) => ({ meta: [{ title: `${params.id} — Department Admin · Urban Affairs` }] }),
  component: DetailPage,
});

function DetailPage() {
  const { id } = Route.useParams();
  return (
    <StaffGrievanceDetail id={id} backTo="/department-admin/grievances" backLabel="Grievances" />
  );
}
