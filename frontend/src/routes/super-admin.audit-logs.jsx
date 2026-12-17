import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { ConfigFeedback } from "@/components/superadmin/AdminConfiguration";
import { Pagination, SelectField } from "@/components/superadmin/SuperAdminUI";
import { DateFilters, ReportTable } from "@/components/superadmin/ReportControls";
import { useAdminReport } from "@/lib/useAdminReport";

export const Route = createFileRoute("/super-admin/audit-logs")({
  head: () => ({
    meta: [
      { title: "Audit Logs — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuditLogs,
});

const sources = [
  ["workflow", "Grievance workflow"],
  ["configuration", "Configuration changes"],
  ["membership_start", "Membership starts"],
  ["membership_end", "Membership ends"],
];
const words = (value) => value?.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

function AuditLogs() {
  const [filters, setFilters] = useState({
    source: "workflow",
    actor_role: "all",
    start: "",
    end: "",
    page: 1,
  });
  const change = (patch) => setFilters((current) => ({ ...current, page: 1, ...patch }));
  const report = useAdminReport("audit-logs", filters);
  const { source, page } = filters;
  return (
    <>
      <PortalHeading eyebrow="Administrator" title="Audit Logs">
        Recorded activity by source, newest first. Dates include both endpoints. User numbers
        identify recorded actors. Membership records identify the member only.
      </PortalHeading>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          id="source"
          label="Activity type"
          options={sources}
          value={source}
          onChange={(source) => change({ source, actor_role: "all" })}
        />
        {source === "workflow" && (
          <SelectField
            id="actor"
            label="Role at event"
            options={["citizen", "officer", "field_worker", "administrator"].map((role) => [
              role,
              words(role),
            ])}
            allLabel="All roles"
            value={filters.actor_role}
            onChange={(actor_role) => change({ actor_role })}
          />
        )}
        <DateFilters filters={filters} change={change} />
      </div>
      <Panel>
        <ConfigFeedback queries={[report]} label="audit records" />
        {report.isSuccess &&
          (report.data.count === 0 ? (
            <p className="px-5 py-10 text-center text-muted-foreground">
              No activity matches these filters.
            </p>
          ) : (
            <>
              <ReportTable headers={["When (UTC)", "Actor", "Activity", "Record", "Details"]}>
                {report.data.results.map((row) => (
                  <Entry key={source + row.id} row={row} source={source} />
                ))}
              </ReportTable>
              <Pagination
                page={page}
                total={report.data.count}
                onPage={(page) => change({ page })}
              />
            </>
          ))}
      </Panel>
    </>
  );
}

function Entry({ source, row }) {
  const timestamp =
    source === "membership_start"
      ? row.started_at
      : source === "membership_end"
        ? row.ended_at
        : row.created_at;
  return (
    <tr className="align-top">
      <td className="whitespace-nowrap">
        <time dateTime={timestamp} title={timestamp}>
          {timestamp.replace("T", " ").replace("Z", "")}
        </time>
      </td>
      <td>
        {row.actor_name ||
          (row.actor_id ? (words(row.actor_role) || "User") + " #" + row.actor_id : "Not recorded")}
      </td>
      <td>{words(row.kind ?? source)}</td>
      <td className="font-semibold">
        {source === "workflow" ? (
          <>
            Event #{row.id}
            <p className="break-all font-normal">{row.grievance}</p>
          </>
        ) : source === "configuration" ? (
          <>
            Event #{row.id}
            <p>
              {row.object_type} #{row.object_id}
            </p>
          </>
        ) : (
          <>
            Period #{row.id} · Membership #{row.membership_id}
          </>
        )}
      </td>
      <td className="min-w-52 break-words">
        {source === "workflow" ? (
          <>
            {row.from_status && row.from_status !== row.to_status && words(row.from_status) + " → "}
            {words(row.to_status)}
            {row.department_id && <p>Department #{row.department_id}</p>}
            {["assignment", "verification", "resolution", "transfer"].map(
              (key) =>
                row[key] && (
                  <p className="break-all" key={key}>
                    {words(key)} · {row[key]}
                  </p>
                ),
            )}
            {row.rejection_reason && (
              <details>
                <summary className="cursor-pointer font-semibold">
                  Restricted intake explanation
                </summary>
                {row.rejection_reason}
              </details>
            )}
          </>
        ) : source === "configuration" ? (
          "Configuration record"
        ) : (
          <>
            {row.user_name || `Member #${row.user_id}`} · Department #{row.department_id}
          </>
        )}
      </td>
    </tr>
  );
}
