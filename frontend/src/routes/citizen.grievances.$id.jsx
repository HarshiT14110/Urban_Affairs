import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { StatusBadge } from "@/components/issues/StatusBadge";
import {
  DuplicateReview,
  PrivateAttachment,
  QueryFeedback,
} from "@/components/portal/CitizenApiUI";
import { Panel } from "@/components/portal/PortalUI";
import { WorkflowTimeline } from "@/components/portal/WorkflowTimeline";
import { CitizenResolutionEvidence, ResolutionReview } from "@/components/portal/ResolutionReview";
import { formatDateTime } from "@/data/citizenPortal";
import {
  grievancePath,
  grievanceRow,
  useCitizenQuery,
  useGrievanceCategories,
} from "@/lib/citizenApi";

export const Route = createFileRoute("/citizen/grievances/$id")({
  head: ({ params }) => ({ meta: [{ title: `${params.id} — Citizen portal · Urban Affairs` }] }),
  component: GrievanceDetailPage,
});

function GrievanceDetailPage() {
  const { id } = Route.useParams();
  const report = useCitizenQuery(grievancePath(id));
  const row = report.data;
  const categories = useGrievanceCategories(row ? [row] : []);
  const history = useCitizenQuery(grievancePath(id, "history/"), {
    enabled: Boolean(row),
    all: true,
  });
  const evidence = useCitizenQuery(grievancePath(id, "evidence/"), {
    enabled: Boolean(row),
    all: true,
  });
  const resolution = useCitizenQuery(grievancePath(id, "resolution/"), { enabled: Boolean(row) });
  const jurisdictions = useCitizenQuery("geography/jurisdictions/", {
    enabled: Boolean(row),
    all: true,
  });
  const areas = useCitizenQuery(`service-areas/?jurisdiction=${row?.jurisdiction}`, {
    enabled: Boolean(row),
    all: true,
  });
  const departments = useCitizenQuery(`departments/?jurisdiction=${row?.jurisdiction}`, {
    enabled: Boolean(row?.department),
    all: true,
  });
  const answered = history.data?.some(
    ({ kind }) => kind === "duplicate_linked" || kind === "duplicate_declined",
  );

  if (report.error?.status === 404) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <p className="eyebrow text-muted-foreground">{id}</p>
        <h1 className="mt-3 text-4xl">Grievance not found</h1>
        <p className="mt-3 text-charcoal/75">
          There's no grievance with this reference in your account.
        </p>
        <Button to="/citizen/grievances" className="mt-8">
          Back to My Grievances
        </Button>
      </div>
    );
  }

  if (!report.isSuccess) {
    return (
      <QueryFeedback
        query={report}
        loading="Loading grievance…"
        failure="Could not load this grievance."
      />
    );
  }
  const g = grievanceRow(row, categories);
  const jurisdiction = jurisdictions.data?.find((entry) => entry.id === g.jurisdiction);
  const area = areas.data?.find((entry) => entry.id === g.location?.service_area);
  const department = departments.data?.find((entry) => entry.id === g.department);

  return (
    <div className="space-y-8">
      <div>
        <Link
          to="/citizen/grievances"
          className="text-sm text-muted-foreground hover:text-charcoal"
        >
          ← My Grievances
        </Link>
        <div className="mt-4 flex flex-col gap-3 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-sm text-muted-foreground">{g.id}</p>
            <h1 className="mt-1 text-3xl sm:text-4xl">{g.title}</h1>
          </div>
          <StatusBadge
            status={g.status}
            className="shrink-0 rounded-sm border border-border bg-card px-3 py-2"
          />
        </div>
      </div>

      {resolution.isError && resolution.error.status !== 404 && (
        <QueryFeedback query={resolution} failure="Could not check for a verified resolution." />
      )}
      {g.status === "Awaiting Citizen Verification" && resolution.isPending && (
        <QueryFeedback query={resolution} loading="Loading the verified resolution…" />
      )}
      {resolution.data?.actionable && (
        <ResolutionReview reference={id} resolution={resolution.data} />
      )}
      {g.status === "Rejected" && (
        <div className="border-l-4 border-destructive bg-rose/40 p-5">
          <p className="eyebrow">Submission rejected</p>
        </div>
      )}
      {g.status === "Reopened" && (
        <div className="border-l-4 border-charcoal bg-rose/40 p-5">
          <p className="eyebrow">Reopened</p>
        </div>
      )}
      {history.isSuccess && !answered && <DuplicateReview reference={id} />}

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-8">
          <Panel title="Grievance details">
            <div className="space-y-5 p-5">
              <p className="text-[1.02rem] leading-relaxed">{g.description}</p>
              <dl className="grid gap-x-6 gap-y-4 border-t border-border pt-5 sm:grid-cols-2">
                <Fact label="Category">{g.categoryLabel}</Fact>
                <Fact label="Submitted">{formatDateTime(g.submittedOn)}</Fact>
                <Fact label="Location">
                  {area?.name ?? (g.location ? `Service area ${g.location.service_area}` : "—")},{" "}
                  {jurisdiction?.name ?? `Jurisdiction ${g.jurisdiction}`}
                </Fact>
                <Fact label="Address">{g.location?.address || "—"}</Fact>
                <Fact label="Assigned department">
                  {department?.name ??
                    (g.department ? `Department ${g.department}` : "Awaiting routing")}
                </Fact>
                {g.location?.latitude != null && g.location?.longitude != null && (
                  <Fact label="Coordinates">
                    {g.location.latitude}, {g.location.longitude}
                  </Fact>
                )}
              </dl>
            </div>
          </Panel>
          <Panel title="Submitted evidence">
            <QueryFeedback
              query={evidence}
              loading="Loading submitted evidence…"
              failure="Could not load submitted evidence."
            />
            {evidence.isSuccess &&
              (evidence.data.length ? (
                <div className="grid gap-4 p-5 sm:grid-cols-2">
                  {evidence.data.map((item, index) => (
                    <PrivateAttachment
                      key={item.reference}
                      path={`/api/v1/grievance-evidence/${encodeURIComponent(item.reference)}/`}
                      mediaType={item.media_type}
                      label={
                        item.media_type === "application/pdf"
                          ? `Download PDF ${index + 1}`
                          : `View photo ${index + 1}`
                      }
                    />
                  ))}
                </div>
              ) : (
                <p className="p-5 text-muted-foreground">No evidence was submitted.</p>
              ))}
          </Panel>
          {resolution.data && !resolution.data.actionable && (
            <Panel title="Verified resolution">
              <div className="p-5">
                <CitizenResolutionEvidence reference={id} resolution={resolution.data} />
              </div>
            </Panel>
          )}
        </div>
        <Panel title="Tracking timeline" className="self-start">
          <div className="p-5">
            <QueryFeedback
              query={history}
              loading="Loading grievance history…"
              failure="Could not load the grievance history."
            />
            {history.isSuccess && <WorkflowTimeline events={history.data} />}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Fact({ label, children }) {
  return (
    <div>
      <dt className="eyebrow text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
