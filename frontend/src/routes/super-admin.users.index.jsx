import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { ConfigFeedback } from "@/components/superadmin/AdminConfiguration";
import { OperationMessage, useOperatingScope } from "@/components/superadmin/AdminOperations";
import {
  ActiveBadge,
  PAGE_SIZE,
  Pagination,
  SearchField,
  SelectField,
} from "@/components/superadmin/SuperAdminUI";
import { formatDateTime } from "@/data/citizenPortal";
import { staffRoles, useAdminOperation, useAdminWrite } from "@/lib/adminOperations";

export const Route = createFileRoute("/super-admin/users/")({
  head: () => ({
    meta: [
      { title: "Users and Roles — Administrator · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: UsersPage,
});

function UsersPage() {
  const staff = useAdminOperation("staff/");
  const memberships = useAdminOperation("memberships/");
  const scope = useOperatingScope();
  const [q, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [filterPage, setPage] = useState(1);
  const [inviting, setInviting] = useState(false);
  const [notice, setNotice] = useState("");
  const write = useAdminWrite();
  const term = q.trim().toLowerCase();
  const rows = (staff.data ?? []).filter(
    (row) =>
      (!role || row.role === role) &&
      `${row.first_name} ${row.last_name} ${row.email}`.toLowerCase().includes(term),
  );
  const page = Math.min(filterPage, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)));

  return (
    <>
      <PortalHeading
        eyebrow="Administrator"
        title="Users and Roles"
        actions={
          <Button
            onClick={() => {
              setInviting(!inviting);
              write.reset();
              setNotice("");
            }}
          >
            {inviting ? "Cancel invitation" : "Invite staff"}
          </Button>
        }
      >
        View staff accounts and manage department memberships.
      </PortalHeading>
      {inviting && (
        <Panel title="Staff invitation" className="mb-5">
          <form
            className="space-y-4 p-5"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              setNotice("");
              const sent = await write.send(
                "staff/invitations/",
                { email: data.get("invite-email").trim(), role: data.get("invite-role") },
                "empty",
              );
              if (sent) {
                form.reset();
                setNotice(
                  "Invitation requested. The recipient must accept their invitation before assignment to a department.",
                );
              }
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="invite-email"
                label="Staff email"
                type="email"
                required
                maxLength={254}
              />
              <TextField id="invite-role" label="Staff role" as="select" required defaultValue="">
                <option value="">Choose a role</option>
                {Object.entries(staffRoles).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </TextField>
            </div>
            <Button type="submit" disabled={write.isPending}>
              {write.isPending ? "Sending…" : "Send invitation"}
            </Button>
            <p>
              <Link to="/register" search={{ step: "staff-invite" }} className="text-sm underline">
                Staff invitation acceptance form
              </Link>
            </p>
            <OperationMessage write={write} notice={notice} />
          </form>
        </Panel>
      )}
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <SearchField
          value={q}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Name or email"
        />
        <SelectField
          id="staff-list-role"
          label="Role"
          value={role}
          onChange={(value) => {
            setRole(value);
            setPage(1);
          }}
          options={[["", "All staff roles"], ...Object.entries(staffRoles)]}
        />
      </div>
      <Panel>
        <QueryFeedback query={staff} loading="Loading staff…" failure="Could not load staff." />
        {staff.isSuccess && (
          <>
            <ConfigFeedback
              queries={[memberships, ...scope.queries]}
              label="membership and department details"
            />
            {rows.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[46rem] text-left text-sm">
                  <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      {["Name", "Role", "Department", "Status", "Created"].map((label) => (
                        <th key={label} scope="col" className="px-4 py-3">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => {
                      const active =
                        memberships.isSuccess &&
                        memberships.data.find(
                          (record) => record.user === row.id && record.is_active,
                        );
                      return (
                        <tr key={row.id}>
                          <td className="px-4 py-3">
                            <Link
                              to="/super-admin/users/$id"
                              params={{ id: String(row.id) }}
                              className="font-semibold underline-offset-4 hover:underline"
                            >
                              {[row.first_name, row.last_name].filter(Boolean).join(" ") ||
                                row.email}
                            </Link>
                            {(row.first_name || row.last_name) && (
                              <span className="block text-xs text-muted-foreground">
                                {row.email}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {staffRoles[row.role] ?? "Role unavailable"}
                          </td>
                          <td className="px-4 py-3">
                            {active
                              ? scope.departmentLabel(active.department)
                              : memberships.isSuccess
                                ? "No active membership"
                                : "Unavailable"}
                          </td>
                          <td className="px-4 py-3">
                            <ActiveBadge active={row.is_active} />
                          </td>
                          <td className="px-4 py-3">{formatDateTime(row.date_joined)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="p-5 text-sm text-muted-foreground">
                {q || role ? "No staff match these filters." : "No staff accounts found."}
              </p>
            )}
            <Pagination page={page} total={rows.length} onPage={setPage} />
          </>
        )}
      </Panel>
    </>
  );
}
