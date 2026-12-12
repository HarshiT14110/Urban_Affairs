import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { BarList, StatGrid } from "@/components/staff/StaffUI";
import { SelectField, TrendChart } from "@/components/superadmin/SuperAdminUI";
import {
  ConfigFeedback,
  jurisdictionName,
  recordOptions,
  useAdminRecords,
} from "@/components/superadmin/AdminConfiguration";
import { DateFilters, ReportTable } from "@/components/superadmin/ReportControls";
import { useAdminReport } from "@/lib/useAdminReport";

export const Route = createFileRoute("/super-admin/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Analytics,
});

function Analytics() {
  const [filters, setFilters] = useState({ start: "", end: "", jurisdiction: "all" });
  const change = (patch) => setFilters((current) => ({ ...current, ...patch }));
  const regions = useAdminRecords("regions");
  const jurisdictions = useAdminRecords("jurisdictions");
  const report = useAdminReport("analytics", filters);
  return (
    <>
      <PortalHeading eyebrow="Administrator" title="Analytics and Reports">
        Filter by submission date (inclusive) and current handling jurisdiction. Transfers count
        under the receiving authority.
      </PortalHeading>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <DateFilters filters={filters} change={change} />
        <SelectField
          id="jurisdiction"
          label="Current jurisdiction"
          value={filters.jurisdiction}
          onChange={(jurisdiction) => change({ jurisdiction })}
          allLabel="All jurisdictions"
          options={recordOptions(jurisdictions.data ?? [], (row) =>
            jurisdictionName(regions.data ?? [], row),
          )}
        />
      </div>
      <ConfigFeedback queries={[regions, jurisdictions]} label="jurisdictions" />
      <ConfigFeedback queries={[report]} label="analytics" />
      {report.isSuccess &&
        (report.data.total === 0 ? (
          <Panel>
            <p className="p-5 text-muted-foreground">No grievances match these filters.</p>
          </Panel>
        ) : (
          <Results data={report.data} />
        ))}
    </>
  );
}

function Results({ data }) {
  const { workflow } = data;
  return (
    <div className="space-y-6">
      <StatGrid
        stats={[
          { label: "Received", value: data.total },
          { label: "Closed", value: data.closed, accent: "border-sage" },
          { label: "Intake rejected", value: data.rejected, accent: "border-rose" },
          { label: "Active", value: data.active, accent: "border-periwinkle" },
          { label: "Ever reopened", value: data.ever_reopened, accent: "border-chartreuse" },
          { label: "SLA recorded", value: data.with_deadlines },
          { label: "Past due", value: data.past_resolution_deadline, accent: "border-rose" },
        ]}
      />
      <p className="text-sm text-muted-foreground">
        Active excludes closed and intake-rejected cases. Ever reopened counts each grievance once
        after a Citizen rejection. SLA recorded counts cases with a deadline snapshot. Past due
        counts active cases past their recorded resolution deadline at{" "}
        {new Date(data.as_of).toUTCString()}.
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="By submission month">
          <TrendChart
            data={data.monthly}
            xKey="month"
            lines={[
              { key: "received", name: "Received", color: "var(--charcoal)" },
              { key: "closed", name: "Now closed", color: "var(--sage)" },
            ]}
          />
          <p className="px-5 pb-4 text-sm text-muted-foreground">
            Only months with submissions are shown. Closed cases are grouped by submission month.
          </p>
        </Panel>
        <Panel title="Current status">
          <div className="p-5">
            <BarList rows={data.statuses} color="bg-periwinkle" />
          </div>
        </Panel>
      </div>
      <Panel title="Current handling departments">
        <ReportTable headers={["Jurisdiction code", "Department", "Total", "Closed", "Past due"]}>
          {data.departments.map((row) => (
            <tr key={JSON.stringify([row.authority, row.code])}>
              <td>{row.authority}</td>
              <td className="font-semibold">
                {row.code ? row.name + " (" + row.code + ")" : "Unassigned"}
              </td>
              <td>{row.total}</td>
              <td>{row.closed}</td>
              <td>{row.past_due}</td>
            </tr>
          ))}
        </ReportTable>
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Current jurisdictions">
          <div className="p-5">
            <BarList
              color="bg-rose"
              rows={data.jurisdictions.map((row) => ({
                label: row.code + " · " + row.name,
                value: row.value,
              }))}
            />
          </div>
        </Panel>
        <Panel title="Assignment and verification history">
          <div className="p-5">
            <BarList
              rows={[
                { label: "Attempts", value: workflow.attempts },
                { label: "Still open", value: workflow.open_attempts },
                { label: "Completions", value: workflow.submissions },
                { label: "Corrections", value: workflow.corrections },
                { label: "Approvals", value: workflow.approvals },
              ]}
            />
            <p className="mt-4 text-sm text-muted-foreground">
              All attempts for the selected grievances, including replacements. Open attempts have
              no end time. Completions count submissions. Corrections and approvals count Officer
              decisions.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
