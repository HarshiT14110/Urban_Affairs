import { createContext, useContext, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import {
  AUDIT_LOGS,
  ESCALATION_SETTINGS,
  PLATFORM_SETTINGS,
  SA_DEPARTMENTS,
  SA_USERS,
  SERVICE_AREAS,
  SLA_RULES,
} from "@/data/superAdmin";

const SuperAdminContext = createContext(null);

// In-memory platform configuration for one Super Admin session; lost on reload.
// Every change is also written to the audit log. Comments note the future Django endpoint.
export function SuperAdminProvider({ children }) {
  const { user } = useAuth();
  const [users, setUsers] = useState(SA_USERS);
  const [departments, setDepartments] = useState(SA_DEPARTMENTS);
  const [areas, setAreas] = useState(SERVICE_AREAS);
  const [slaRules, setSlaRules] = useState(SLA_RULES);
  const [escalation, setEscalation] = useState(ESCALATION_SETTINGS);
  const [settings, setSettings] = useState(PLATFORM_SETTINGS);
  const [audit, setAudit] = useState(AUDIT_LOGS);

  const now = () => new Date().toISOString().slice(0, 19);
  const record = (type, target, note) =>
    setAudit((list) => [
      { id: `l${Date.now()}${list.length}`, date: now(), actor: user.name, type, target, note },
      ...list,
    ]);
  const replace = (setter, id, change) =>
    setter((list) => list.map((item) => (item.id === id ? { ...item, ...change } : item)));

  // POST /api/admin/users/  (staff only — citizens self-register on the public site)
  function createStaff(form) {
    const id = `u${Date.now()}`;
    setUsers((list) => [
      ...list,
      { id, ...form, status: "active", createdOn: now().slice(0, 10), lastActive: null },
    ]);
    record("user_created", form.name, `Staff account created as ${form.role.replace("_", " ")}.`);
    return id;
  }
  // PATCH /api/admin/users/:id/
  function updateUser(before, form) {
    replace(setUsers, before.id, form);
    if (before.role !== form.role)
      record("role_changed", form.name, `Role changed ${before.role} → ${form.role}.`);
    if (before.department !== form.department)
      record("department", form.name, `Assigned to department ${form.department}.`);
    if (before.name !== form.name || before.email !== form.email || before.phone !== form.phone)
      record("user_created", form.name, "Account details edited.");
  }
  // POST /api/admin/users/:id/activate|deactivate/
  function setUserStatus(target, status) {
    replace(setUsers, target.id, { status });
    record(
      "account_status",
      target.name,
      `Account ${status === "active" ? "activated" : "deactivated"}.`,
    );
  }

  // POST/PATCH /api/admin/departments/
  function saveDepartment(form, existing) {
    if (existing) {
      replace(setDepartments, existing.id, form);
      record(
        "department",
        form.name,
        existing.adminId !== form.adminId
          ? "Department Admin changed."
          : "Department details edited.",
      );
    } else {
      setDepartments((list) => [
        ...list,
        { ...form, id: form.code.toLowerCase(), active: true, createdOn: now().slice(0, 10) },
      ]);
      record("department", form.name, "Department created.");
    }
  }
  function setDepartmentActive(dept, active) {
    replace(setDepartments, dept.id, { active });
    record("department", dept.name, active ? "Department reactivated." : "Department deactivated.");
  }

  // POST/PATCH /api/admin/service-areas/
  function saveArea(form, existing) {
    if (existing) replace(setAreas, existing.id, form);
    else setAreas((list) => [...list, { ...form, id: `a${Date.now()}`, active: true }]);
    record("service_area", form.name, existing ? "Service area edited." : "Service area added.");
  }
  function setAreaActive(area, active) {
    replace(setAreas, area.id, { active });
    record(
      "service_area",
      area.name,
      active ? "Service area reactivated." : "Service area deactivated.",
    );
  }

  // PUT /api/admin/sla-rules/
  function saveSla(rules, nextEscalation) {
    const changed = rules.filter((r) => {
      const old = slaRules.find((o) => o.id === r.id);
      return old.resolutionHours !== r.resolutionHours || old.responseHours !== r.responseHours;
    });
    setSlaRules(rules);
    setEscalation(nextEscalation);
    record(
      "sla_config",
      "SLA rules",
      `${changed.length} rule${changed.length === 1 ? "" : "s"} updated; escalation thresholds saved.`,
    );
  }

  // PUT /api/admin/settings/
  function saveSettings(section, values) {
    setSettings((s) => ({ ...s, ...values }));
    record("settings", section, `${section} settings saved.`);
  }

  const value = {
    users,
    departments,
    areas,
    slaRules,
    escalation,
    settings,
    audit,
    createStaff,
    updateUser,
    setUserStatus,
    saveDepartment,
    setDepartmentActive,
    saveArea,
    setAreaActive,
    saveSla,
    saveSettings,
  };
  return <SuperAdminContext.Provider value={value}>{children}</SuperAdminContext.Provider>;
}

export const useSuperAdmin = () => useContext(SuperAdminContext);
