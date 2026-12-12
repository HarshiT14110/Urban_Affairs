import {
  ConfigFeedback,
  byId,
  jurisdictionName,
  useAdminRecords,
} from "@/components/superadmin/AdminConfiguration";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/forms/TextField";
import { fieldError } from "@/lib/citizenApi";

export function useOperatingScope() {
  const departments = useAdminRecords("departments");
  const jurisdictions = useAdminRecords("jurisdictions");
  const regions = useAdminRecords("regions");
  const units = departments.data ?? [];
  const authorities = jurisdictions.data ?? [];
  const areaLabel = (id) => {
    const authority = byId(authorities, id);
    return authority
      ? jurisdictionName(regions.data ?? [], authority)
      : id
        ? `Jurisdiction #${id}`
        : "Unassigned";
  };
  const eligibleAuthorities = authorities.filter(
    (authority) =>
      authority.is_active &&
      byId(regions.data ?? [], authority.region)?.is_active &&
      units.some((unit) => unit.is_active && unit.jurisdiction === authority.id),
  );
  return {
    queries: [departments, jurisdictions, regions],
    areaLabel,
    departmentScope: (id) => areaLabel(byId(units, id)?.jurisdiction),
    departmentLabel: (id) => {
      const row = byId(units, id);
      return row ? row.name : id ? `Department #${id}` : "Unassigned";
    },
    eligibleAuthorities,
    eligibleDepartments: (id) =>
      units.filter((row) => row.is_active && row.jurisdiction === Number(id)),
  };
}

export function ScopeFields({
  scope,
  prefix,
  jurisdiction,
  setJurisdiction,
  department,
  setDepartment,
}) {
  return (
    <>
      <ConfigFeedback queries={scope.queries} label="operating scopes" />
      {scope.queries.every((query) => query.isSuccess) && !scope.eligibleAuthorities.length && (
        <p className="text-sm text-muted-foreground">
          No active jurisdiction has an active department.
        </p>
      )}
      <TextField
        id={`${prefix}-jurisdiction`}
        label="Operating jurisdiction"
        as="select"
        required
        value={jurisdiction}
        onChange={(event) => {
          setJurisdiction(event.target.value);
          setDepartment("");
        }}
      >
        <option value="">Choose a jurisdiction</option>
        {scope.eligibleAuthorities.map(({ id }) => (
          <option key={id} value={id}>
            {scope.areaLabel(id)}
          </option>
        ))}
      </TextField>
      <TextField
        id={`${prefix}-department`}
        label="Department"
        as="select"
        required
        disabled={!jurisdiction}
        value={department}
        onChange={(event) => setDepartment(event.target.value)}
      >
        <option value="">Choose a department</option>
        {scope.eligibleDepartments(jurisdiction).map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </TextField>
    </>
  );
}

export function OperationMessage({ write, notice, onRefresh }) {
  return (
    <>
      {notice && (
        <p role="status" className="border-l-4 border-charcoal bg-sage/30 p-3 text-sm">
          {notice}
        </p>
      )}
      {write.isError && (
        <div
          role="alert"
          className="space-y-2 border-l-4 border-destructive bg-rose/20 p-3 text-sm"
        >
          <p>{fieldError(write.error.data) || write.error.message}</p>
          {onRefresh && [400, 404, 409].includes(write.error.status) && (
            <Button variant="secondary" onClick={onRefresh}>
              Refresh case
            </Button>
          )}
        </div>
      )}
    </>
  );
}
