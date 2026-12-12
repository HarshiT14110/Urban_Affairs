import { useCallback, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { ConfirmDialog } from "@/components/fieldworker/FieldWorkerUI";
import { FieldMessage, TextField } from "@/components/forms/TextField";
import { Panel } from "@/components/portal/PortalUI";
import { ActiveBadge } from "@/components/superadmin/SuperAdminUI";
import { apiRequest } from "@/lib/api";
import { fieldError, readCollection } from "@/lib/citizenApi";

const organizationPaths = new Set(["departments", "service-areas"]);
const collectionPath = (resource) =>
  organizationPaths.has(resource) ? `${resource}/` : `admin/grievance-config/${resource}/`;

export function useAdminRecords(resource, { scope, id, enabled = true } = {}) {
  const { user } = useAuth();
  const base = collectionPath(resource);
  const path = id
    ? `${base}${encodeURIComponent(id)}/`
    : scope
      ? `${base}?jurisdiction=${scope}`
      : base;
  return useQuery({
    queryKey: ["admin-configuration", user.id, resource, path],
    queryFn: ({ signal }) => (id ? apiRequest(path, { signal }) : readCollection(path, signal)),
    enabled,
    retry: false,
  });
}

export const primaryAction =
  "rounded-sm bg-charcoal px-5 py-3 text-sm font-semibold text-ivory disabled:opacity-40";
const linkAction = "text-sm font-semibold underline underline-offset-4 disabled:opacity-40";
export const activeField = {
  name: "is_active",
  label: "Active",
  type: "checkbox",
  initial: true,
  editable: true,
};
export const codeField = {
  name: "code",
  label: "Code",
  type: "slug",
  required: true,
  maxLength: 40,
};
export const nameField = {
  name: "name",
  label: "Name",
  required: true,
  maxLength: 120,
  editable: true,
};
export const recordOptions = (rows, label = (row) => row.name) =>
  rows.map((row) => [row.id, label(row)]);
export const byId = (rows, id) => rows.find((row) => row.id === Number(id));
export const inScope = (rows, scope) => rows.filter((row) => row.jurisdiction === Number(scope));
export const jurisdictionName = (regions, jurisdiction) =>
  jurisdiction
    ? `${byId(regions, jurisdiction.region)?.name ?? `Region #${jurisdiction.region}`} · ${jurisdiction.name} (${jurisdiction.locality_code} / ${jurisdiction.authority_code})`
    : "Unassigned jurisdiction";

export function ConfigFeedback({ queries, label }) {
  const errors = queries.filter((query) => query.isError);
  if (errors.length) {
    return (
      <div role="alert" className="space-y-2 p-5 text-sm">
        <p>
          Could not load {label}. {errors[0].error.message}
        </p>
        <button
          type="button"
          className={linkAction}
          disabled={errors.some((query) => query.isFetching)}
          onClick={() => errors.forEach((query) => query.refetch())}
        >
          Retry {label}
        </button>
      </div>
    );
  }
  if (queries.some((query) => query.isPending)) {
    return (
      <p role="status" className="p-5 text-sm text-muted-foreground">
        Loading {label}…
      </p>
    );
  }
  return null;
}

export function JurisdictionPicker({
  value,
  onChange,
  options,
  placeholder = "Choose a jurisdiction",
}) {
  return (
    <TextField
      id="admin-jurisdiction"
      label="Operating jurisdiction"
      as="select"
      className="mb-5 max-w-xl"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{placeholder}</option>
      {options.map(([id, label]) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </TextField>
  );
}

const shown = (field, values) => !field.when || field.when(values);
const editable = (field, record) =>
  typeof field.editable === "function" ? field.editable(record) : field.editable;

function payloadFor(fields, values, record) {
  const body = {};
  const errors = {};
  for (const field of fields) {
    if (!shown(field, values) || (record && !editable(field, record))) continue;
    const { name, type, required, label, min } = field;
    const value = values[name];
    if (type === "checkbox") {
      body[name] = value;
    } else {
      const raw = value.trim();
      if (!raw && required) errors[name] = `Enter or select ${label.toLowerCase()}.`;
      else if (raw && type === "slug" && !/^[-_a-zA-Z0-9]+$/.test(raw))
        errors[name] = "Use letters, numbers, hyphens or underscores.";
      else if (type === "number" && (!Number.isSafeInteger(Number(raw)) || Number(raw) < min))
        errors[name] = `Enter a whole number of at least ${min}.`;
      else if (type === "id" || type === "number") body[name] = raw ? Number(raw) : null;
      else body[name] = raw;
    }
  }
  // Service areas may change between configured and legacy shapes.
  if (values.area_type && values.area_type !== "custom") body.kind = null;
  return { body, errors };
}

export function ConfigEditor({ resource, noun, record, fields, scopeLabel, onClose, onSaved }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      fields.map((field) => {
        const value = record
          ? (record[field.name] ?? "")
          : (field.initial ?? (field.type === "checkbox" ? false : ""));
        return [field.name, field.type === "checkbox" ? Boolean(value) : String(value)];
      }),
    ),
  );
  const [errors, setErrors] = useState({});
  const client = useQueryClient();
  const write = useMutation({
    mutationFn: (body) =>
      apiRequest(`${collectionPath(resource)}${record ? `${record.id}/` : ""}`, {
        method: record ? "PATCH" : "POST",
        body,
      }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: ["admin-configuration"],
        predicate: (query) => query.queryKey[2] === resource,
      });
      if (resource === "departments")
        client.invalidateQueries({ queryKey: ["administrator-dashboard"] });
      if (
        [
          "regions",
          "jurisdictions",
          "categories",
          "category-availability",
          "service-areas",
        ].includes(resource)
      )
        client.invalidateQueries({ queryKey: ["citizen"] });
      onSaved(record ? "Changes saved." : "Record created.");
    },
  });

  const cancel = useCallback(() => {
    if (!write.isPending) onClose();
  }, [onClose, write.isPending]);

  function save() {
    const { body, errors: nextErrors } = payloadFor(fields, values, record);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    const changes = record
      ? Object.fromEntries(Object.entries(body).filter(([name, value]) => value !== record[name]))
      : body;
    if (Object.keys(changes).length) write.mutate(changes);
    else onSaved("No changes to save.");
  }

  const apiErrors = write.error?.data;
  const formError =
    write.isError &&
    (fieldError(
      apiErrors?.detail ??
        apiErrors?.non_field_errors ??
        apiErrors?.__all__ ??
        (Array.isArray(apiErrors) ? apiErrors : null),
    ) ||
      (!apiErrors ? write.error.message : "Review the errors below and try again."));

  return (
    <ConfirmDialog
      open
      title={`${record ? "Edit" : "Create"} ${noun}`}
      confirmLabel={write.isPending ? "Saving…" : "Save"}
      confirmDisabled={write.isPending}
      onCancel={cancel}
      onConfirm={save}
    >
      <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
        {scopeLabel && <p className="text-sm font-semibold">{scopeLabel}</p>}
        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
        {fields
          .filter((field) => shown(field, values))
          .map((field) => {
            const id = `${resource}-${field.name}`;
            const error = errors[field.name] || fieldError(apiErrors?.[field.name]);
            const disabled = write.isPending || (record ? !editable(field, record) : field.locked);
            const onChange = (event) => {
              const { checked, value } = event.target;
              setValues((current) => ({
                ...current,
                ...Object.fromEntries((field.clear ?? []).map((name) => [name, ""])),
                [field.name]: field.type === "checkbox" ? checked : value,
              }));
              setErrors({});
              write.reset();
            };
            if (field.type === "checkbox") {
              return (
                <div key={id}>
                  <label htmlFor={id} className="flex items-center gap-2 text-sm">
                    <input
                      id={id}
                      type="checkbox"
                      checked={values[field.name]}
                      disabled={disabled}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `${id}-error` : undefined}
                      onChange={onChange}
                    />
                    {field.label}
                  </label>
                  <FieldMessage id={id} error={error} />
                </div>
              );
            }
            const options =
              typeof field.options === "function" ? field.options(values, record) : field.options;
            return (
              <TextField
                key={id}
                id={id}
                label={field.label}
                value={values[field.name]}
                error={error}
                disabled={disabled}
                onChange={onChange}
                aria-required={field.required || undefined}
                as={options ? "select" : field.type === "textarea" ? "textarea" : "input"}
                type={field.type === "number" ? "number" : undefined}
                min={field.min}
                maxLength={field.maxLength}
              >
                {options && (
                  <>
                    <option value="">
                      {field.emptyLabel ?? (field.required ? "Select…" : "None")}
                    </option>
                    {options.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </>
                )}
              </TextField>
            );
          })}
      </div>
    </ConfirmDialog>
  );
}

export function ConfigPanel({
  title,
  noun,
  resource,
  rows,
  fields,
  columns,
  scopeLabel,
  note,
  canCreate = true,
  canEdit = true,
}) {
  const [editor, setEditor] = useState(null);
  const [message, setMessage] = useState("");
  function open(record) {
    setMessage("");
    setEditor({ record });
  }
  return (
    <Panel
      title={title}
      action={
        canCreate && (
          <button type="button" className={linkAction} onClick={() => open(null)}>
            Add {noun}
          </button>
        )
      }
    >
      {note && <p className="px-5 pt-3 text-sm text-muted-foreground">{note}</p>}
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                {columns.map(([label]) => (
                  <th key={label} scope="col" className="px-4 py-3">
                    {label}
                  </th>
                ))}
                {canEdit && (
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id}>
                  {columns.map(([label, value]) => (
                    <td key={label} className="px-4 py-3">
                      {value(row)}
                    </td>
                  ))}
                  {canEdit && (
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        className={linkAction}
                        onClick={() => open(row)}
                        aria-label={`Edit ${noun}${row.name ? ` ${row.name}` : ` #${row.id}`}`}
                      >
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          No records configured.
        </p>
      )}
      {message && (
        <p role="status" className="px-5 py-3 text-sm">
          {message}
        </p>
      )}
      {editor && (
        <ConfigEditor
          resource={resource}
          noun={noun}
          record={editor.record}
          fields={fields}
          scopeLabel={scopeLabel}
          onClose={() => setEditor(null)}
          onSaved={(text) => {
            setEditor(null);
            setMessage(text);
          }}
        />
      )}
    </Panel>
  );
}

export const statusColumn = ["Status", (row) => <ActiveBadge active={row.is_active} />];
export const labelColumn = ["Name", (row) => <strong>{row.name}</strong>];
export const codeColumn = ["Code", (row) => row.code];
