import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import {
  OperationMessage,
  ScopeFields,
  useOperatingScope,
} from "@/components/superadmin/AdminOperations";
import { SearchField } from "@/components/superadmin/SuperAdminUI";
import { formatDateTime } from "@/data/citizenPortal";
import { reviewQueues, useAdminOperation, useAdminWrite } from "@/lib/adminOperations";
import { statusLabel } from "@/lib/officerApi";

export const Route = createFileRoute("/super-admin/grievances")({
  validateSearch: ({ queue, page }) => ({
    queue: Object.hasOwn(reviewQueues, queue) ? queue : "all",
    page: Number.isSafeInteger(Number(page)) && Number(page) > 0 ? Number(page) : 1,
  }),
  head: () => ({
    meta: [
      { title: "Grievance Monitoring — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: GrievanceMonitoring,
});

function GrievanceMonitoring() {
  const { queue, page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const scope = useOperatingScope();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const query = useAdminOperation(`${reviewQueues[queue][1]}?page=${page}`, "page");
  const results = query.isSuccess ? query.data.results : [];
  const term = search.trim().toLowerCase();
  const rows = results.filter((row) =>
    `${row.reference} ${row.title}`.toLowerCase().includes(term),
  );
  const row = results.find((item) => item.reference === selected);

  return (
    <>
      <PortalHeading eyebrow="Administrator" title="Grievance Monitoring">
        Monitor grievances and review routing exceptions across operating jurisdictions.
      </PortalHeading>
      <div className="mb-5 grid items-end gap-4 sm:grid-cols-2">
        <TextField
          id="monitoring-queue"
          label="Review queue"
          as="select"
          value={queue}
          onChange={(event) => {
            setSelected("");
            setSearch("");
            void navigate({ search: { queue: event.target.value, page: 1 } });
          }}
        >
          {Object.entries(reviewQueues).map(([key, [name]]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </TextField>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Filter this page by reference or title"
        />
      </div>
      <Panel
        title={
          query.isSuccess
            ? `${reviewQueues[queue][0]} (${query.data.count})`
            : reviewQueues[queue][0]
        }
      >
        <QueryFeedback
          query={query}
          loading="Loading grievances…"
          failure="Could not load grievances."
        />
        {query.isSuccess &&
          (rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[54rem] text-left text-sm">
                <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    {[
                      "Grievance",
                      "Handling department",
                      "Handling jurisdiction",
                      "Priority",
                      "Status",
                      "SLA",
                      "Action",
                    ].map((label) => (
                      <th key={label} scope="col" className="px-4 py-3">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((item) => (
                    <tr
                      key={item.reference}
                      className={selected === item.reference ? "bg-sage/20" : ""}
                    >
                      <td className="px-4 py-3">
                        <span className="block break-all text-xs text-muted-foreground">
                          {item.reference}
                        </span>
                        {item.title}
                      </td>
                      <td className="px-4 py-3">
                        {scope.departmentLabel(item.handling_department ?? item.department)}
                      </td>
                      <td className="px-4 py-3">
                        {scope.areaLabel(item.handling_jurisdiction ?? item.jurisdiction)}
                      </td>
                      <td className="px-4 py-3">{item.priority || "Unspecified"}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={statusLabel(item.status)} />
                      </td>
                      <td className="px-4 py-3">
                        {item.sla
                          ? "Deadlines recorded"
                          : item.sla_review_required
                            ? "Review required"
                            : "Unavailable"}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          className="whitespace-nowrap font-semibold underline"
                          type="button"
                          onClick={() => setSelected(item.reference)}
                        >
                          View details <span className="sr-only">for {item.title}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">
              {term
                ? "No grievances match this filter on this page."
                : "No grievances in this queue."}
            </p>
          ))}
      </Panel>
      {(page > 1 || query.data?.next) && (
        <nav className="mt-4 flex items-center gap-4" aria-label="Grievance pages">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => {
              setSelected("");
              void navigate({ search: { queue, page: page - 1 } });
            }}
          >
            Previous
          </Button>
          <span>Page {page}</span>
          <Button
            variant="secondary"
            disabled={!query.data?.next}
            onClick={() => {
              setSelected("");
              void navigate({ search: { queue, page: page + 1 } });
            }}
          >
            Next
          </Button>
        </nav>
      )}
      {selected && (
        <CaseDetails
          key={selected}
          reference={selected}
          queue={queue}
          row={row}
          scope={scope}
          close={() => setSelected("")}
        />
      )}
    </>
  );
}

const routingReasons = {
  ambiguous_mapping: "More than one eligible routing rule matched.",
  no_eligible_mapping:
    "No eligible routing rule matched. Review the jurisdiction, category, service area, and active department configuration.",
};

function CaseDetails({ reference, queue, row, scope, close }) {
  const path = `grievances/${encodeURIComponent(reference)}/`;
  const adminPath = `admin/${path}`;
  const grievance = useAdminOperation(path, "record");
  const history = useAdminOperation(path + "history/");
  const write = useAdminWrite();
  const [notice, setNotice] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [department, setDepartment] = useState("");
  const [reason, setReason] = useState("");
  const item = grievance.isSuccess ? grievance.data : null;
  const canRetry = item?.status === "routing_unresolved";
  const canTransfer =
    item?.status === "reopened" && queue === "reopened" && Boolean(row?.expected_resolution);
  const chosenDepartment = scope
    .eligibleDepartments(jurisdiction)
    .find(
      (record) =>
        record.id === Number(department) &&
        record.id !== (item?.handling_department ?? item?.department),
    );
  const latestFailure = history.isSuccess
    ? history.data.findLast((event) => event.kind === "routing_unresolved")
    : null;
  const refresh = async () => {
    await write.refresh();
    write.reset();
  };
  const conflict = write.isError && [404, 409].includes(write.error.status);

  async function retryRouting() {
    setNotice("");
    const saved = await write.send(adminPath + "retry-routing/");
    if (saved)
      setNotice(
        saved.data.status === "routing_unresolved"
          ? "Routing retried. This grievance still needs routing review."
          : "Routing completed. The case has moved to Officer intake.",
      );
  }

  async function transfer(event) {
    event.preventDefault();
    if (!canTransfer || !chosenDepartment || !reason.trim() || conflict) return;
    setNotice("");
    const saved = await write.send(adminPath + "routing-transfers/", {
      expected_resolution: row.expected_resolution,
      expected_transfer: row.expected_transfer ?? null,
      target_jurisdiction: Number(jurisdiction),
      target_department: chosenDepartment.id,
      reason: reason.trim(),
    });
    if (saved) {
      setReason("");
      setDepartment("");
      setJurisdiction("");
      setNotice("Transfer authorized. The original routing and SLA history remain on record.");
    }
  }

  return (
    <Panel
      className="mt-6"
      title={item?.title ?? "Grievance details"}
      action={
        <button type="button" onClick={close} className="text-sm underline">
          Close details
        </button>
      }
    >
      <QueryFeedback
        query={grievance}
        loading="Loading grievance details…"
        failure="Could not load this grievance."
      />
      <div className="space-y-5 p-5">
        <OperationMessage write={write} notice={notice} onRefresh={refresh} />
        {item && (
          <>
            <p className="break-all font-mono text-sm">{reference}</p>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="eyebrow">Status</dt>
                <dd>{statusLabel(item.status)}</dd>
              </div>
              <div>
                <dt className="eyebrow">Category and service area</dt>
                <dd>
                  Category #{item.category} · Service area #{item.location?.service_area ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="eyebrow">Original jurisdiction and department</dt>
                <dd>
                  {scope.areaLabel(item.jurisdiction)} · {scope.departmentLabel(item.department)}
                </dd>
              </div>
              <div>
                <dt className="eyebrow">Current handling scope</dt>
                <dd>
                  {scope.areaLabel(item.handling_jurisdiction ?? item.jurisdiction)} ·{" "}
                  {scope.departmentLabel(item.handling_department ?? item.department)}
                </dd>
              </div>
              {item.sla && (
                <>
                  <div>
                    <dt className="eyebrow">Recorded response deadline</dt>
                    <dd>{formatDateTime(item.sla.response_due_at)}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Recorded resolution deadline</dt>
                    <dd>{formatDateTime(item.sla.resolution_due_at)}</dd>
                  </div>
                </>
              )}
            </dl>
            {canRetry && (
              <section className="space-y-3 border-t border-border pt-4">
                <h3 className="font-semibold">Routing recovery</h3>
                {history.isSuccess && (
                  <p className="text-sm">
                    {routingReasons[latestFailure?.details?.reason] ??
                      "No routing failure reason was recorded."}
                  </p>
                )}
                <Button disabled={write.isPending || conflict} onClick={retryRouting}>
                  Retry routing
                </Button>
                <Link to="/super-admin/sla-settings" className="ml-4 text-sm underline">
                  Routing rules
                </Link>
              </section>
            )}
            {canTransfer && (
              <form className="space-y-3 border-t border-border pt-4" onSubmit={transfer}>
                <h3 className="font-semibold">Authorize transfer</h3>
                <p className="text-sm text-muted-foreground">
                  This reopened grievance has an inactive handling scope. Choose its new active
                  scope.
                </p>
                <ScopeFields
                  scope={scope}
                  prefix="transfer"
                  jurisdiction={jurisdiction}
                  setJurisdiction={setJurisdiction}
                  department={department}
                  setDepartment={setDepartment}
                />
                <TextField
                  id="transfer-reason"
                  label="Transfer reason"
                  as="textarea"
                  required
                  maxLength={1000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                <Button
                  type="submit"
                  disabled={!chosenDepartment || !reason.trim() || write.isPending || conflict}
                >
                  Authorize transfer
                </Button>
              </form>
            )}
            <section className="space-y-3 border-t border-border pt-4">
              <h3 className="font-semibold">Case history</h3>
              <QueryFeedback
                query={history}
                loading="Loading case history…"
                failure="Could not load case history."
              />
              {history.isSuccess &&
                (history.data.length ? (
                  <ul className="divide-y divide-border text-sm">
                    {history.data.map((event, index) => (
                      <li className="py-2" key={`${event.created_at}-${index}`}>
                        <p className="font-semibold">
                          {event.kind.replaceAll("_", " ")} · {formatDateTime(event.created_at)}
                        </p>
                        <p>{event.routing_transfer?.reason ?? event.message}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No case history is available.</p>
                ))}
            </section>
          </>
        )}
      </div>
    </Panel>
  );
}
