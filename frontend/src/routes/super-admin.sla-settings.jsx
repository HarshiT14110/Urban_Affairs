import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import {
  activeField,
  byId,
  ConfigFeedback,
  ConfigPanel,
  inScope,
  jurisdictionName,
  JurisdictionPicker,
  recordOptions,
  statusColumn,
  useAdminRecords,
} from "@/components/superadmin/AdminConfiguration";

export const Route = createFileRoute("/super-admin/sla-settings")({
  head: () => ({
    meta: [
      { title: "SLA Settings — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SlaSettings,
});

function SlaSettings() {
  const regions = useAdminRecords("regions");
  const jurisdictions = useAdminRecords("jurisdictions");
  const [scope, setScope] = useState("");
  const scopeOptions = recordOptions(jurisdictions.data ?? [], (row) =>
    jurisdictionName(regions.data ?? [], row),
  );
  return (
    <>
      <PortalHeading eyebrow="Administrator" title="SLA Configuration">
        Map categories and service areas to departments, then set response and resolution targets
        for each route.
      </PortalHeading>
      <ConfigFeedback queries={[regions, jurisdictions]} label="operating jurisdictions" />
      {regions.isSuccess && jurisdictions.isSuccess && (
        <>
          <JurisdictionPicker value={scope} onChange={setScope} options={scopeOptions} />
          {scope ? (
            <RoutingConfiguration key={scope} scope={scope} scopeOptions={scopeOptions} />
          ) : (
            <p className="text-sm text-muted-foreground">
              {scopeOptions.length
                ? "Choose an authority to manage its routing and SLA policies."
                : "Create an operating jurisdiction in Platform Settings first."}
            </p>
          )}
        </>
      )}
    </>
  );
}

function RoutingConfiguration({ scope, scopeOptions }) {
  const categories = useAdminRecords("categories");
  const areas = useAdminRecords("service-areas", { scope });
  const departments = useAdminRecords("departments", { scope });
  const routing = useAdminRecords("routing-rules");
  const sla = useAdminRecords("sla-policies");
  const routes = inScope(routing.data ?? [], scope);
  const categoryRows = (categories.data ?? []).filter(
    (row) => row.jurisdiction === null || row.jurisdiction === Number(scope),
  );
  const policies = (sla.data ?? []).filter((policy) => byId(routes, policy.routing_rule));
  const scopeLabel = scopeOptions.find(([id]) => id === Number(scope))?.[1];
  const namedOptions = (rows) => recordOptions(rows, (row) => `${row.name} (${row.code})`);
  const title = (rows, id) => byId(rows ?? [], id)?.name ?? `Record #${id}`;
  const labelFor = (route) =>
    route
      ? `${title(categoryRows, route.category)} · ${title(areas.data, route.service_area)} → ${title(departments.data, route.department)}`
      : "Routing rule unavailable";
  const routeInputs = [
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
      required: true,
      options: namedOptions(categoryRows),
    },
    {
      name: "service_area",
      label: "Service area",
      type: "id",
      required: true,
      options: namedOptions(areas.data ?? []),
    },
    {
      name: "department",
      label: "Department",
      type: "id",
      required: true,
      options: namedOptions(departments.data ?? []),
    },
    activeField,
  ];
  const freeRoutes = routes.filter(
    (route) => !policies.some((policy) => policy.routing_rule === route.id),
  );
  const dependencies = [routing, areas, departments, categories];
  const ready = dependencies.every((query) => query.isSuccess);
  const canRoute = Boolean(categoryRows.length && areas.data?.length && departments.data?.length);

  return (
    <div className="space-y-6">
      <ConfigFeedback queries={dependencies} label="routing rules and their records" />
      {ready && (
        <ConfigPanel
          title="Routing rules"
          noun="routing rule"
          resource="routing-rules"
          rows={routes}
          scopeLabel={scopeLabel}
          fields={routeInputs}
          canCreate={canRoute}
          note={
            canRoute
              ? "Only active, eligible mappings participate in routing. Change a mapping by deactivating it and adding a new rule."
              : "Configure a category, service area and department before creating a route."
          }
          columns={[
            ["Category", (row) => title(categoryRows, row.category)],
            ["Service area", (row) => title(areas.data, row.service_area)],
            ["Department", (row) => title(departments.data, row.department)],
            statusColumn,
          ]}
        />
      )}
      {ready && <ConfigFeedback queries={[sla]} label="SLA policies" />}
      {ready && sla.isSuccess && (
        <ConfigPanel
          title="Resolution targets"
          resource="sla-policies"
          noun="SLA policy"
          rows={policies}
          scopeLabel={scopeLabel}
          canCreate={freeRoutes.length > 0}
          note={
            routes.length
              ? "Each routing rule can have one SLA policy."
              : "Create a routing rule before adding its SLA policy."
          }
          fields={[
            {
              name: "routing_rule",
              label: "Routing rule",
              type: "id",
              required: true,
              options: (_, record) =>
                recordOptions(
                  record ? routes : freeRoutes,
                  (route) => `#${route.id} · ${labelFor(route)}`,
                ),
            },
            {
              name: "response_minutes",
              label: "First response (minutes)",
              type: "number",
              min: 1,
              required: true,
              editable: true,
            },
            {
              name: "resolution_minutes",
              label: "Resolution (minutes)",
              type: "number",
              min: 1,
              required: true,
              editable: true,
            },
            activeField,
          ]}
          columns={[
            ["Routing rule", (row) => labelFor(byId(routes, row.routing_rule))],
            ["First response (minutes)", (row) => row.response_minutes],
            ["Resolution (minutes)", (row) => row.resolution_minutes],
            statusColumn,
          ]}
        />
      )}
      <Panel title="Escalation thresholds">
        <p className="p-5 text-sm text-muted-foreground">
          Automatic escalation configuration is unavailable.
        </p>
      </Panel>
    </div>
  );
}
