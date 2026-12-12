import {
  activeField,
  codeField,
  ConfigEditor,
  nameField,
} from "@/components/superadmin/AdminConfiguration";

export function DepartmentDialog({ existing, scope, scopeOptions, onClose, onSaved }) {
  const jurisdiction = existing?.jurisdiction ?? scope;
  return (
    <ConfigEditor
      resource="departments"
      noun="department"
      record={existing}
      scopeLabel={scopeOptions.find(([id]) => id === Number(jurisdiction))?.[1]}
      fields={[
        { ...nameField, label: "Department name" },
        codeField,
        {
          name: "jurisdiction",
          label: "Operating jurisdiction",
          type: "id",
          options: scopeOptions,
          initial: scope,
          required: true,
          locked: Boolean(scope),
          editable: (row) => row.jurisdiction === null,
        },
        { name: "description", label: "Description", type: "textarea", editable: true },
        activeField,
      ]}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
