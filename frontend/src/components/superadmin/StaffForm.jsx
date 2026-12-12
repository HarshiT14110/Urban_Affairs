import { TextField } from "@/components/forms/TextField";
import { SelectField } from "@/components/superadmin/SuperAdminUI";
import { STAFF_ROLES } from "@/data/superAdmin";

// Fields for creating or editing a staff account (used inside a ConfirmDialog)
export function StaffFields({ form, setForm, errors, departments }) {
  const text = (key) => ({
    id: `staff-${key}`,
    value: form[key],
    error: errors[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
  });
  return (
    <div className="space-y-4">
      <TextField label="Full name" {...text("name")} />
      <TextField label="Work email" type="email" {...text("email")} />
      <TextField label="Phone (optional)" {...text("phone")} />
      <SelectField
        id="staff-role"
        label="Role"
        value={form.role}
        error={errors.role}
        onChange={(role) => setForm({ ...form, role })}
        options={[["", "Choose a role"], ...Object.entries(STAFF_ROLES)]}
      />
      <SelectField
        id="staff-department"
        label="Department"
        value={form.department}
        error={errors.department}
        onChange={(department) => setForm({ ...form, department })}
        options={[
          ["", "Choose a department"],
          ...departments.filter((d) => d.active).map((d) => [d.id, d.name]),
        ]}
      />
    </div>
  );
}
