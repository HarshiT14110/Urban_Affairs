import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PortalHeading } from "@/components/portal/PortalUI";
import { DepartmentDialog } from "@/components/superadmin/DepartmentForm";
import {
  byId,
  codeColumn,
  ConfigFeedback,
  ConfigPanel,
  jurisdictionName,
  JurisdictionPicker,
  primaryAction,
  recordOptions,
  statusColumn,
  useAdminRecords,
} from "@/components/superadmin/AdminConfiguration";

export const Route = createFileRoute("/super-admin/departments/")({
  head: () => ({
    meta: [
      { title: "Departments — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DepartmentsPage,
});

function DepartmentsPage() {
  const [scope, setScope] = useState("");
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  const regions = useAdminRecords("regions");
  const jurisdictions = useAdminRecords("jurisdictions");
  const departments = useAdminRecords("departments", { scope });
  const scopeTitle = (id) =>
    jurisdictionName(regions.data ?? [], byId(jurisdictions.data ?? [], id));
  const scopeOptions = recordOptions(jurisdictions.data ?? [], (row) => scopeTitle(row.id));

  return (
    <>
      <PortalHeading
        eyebrow="Administrator"
        title="Departments"
        actions={
          <button
            type="button"
            className={primaryAction}
            disabled={!regions.isSuccess || !jurisdictions.isSuccess || !scopeOptions.length}
            onClick={() => {
              setMessage("");
              setCreating(true);
            }}
          >
            Create department
          </button>
        }
      >
        Manage departments by operating jurisdiction.
      </PortalHeading>
      <ConfigFeedback queries={[regions, jurisdictions, departments]} label="departments" />
      {regions.isSuccess && jurisdictions.isSuccess && departments.isSuccess && (
        <>
          <JurisdictionPicker
            value={scope}
            onChange={setScope}
            options={scopeOptions}
            placeholder="All jurisdictions"
          />
          {!scopeOptions.length && (
            <p className="mb-4 text-sm text-muted-foreground">
              Create an operating jurisdiction in Platform Settings first.
            </p>
          )}
          {message && (
            <p role="status" className="mb-4 text-sm">
              {message}
            </p>
          )}
          <ConfigPanel
            title="Departments"
            rows={departments.data}
            canCreate={false}
            canEdit={false}
            columns={[
              [
                "Department",
                (row) => (
                  <Link
                    to="/super-admin/departments/$id"
                    params={{ id: String(row.id) }}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {row.name}
                  </Link>
                ),
              ],
              codeColumn,
              ["Region and authority", (row) => scopeTitle(row.jurisdiction)],
              statusColumn,
            ]}
          />
        </>
      )}
      {creating && (
        <DepartmentDialog
          existing={null}
          scope={scope}
          scopeOptions={scopeOptions}
          onClose={() => setCreating(false)}
          onSaved={(text) => {
            setMessage(text);
            setCreating(false);
          }}
        />
      )}
    </>
  );
}
