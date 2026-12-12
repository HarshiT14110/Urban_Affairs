import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { useStaffPortal } from "@/components/staff/StaffPortalContext";
import {
  GrievanceFilters,
  StaffGrievanceTable,
  filterGrievances,
  tabCounts,
  validateStaffSearch,
} from "@/components/staff/StaffUI";
import { STAFF_STATUS_TABS } from "@/data/staffPortal";

const TABS = STAFF_STATUS_TABS;

export const Route = createFileRoute("/department-admin/grievances/")({
  validateSearch: validateStaffSearch,
  head: () => ({ meta: [{ title: "Grievances — Department Admin · Urban Affairs" }] }),
  component: GrievanceListPage,
});

function GrievanceListPage() {
  const { grievances } = useStaffPortal();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  const setFilter = (change) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...change }), replace: true });
  const results = filterGrievances(grievances, filters);

  return (
    <>
      <PortalHeading eyebrow="Department Admin" title="Grievances">
        Every grievance in the Pune West zone. Filters are kept in the address bar so views can be
        shared.
      </PortalHeading>
      <GrievanceFilters
        filters={filters}
        setFilter={setFilter}
        tabs={TABS}
        counts={tabCounts(grievances, TABS)}
      />
      <p className="mb-3 text-sm text-muted-foreground">
        {results.length} {results.length === 1 ? "grievance" : "grievances"}
      </p>
      <Panel>
        <StaffGrievanceTable
          grievances={results}
          detailTo="/department-admin/grievances/$id"
          showSla={false}
        />
      </Panel>
    </>
  );
}
