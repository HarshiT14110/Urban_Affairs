import { createFileRoute } from "@tanstack/react-router";
import { PortalHeading } from "@/components/portal/PortalUI";
import { OfficerQueue } from "@/components/staff/OfficerOperationsUI";
import { intakePath, pageSearch, useOfficerPage } from "@/lib/officerApi";

function validateSearch(search) {
  return { ...pageSearch(search), queue: search.queue === "intake" ? "intake" : "all" };
}

export const Route = createFileRoute("/officer/grievances/")({
  validateSearch,
  head: () => ({ meta: [{ title: "Assigned Grievances — Department Officer · Urban Affairs" }] }),
  component: GrievanceListPage,
});

function GrievanceListPage() {
  const { page, queue } = Route.useSearch();
  const navigate = Route.useNavigate();
  const intake = queue === "intake";
  const query = useOfficerPage(intake ? intakePath : "grievances/", page);
  return (
    <>
      <PortalHeading eyebrow="Department Officer" title="Assigned Grievances">
        Review intake and follow grievances in your active department and jurisdiction.
      </PortalHeading>
      <div className="mb-5 flex flex-wrap gap-3" aria-label="Grievance queues">
        {[
          ["all", "All accessible"],
          ["intake", "Awaiting intake"],
        ].map(([value, title]) => (
          <button
            key={value}
            type="button"
            aria-pressed={queue === value}
            className={`rounded-sm border border-charcoal px-4 py-2 text-sm font-semibold ${queue === value ? "bg-charcoal text-ivory" : ""}`}
            onClick={() => navigate({ search: { queue: value, page: 1 } })}
          >
            {title}
          </button>
        ))}
      </div>
      <OfficerQueue
        query={query}
        label={intake ? "the intake queue" : "grievances"}
        page={page}
        onPage={(next) => navigate({ search: { queue, page: next } })}
        empty={
          intake ? "No grievances awaiting intake." : "No grievances are available in your scope."
        }
      />
    </>
  );
}
