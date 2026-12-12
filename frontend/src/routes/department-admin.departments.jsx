import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { useStaffPortal } from "@/components/staff/StaffPortalContext";
import { categoryName } from "@/data/citizenPortal";
import { DEPARTMENTS, OFFICERS, WORKERS } from "@/data/staffPortal";

export const Route = createFileRoute("/department-admin/departments")({
  head: () => ({ meta: [{ title: "Departments — Department Admin · Urban Affairs" }] }),
  component: DepartmentsPage,
});

function DepartmentsPage() {
  const { grievances } = useStaffPortal();
  return (
    <>
      <PortalHeading eyebrow="Department Admin" title="Departments">
        Routing rules, SLA targets and staff for each department in the zone (demonstration data).
      </PortalHeading>
      <div className="grid gap-6 lg:grid-cols-2">
        {DEPARTMENTS.map((d) => {
          const open = grievances.filter(
            (g) =>
              g.department === d.id &&
              !["Resolved", "Rejected", "Awaiting Citizen Verification"].includes(g.status),
          ).length;
          return (
            <Panel key={d.id} title={d.name}>
              <dl className="grid gap-4 p-5 text-sm sm:grid-cols-2">
                <Fact label="Head">{d.head}</Fact>
                <Fact label="SLA target">{d.slaHours} hours</Fact>
                <Fact label="Handles">{d.categories.map(categoryName).join(", ")}</Fact>
                <Fact label="Open grievances">{open}</Fact>
                <Fact label="Officers">
                  {OFFICERS.filter((o) => o.department === d.id)
                    .map((o) => `${o.name} (${o.areas.join(", ")})`)
                    .join("; ")}
                </Fact>
                <Fact label="Field workers">
                  {WORKERS.filter((w) => w.department === d.id)
                    .map((w) => `${w.name} (${w.area})`)
                    .join("; ")}
                </Fact>
              </dl>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

function Fact({ label, children }) {
  return (
    <div>
      <dt className="eyebrow text-[0.7rem] text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
