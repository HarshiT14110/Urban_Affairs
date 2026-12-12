import { createContext, useContext, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import {
  DEPARTMENTS,
  OFFICERS,
  STAFF_GRIEVANCES,
  STAFF_NOTIFICATIONS,
  addHours,
  findById,
  personName,
} from "@/data/staffPortal";

// DEMO permission model: which actions each staff role may take in the interface.
// Django will enforce the real permissions; this only decides which controls are shown.
export const PERMISSIONS = {
  department_admin: ["review", "assign", "reassign", "escalate", "view_all"],
  officer: ["verify_evidence", "request_rework", "reassign_worker"],
};

const StaffPortalContext = createContext(null);

// In-memory staff workflow state for one portal session; lost on reload.
// Each action notes the Django endpoint it will call later.
export function StaffPortalProvider({ children }) {
  const { user } = useAuth();
  const [grievances, setGrievances] = useState(STAFF_GRIEVANCES);
  const [notifications, setNotifications] = useState(STAFF_NOTIFICATIONS[user.role] ?? []);
  const officer = OFFICERS.find((o) => o.name === user.name); // the signed-in officer, if any

  const can = (action) => PERMISSIONS[user.role]?.includes(action) ?? false;
  const now = () => new Date().toISOString().slice(0, 19);
  const event = (type, note, actor = user.name) => ({ date: now(), actor, type, note });

  const update = (id, change) =>
    setGrievances((list) =>
      list.map((g) => {
        if (g.id !== id) return g;
        const { events, ...fields } = change(g); // `events` are appended to the activity history
        return { ...g, ...fields, history: [...g.history, ...events] };
      }),
    );

  // POST /api/staff/grievances/:id/approve/
  function approve(id, { category, priority, department }) {
    update(id, () => ({
      status: "Approved",
      category,
      systemPriority: priority,
      department,
      events: [
        event(
          "approved",
          `Approved as ${priority} priority for ${findById(DEPARTMENTS, department).name}.`,
        ),
      ],
    }));
  }

  // POST /api/staff/grievances/:id/reject/
  function reject(id, reason) {
    update(id, () => ({
      status: "Rejected",
      rejectionReason: reason,
      events: [
        event("rejected", `Rejected: ${reason}`),
        event(
          "citizen_notified",
          "Rejection notice with reason shown to the citizen (simulated).",
          "System",
        ),
      ],
    }));
  }

  // POST /api/staff/grievances/:id/assign/  (also used for reassignment)
  function assign(id, { department, officerId, workerId, area, date, notes }) {
    update(id, (g) => {
      const reassign = Boolean(g.officerId);
      const start = date || now();
      return {
        department,
        officerId,
        workerId,
        locality: area || g.locality,
        status: reassign ? g.status : "Assigned",
        sla: g.sla ?? {
          start,
          targetHours: findById(DEPARTMENTS, department).slaHours,
          deadline: addHours(start, findById(DEPARTMENTS, department).slaHours),
          escalation: null,
        },
        events: [
          event(
            reassign ? "reassigned" : "assigned",
            `${reassign ? "Reassigned" : "Assigned"} to ${personName(officerId)} · field worker ${personName(workerId)}.${notes ? ` Note: ${notes}` : ""}`,
          ),
        ],
      };
    });
  }

  // POST /api/staff/grievances/:id/escalate/
  function escalate(id, { reason, remarks, to }) {
    update(id, (g) => ({
      sla: { ...g.sla, escalation: { reason, remarks, to, date: now(), by: user.name } },
      events: [event("escalated", `Escalated to ${to}: ${reason}. ${remarks}`)],
    }));
  }

  // POST /api/staff/grievances/:id/verify-evidence/
  function approveEvidence(id) {
    update(id, () => ({
      status: "Awaiting Citizen Verification",
      events: [
        event("evidence_approved", "Officer approved the resolution evidence."),
        event(
          "citizen_notified",
          "Resolution verification request sent to the citizen (simulated).",
          "System",
        ),
      ],
    }));
  }

  // POST /api/staff/grievances/:id/rework/
  function requestRework(id, remarks) {
    update(id, () => ({
      status: "In Progress",
      events: [event("rework", `Rework requested: ${remarks}`)],
    }));
  }

  const markRead = (id) =>
    setNotifications((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
  const markAllRead = () => setNotifications((list) => list.map((n) => ({ ...n, read: true })));

  // Officers see only grievances assigned to them; admins see the whole zone.
  const visible = can("view_all")
    ? grievances
    : grievances.filter((g) => g.officerId === officer?.id);

  const value = {
    role: user.role,
    officer,
    can,
    grievances: visible,
    getGrievance: (id) => visible.find((g) => g.id === id),
    approve,
    reject,
    assign,
    escalate,
    approveEvidence,
    requestRework,
    notifications,
    markRead,
    markAllRead,
    unreadCount: notifications.filter((n) => !n.read).length,
  };
  return <StaffPortalContext.Provider value={value}>{children}</StaffPortalContext.Provider>;
}

export function useStaffPortal() {
  return useContext(StaffPortalContext);
}
