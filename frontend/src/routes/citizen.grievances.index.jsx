import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { GrievanceTable, Panel, PortalHeading } from "@/components/portal/PortalUI";
import { grievanceRow, useCitizenQuery, useGrievanceCategories } from "@/lib/citizenApi";

export const Route = createFileRoute("/citizen/grievances/")({
  validateSearch: (search) => {
    const page = Number(search.page);
    return { page: Number.isSafeInteger(page) && page > 0 ? page : 1 };
  },
  head: () => ({ meta: [{ title: "My Grievances — Citizen portal · Urban Affairs" }] }),
  component: MyGrievancesPage,
});

function MyGrievancesPage() {
  const { page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useCitizenQuery(`grievances/?page=${page}`, { page: true });
  const categories = useGrievanceCategories(query.data?.results ?? []);
  const go = (page) => navigate({ search: { page } });

  return (
    <>
      <PortalHeading
        eyebrow="Citizen portal"
        title="My Grievances"
        actions={<Button to="/citizen/report">Report an Issue</Button>}
      >
        Every grievance you've reported, with its current status. Newest grievances appear first.
      </PortalHeading>

      {query.isSuccess && (
        <p className="mb-3 text-sm text-muted-foreground">
          {query.data.count} {query.data.count === 1 ? "grievance" : "grievances"}
        </p>
      )}
      <Panel>
        <QueryFeedback
          query={query}
          loading="Loading your grievances…"
          failure="Could not load your grievances."
        />
        {query.isSuccess && (
          <GrievanceTable
            grievances={query.data.results.map((row) => grievanceRow(row, categories))}
            empty="You haven’t submitted a grievance yet."
          />
        )}
      </Panel>
      {(page > 1 || query.data?.next) && (
        <nav aria-label="Grievance pages" className="mt-5 flex items-center gap-4">
          <Button variant="secondary" disabled={page === 1} onClick={() => go(page - 1)}>
            Previous
          </Button>
          <span>Page {page}</span>
          <Button variant="secondary" disabled={!query.data?.next} onClick={() => go(page + 1)}>
            Next
          </Button>
        </nav>
      )}
    </>
  );
}
