import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { ConfirmDialog } from "@/components/fieldworker/FieldWorkerUI";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { ActiveBadge } from "@/components/superadmin/SuperAdminUI";
import {
  OperationMessage,
  ScopeFields,
  useOperatingScope,
} from "@/components/superadmin/AdminOperations";
import { formatDateTime } from "@/data/citizenPortal";
import { staffRoles, useAdminOperation, useAdminWrite } from "@/lib/adminOperations";

export const Route = createFileRoute("/super-admin/users/$id")({
  head: () => ({
    meta: [
      { title: "User details — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: UserDetail,
});

function UserDetail() {
  const { id } = Route.useParams();
  const staff = useAdminOperation("staff/");
  const person = staff.isSuccess ? staff.data.find((row) => String(row.id) === id) : null;
  return (
    <>
      <Link to="/super-admin/users" className="text-sm underline">
        Back to Users and Roles
      </Link>
      <QueryFeedback
        query={staff}
        loading="Loading staff account…"
        failure="Could not load the staff account."
      />
      {staff.isSuccess &&
        (person ? (
          <StaffAccount key={id} person={person} />
        ) : (
          <p className="py-8">Staff account not found.</p>
        ))}
    </>
  );
}

function StaffAccount({ person }) {
  const memberships = useAdminOperation("memberships/");
  const scope = useOperatingScope();
  const write = useAdminWrite();
  const [jurisdiction, setJurisdiction] = useState("");
  const [department, setDepartment] = useState("");
  const [role, setRole] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [notice, setNotice] = useState("");
  const records = (memberships.data ?? []).filter((row) => row.user === person.id);
  const active = records.find((row) => row.is_active);
  const operational = person.role === "officer" || person.role === "field_worker";
  const chosenDepartment = scope
    .eligibleDepartments(jurisdiction)
    .find((record) => record.id === Number(department));
  const name = [person.first_name, person.last_name].filter(Boolean).join(" ") || person.email;

  async function perform(path, body, resultNotice) {
    setNotice("");
    const saved = await write.send(path, body);
    if (saved) setNotice(resultNotice);
    return saved;
  }

  return (
    <>
      <PortalHeading eyebrow={staffRoles[person.role]} title={name} />
      <div className="mb-5">
        <OperationMessage write={write} notice={notice} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Account details">
          <div className="space-y-4 p-5">
            <dl className="space-y-3">
              <div>
                <dt className="eyebrow">Email</dt>
                <dd>{person.email}</dd>
              </div>
              <div>
                <dt className="eyebrow">Status</dt>
                <dd>
                  <ActiveBadge active={person.is_active} />
                </dd>
              </div>
              <div>
                <dt className="eyebrow">Account created</dt>
                <dd>{formatDateTime(person.date_joined)}</dd>
              </div>
            </dl>
            {person.is_active ? (
              <>
                <TextField
                  id="account-role"
                  label="Change staff role"
                  as="select"
                  value={role || person.role}
                  onChange={(event) => setRole(event.target.value)}
                  disabled={write.isPending}
                >
                  {Object.entries(staffRoles).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </TextField>
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    disabled={!role || role === person.role || write.isPending}
                    onClick={() => setConfirmation("role")}
                  >
                    Change role
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={write.isPending}
                    onClick={() => setConfirmation("account")}
                  >
                    Deactivate account
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Invited staff activate their accounts through their invitation. The API does not
                provide account reactivation.
              </p>
            )}
          </div>
        </Panel>
        <Panel title="Department membership">
          <QueryFeedback
            query={memberships}
            loading="Loading memberships…"
            failure="Could not load memberships."
          />
          {memberships.isSuccess && (
            <div className="space-y-4 p-5">
              {active ? (
                <>
                  <p>
                    Active membership: <strong>{scope.departmentLabel(active.department)}</strong>
                  </p>
                  <p className="text-sm">{scope.departmentScope(active.department)}</p>
                  <p className="text-sm text-muted-foreground">
                    End this membership before assigning a different department.
                  </p>
                  <Button
                    variant="secondary"
                    disabled={write.isPending}
                    onClick={() => setConfirmation("membership")}
                  >
                    End membership
                  </Button>
                </>
              ) : (
                <p>No active department membership.</p>
              )}
              {!active && operational && person.is_active && (
                <form
                  className="space-y-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (!chosenDepartment) return;
                    if (
                      await perform(
                        "memberships/activate/",
                        { user: person.id, department: chosenDepartment.id },
                        "Department membership activated.",
                      )
                    ) {
                      setJurisdiction("");
                      setDepartment("");
                    }
                  }}
                >
                  <ScopeFields
                    scope={scope}
                    prefix="membership"
                    jurisdiction={jurisdiction}
                    setJurisdiction={setJurisdiction}
                    department={department}
                    setDepartment={setDepartment}
                  />
                  <Button type="submit" disabled={!chosenDepartment || write.isPending}>
                    Assign department
                  </Button>
                </form>
              )}
              {records.length > 0 && (
                <div className="border-t border-border pt-4">
                  <h3 className="font-semibold">Membership history</h3>
                  <ul className="mt-2 divide-y divide-border text-sm">
                    {records.map((row) => (
                      <li key={row.id} className="py-2">
                        <strong>{scope.departmentLabel(row.department)}</strong>
                        <p className="text-muted-foreground">
                          {scope.departmentScope(row.department)}
                        </p>
                        {row.periods.map((period) => (
                          <p key={period.id}>
                            {formatDateTime(period.started_at)} to{" "}
                            {period.ended_at ? formatDateTime(period.ended_at) : "Present"}
                          </p>
                        ))}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>
      <ConfirmDialog
        open={Boolean(confirmation)}
        title={
          confirmation === "role"
            ? "Change staff role?"
            : confirmation === "account"
              ? "Deactivate account?"
              : "End department membership?"
        }
        confirmLabel="Confirm"
        confirmDisabled={write.isPending}
        onCancel={() => setConfirmation(null)}
        onConfirm={async () => {
          if (confirmation === "role" && role && role !== person.role)
            await perform(`staff/${person.id}/role/`, { role }, "Staff role changed.");
          if (confirmation === "account")
            await perform(`staff/${person.id}/deactivate/`, {}, "Staff account deactivated.");
          if (confirmation === "membership" && active)
            await perform(
              `memberships/${active.id}/deactivate/`,
              {},
              "Department membership ended.",
            );
          setConfirmation(null);
        }}
      >
        <p>
          An eligibility change can end active field work. Membership and assignment history are
          retained.
        </p>
      </ConfirmDialog>
    </>
  );
}
