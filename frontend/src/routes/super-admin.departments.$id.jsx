import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { DepartmentDialog } from "@/components/superadmin/DepartmentForm";
import { ActiveBadge } from "@/components/superadmin/SuperAdminUI";
import {
  byId,
  ConfigFeedback,
  jurisdictionName,
  primaryAction,
  recordOptions,
  useAdminRecords,
} from "@/components/superadmin/AdminConfiguration";

export const Route = createFileRoute("/super-admin/departments/$id")({
  head: () => ({
    meta: [
      { title: "Department — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DepartmentDetail,
});

function DepartmentDetail() {
  const { id } = Route.useParams();
  const department = useAdminRecords("departments", { id });
  const regions = useAdminRecords("regions");
  const jurisdictions = useAdminRecords("jurisdictions");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const scopeTitle = (scope) =>
    jurisdictionName(regions.data ?? [], byId(jurisdictions.data ?? [], scope));
  const scopeOptions = recordOptions(jurisdictions.data ?? [], (row) => scopeTitle(row.id));
  const record = department.data;
  return (
    <>
      <Link
        to="/super-admin/departments"
        className="text-sm text-muted-foreground hover:text-charcoal"
      >
        ← Departments
      </Link>
      <ConfigFeedback queries={[department, regions, jurisdictions]} label="department details" />
      {department.isSuccess && regions.isSuccess && jurisdictions.isSuccess && (
        <>
          <PortalHeading
            eyebrow={`Administrator · ${record.code}`}
            title={record.name}
            actions={
              <button
                type="button"
                className={primaryAction}
                disabled={record.jurisdiction === null && !scopeOptions.length}
                onClick={() => {
                  setMessage("");
                  setEditing(true);
                }}
              >
                Edit department
              </button>
            }
          >
            {scopeTitle(record.jurisdiction)}
          </PortalHeading>
          <Panel title="Department details">
            <div className="space-y-3 p-5 text-sm">
              <ActiveBadge active={record.is_active} />
              <p>{record.description || "No description provided."}</p>
              <p>
                Configure the areas and categories served by this department in{" "}
                <Link
                  to="/super-admin/sla-settings"
                  className="font-semibold underline underline-offset-4"
                >
                  Routing rules
                </Link>
                .
              </p>
            </div>
          </Panel>
          {message && (
            <p role="status" className="mt-4 text-sm">
              {message}
            </p>
          )}
          {editing && (
            <DepartmentDialog
              existing={record}
              scopeOptions={scopeOptions}
              onClose={() => setEditing(false)}
              onSaved={(text) => {
                setMessage(text);
                setEditing(false);
              }}
            />
          )}
        </>
      )}
    </>
  );
}
