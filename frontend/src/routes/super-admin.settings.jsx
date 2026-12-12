import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import {
  activeField,
  byId,
  codeColumn,
  codeField,
  ConfigFeedback,
  ConfigPanel,
  inScope,
  jurisdictionName,
  JurisdictionPicker,
  labelColumn,
  nameField,
  recordOptions,
  statusColumn,
  useAdminRecords,
} from "@/components/superadmin/AdminConfiguration";

export const Route = createFileRoute("/super-admin/settings")({
  head: () => ({
    meta: [
      { title: "Platform Settings — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PlatformSettings,
});

const regionKinds = [
  ["state", "State"],
  ["union_territory", "Union Territory"],
];
const locationOptions = [
  ["area", "Service area"],
  ["address", "Service area and address"],
  ["coordinates", "Service area and coordinates"],
];

function PlatformSettings() {
  const regions = useAdminRecords("regions");
  const jurisdictions = useAdminRecords("jurisdictions");
  const categories = useAdminRecords("categories");
  const availability = useAdminRecords("category-availability");
  const [scope, setScope] = useState("");
  const regionRows = regions.data ?? [];
  const jurisdictionRows = jurisdictions.data ?? [];
  const categoryRows = categories.data ?? [];
  const scopeLabel = jurisdictionName(regionRows, byId(jurisdictionRows, scope));
  const scopeOptions = recordOptions(jurisdictionRows, (row) => jurisdictionName(regionRows, row));
  const national = categoryRows.filter((row) => row.jurisdiction === null);
  const allowed = scope ? [...national, ...inScope(categoryRows, scope)] : national;
  const categoryLabel = (id) => byId(categoryRows, id)?.name ?? `Category #${id}`;
  const kindLabel = (value) => regionKinds.find(([key]) => key === value)?.[1] ?? value;

  return (
    <>
      <PortalHeading eyebrow="Administrator" title="Platform Settings">
        Configure regions, operating authorities and the grievance catalogue.
      </PortalHeading>
      <div className="grid gap-6 xl:grid-cols-2">
        <div>
          <ConfigFeedback queries={[regions]} label="regions" />
          {regions.isSuccess && (
            <ConfigPanel
              title="States and Union Territories"
              resource="regions"
              noun="region"
              rows={regionRows}
              fields={[
                nameField,
                codeField,
                { name: "kind", label: "Region type", options: regionKinds, required: true },
                activeField,
              ]}
              columns={[
                labelColumn,
                codeColumn,
                ["Type", (row) => kindLabel(row.kind)],
                statusColumn,
              ]}
            />
          )}
        </div>
        <div>
          <ConfigFeedback queries={[regions, jurisdictions]} label="operating jurisdictions" />
          {regions.isSuccess && jurisdictions.isSuccess && (
            <ConfigPanel
              title="Operating jurisdictions"
              resource="jurisdictions"
              noun="jurisdiction"
              rows={jurisdictionRows}
              canCreate={regionRows.length > 0}
              note={
                regionRows.length === 0
                  ? "Add a region before creating an operating jurisdiction."
                  : undefined
              }
              fields={[
                nameField,
                codeField,
                {
                  name: "region",
                  label: "Region",
                  type: "id",
                  options: recordOptions(regionRows),
                  required: true,
                },
                { ...codeField, name: "locality_code", label: "Locality code" },
                { ...codeField, name: "authority_code", label: "Authority code" },
                activeField,
              ]}
              columns={[
                ["Region and authority", (row) => jurisdictionName(regionRows, row)],
                codeColumn,
                statusColumn,
              ]}
            />
          )}
        </div>
      </div>
      <div className="mt-6">
        <ConfigFeedback
          queries={[regions, jurisdictions, categories]}
          label="grievance categories"
        />
        {regions.isSuccess && jurisdictions.isSuccess && categories.isSuccess && (
          <>
            <JurisdictionPicker
              value={scope}
              onChange={setScope}
              options={scopeOptions}
              placeholder="National catalogue"
            />
            <div className="grid gap-6 xl:grid-cols-2">
              <ConfigPanel
                key={`categories-${scope}`}
                title="Grievance categories"
                noun="category"
                resource="categories"
                scopeLabel={scope ? scopeLabel : "National catalogue"}
                rows={scope ? inScope(categoryRows, scope) : national}
                fields={[
                  nameField,
                  codeField,
                  {
                    name: "jurisdiction",
                    label: "Category scope",
                    type: "id",
                    options: scopeOptions,
                    initial: scope,
                    locked: true,
                    emptyLabel: "National catalogue",
                  },
                  {
                    name: "parent",
                    label: "Parent category",
                    type: "id",
                    options: recordOptions(allowed, (row) => `${row.name} (${row.code})`),
                  },
                  activeField,
                ]}
                columns={[
                  labelColumn,
                  codeColumn,
                  ["Parent", (row) => (row.parent ? categoryLabel(row.parent) : "—")],
                  statusColumn,
                ]}
              />
              {scope ? (
                <div key={`availability-${scope}`}>
                  <ConfigFeedback queries={[availability]} label="category availability" />
                  {availability.isSuccess && (
                    <ConfigPanel
                      title="Category availability"
                      noun="category availability"
                      resource="category-availability"
                      rows={inScope(availability.data, scope)}
                      scopeLabel={scopeLabel}
                      canCreate={allowed.length > 0}
                      note={
                        allowed.length === 0
                          ? "Create a national or local category before enabling it."
                          : undefined
                      }
                      fields={[
                        {
                          name: "jurisdiction",
                          label: "Operating jurisdiction",
                          type: "id",
                          options: scopeOptions,
                          initial: scope,
                          locked: true,
                          required: true,
                        },
                        {
                          name: "category",
                          label: "Category",
                          type: "id",
                          options: recordOptions(allowed, (row) => `${row.name} (${row.code})`),
                          required: true,
                        },
                        {
                          name: "location_requirement",
                          label: "Location requirement",
                          options: locationOptions,
                          required: true,
                          editable: true,
                        },
                        {
                          name: "requires_evidence",
                          label: "Evidence required",
                          type: "checkbox",
                          editable: true,
                        },
                        {
                          ...codeField,
                          name: "priority",
                          label: "Priority",
                          required: false,
                          editable: true,
                        },
                        activeField,
                      ]}
                      columns={[
                        ["Category", (row) => categoryLabel(row.category)],
                        [
                          "Location requirement",
                          (row) =>
                            locationOptions.find(([key]) => key === row.location_requirement)?.[1],
                        ],
                        ["Evidence", (row) => (row.requires_evidence ? "Required" : "Optional")],
                        ["Priority", (row) => row.priority || "—"],
                        statusColumn,
                      ]}
                    />
                  )}
                </div>
              ) : (
                <Panel title="Category availability">
                  <p className="p-5 text-sm text-muted-foreground">
                    Choose an authority to configure its available categories.
                  </p>
                </Panel>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
