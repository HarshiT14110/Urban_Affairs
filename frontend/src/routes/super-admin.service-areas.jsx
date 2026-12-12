import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PortalHeading } from "@/components/portal/PortalUI";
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

export const Route = createFileRoute("/super-admin/service-areas")({
  head: () => ({
    meta: [
      { title: "Service Areas — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ServiceAreas,
});

const areaTypes = [
  ["custom", "Configured kind"],
  ["city", "Legacy city"],
  ["zone", "Legacy zone"],
  ["ward", "Legacy ward"],
];
const legacyParents = { city: [], zone: ["city"], ward: ["city", "zone"] };

function ServiceAreas() {
  const regions = useAdminRecords("regions");
  const jurisdictions = useAdminRecords("jurisdictions");
  const [scope, setScope] = useState("");
  const scopeOptions = recordOptions(jurisdictions.data ?? [], (row) =>
    jurisdictionName(regions.data ?? [], row),
  );
  return (
    <>
      <PortalHeading eyebrow="Administrator" title="City and Service Areas">
        Manage service areas and their hierarchy for each operating authority.
      </PortalHeading>
      <ConfigFeedback queries={[regions, jurisdictions]} label="operating jurisdictions" />
      {regions.isSuccess && jurisdictions.isSuccess && (
        <>
          <JurisdictionPicker value={scope} onChange={setScope} options={scopeOptions} />
          {scope ? (
            <AreaConfiguration key={scope} scope={scope} scopeOptions={scopeOptions} />
          ) : (
            <p className="text-sm text-muted-foreground">
              {scopeOptions.length
                ? "Choose an authority to manage its hierarchy."
                : "Create an operating jurisdiction in Platform Settings first."}
            </p>
          )}
        </>
      )}
    </>
  );
}

function AreaConfiguration({ scope, scopeOptions }) {
  const areas = useAdminRecords("service-areas", { scope });
  const kindsQuery = useAdminRecords("service-area-types");
  const rulesQuery = useAdminRecords("service-area-parent-rules");
  const scopeLabel = scopeOptions.find(([id]) => id === Number(scope))?.[1];
  const kinds = inScope(kindsQuery.data ?? [], scope);
  const rules = (rulesQuery.data ?? []).filter((row) => byId(kinds, row.child_kind));
  const scopeField = {
    name: "jurisdiction",
    label: "Operating jurisdiction",
    type: "id",
    options: scopeOptions,
    initial: scope,
    locked: true,
    required: true,
  };
  const kindName = (id) => byId(kinds, id)?.name ?? `Kind #${id}`;
  const kindOptions = recordOptions(kinds, (row) => `${row.name} (${row.code})`);
  const parentOptions = (values, record) =>
    recordOptions(
      (areas.data ?? []).filter(
        (row) =>
          row.id !== record?.id &&
          (values.area_type === "custom"
            ? rules.some(
                (rule) => rule.child_kind === Number(values.kind) && rule.parent_kind === row.kind,
              )
            : (legacyParents[values.area_type] ?? []).includes(row.area_type)),
      ),
      (row) => `${row.name} (${row.code})`,
    );

  return (
    <div className="space-y-6">
      <ConfigFeedback
        queries={[areas, kindsQuery, rulesQuery]}
        label="service areas and hierarchy"
      />
      {areas.isSuccess && kindsQuery.isSuccess && rulesQuery.isSuccess && (
        <>
          <ConfigPanel
            title="Service areas"
            noun="service area"
            resource="service-areas"
            rows={areas.data}
            scopeLabel={scopeLabel}
            fields={[
              scopeField,
              nameField,
              codeField,
              {
                name: "area_type",
                label: "Area type",
                options: areaTypes,
                required: true,
                editable: true,
                initial: kinds.length ? "custom" : "",
                clear: ["kind", "parent"],
              },
              {
                name: "kind",
                label: "Configured kind",
                type: "id",
                options: kindOptions,
                required: true,
                editable: true,
                clear: ["parent"],
                when: (values) => values.area_type === "custom",
              },
              {
                name: "parent",
                label: "Parent service area",
                type: "id",
                options: parentOptions,
                editable: true,
                emptyLabel: "None (root)",
              },
              activeField,
            ]}
            columns={[
              labelColumn,
              codeColumn,
              [
                "Area type",
                (row) =>
                  row.kind
                    ? kindName(row.kind)
                    : areaTypes.find(([type]) => type === row.area_type)?.[1],
              ],
              [
                "Parent area",
                (row) =>
                  row.parent
                    ? (byId(areas.data, row.parent)?.name ?? `Area #${row.parent}`)
                    : "Root",
              ],
              statusColumn,
            ]}
          />
          <div className="grid gap-6 xl:grid-cols-2">
            <ConfigPanel
              title="Service-area kinds"
              noun="service-area kind"
              resource="service-area-types"
              scopeLabel={scopeLabel}
              rows={kinds}
              note="Roots have rank zero. A parent must have a lower rank."
              fields={[
                scopeField,
                nameField,
                codeField,
                { name: "rank", label: "Rank", type: "number", min: 0, required: true },
                activeField,
              ]}
              columns={[labelColumn, codeColumn, ["Rank", (row) => row.rank], statusColumn]}
            />
            <ConfigPanel
              title="Service-area parent rules"
              noun="parent rule"
              resource="service-area-parent-rules"
              scopeLabel={scopeLabel}
              rows={rules}
              canEdit={false}
              canCreate={kinds.some((row) => kinds.some((parent) => parent.rank < row.rank))}
              note="Parent rules are permanent. Choose a child kind and an allowed parent kind in this authority."
              fields={[
                {
                  name: "child_kind",
                  label: "Child kind",
                  type: "id",
                  required: true,
                  clear: ["parent_kind"],
                  options: recordOptions(
                    kinds.filter((row) => kinds.some((parent) => parent.rank < row.rank)),
                  ),
                },
                {
                  name: "parent_kind",
                  label: "Parent kind",
                  type: "id",
                  required: true,
                  options: (values) =>
                    recordOptions(
                      kinds.filter((row) => row.rank < byId(kinds, values.child_kind)?.rank),
                    ),
                },
              ]}
              columns={[
                ["Child kind", (row) => kindName(row.child_kind)],
                ["Parent kind", (row) => kindName(row.parent_kind)],
              ]}
            />
          </div>
        </>
      )}
    </div>
  );
}
