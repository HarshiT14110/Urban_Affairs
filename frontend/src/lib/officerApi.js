import { useRef } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { apiPage, apiRequest } from "@/lib/api";
import { readCollection } from "@/lib/citizenApi";

export const officerDetail = "/officer/grievances/$id";
export const intakePath = "officer/grievances/intake/";
export const fieldworkPath = "officer/grievances/fieldwork/";
export const casePath = (id, suffix = "") => `grievances/${encodeURIComponent(id)}/${suffix}`;
export const evidencePath = (id) => `/api/v1/grievance-evidence/${encodeURIComponent(id)}/`;

const officerKey = (id) => ["officer", id];
export const pageSearch = ({ page }) => {
  const number = Number(page);
  return { page: Number.isSafeInteger(number) && number > 0 ? number : 1 };
};

export function useOfficerQuery(path, { enabled = true, mode = "record" } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...officerKey(user.id), path, mode],
    queryFn: ({ signal }) =>
      mode === "all"
        ? readCollection(path, signal)
        : (mode === "page" ? apiPage : apiRequest)(path, { signal }),
    enabled: enabled && user.role === "officer",
    // Department membership may change without a change to the Officer's user ID.
    gcTime: 0,
    retry: false,
  });
}

export function useOfficerPage(path, page = 1) {
  return useOfficerQuery(`${path}?page=${page}`, { mode: "page" });
}

export function useOfficerWrite() {
  const { user } = useAuth();
  const client = useQueryClient();
  const pending = useRef(false);
  const mutation = useMutation({
    mutationFn: ({ path, body }) => apiRequest(path, { method: "POST", body }),
    gcTime: 0,
    onSuccess: () => client.invalidateQueries({ queryKey: officerKey(user.id) }),
    onError: (error) => {
      if (error.status === 403 || error.status === 404)
        return client.invalidateQueries({ queryKey: officerKey(user.id) });
    },
  });
  const { mutateAsync } = mutation;
  return {
    ...mutation,
    submit(path, body) {
      if (pending.current) return;
      pending.current = true;
      void mutateAsync({ path, body })
        .catch(() => {})
        .finally(() => {
          pending.current = false;
        });
    },
    refresh() {
      mutation.reset();
      return client.invalidateQueries({ queryKey: officerKey(user.id) });
    },
  };
}

const statuses = {
  routing_unresolved: "Awaiting routing",
  intake_queued: "Awaiting Review",
  intake_reviewed: "Reviewed",
  intake_rejected: "Rejected",
  field_triage: "Awaiting assignment",
  field_offered: "Offered to worker",
  field_accepted: "Accepted",
  field_in_progress: "In Progress",
  awaiting_verification: "Awaiting Verification",
  awaiting_citizen: "Awaiting Citizen Verification",
  reopened: "Reopened",
  closed: "Closed",
};
export const statusLabel = (status) => statuses[status] ?? "Status unavailable";
export const eventLabel = (name) =>
  name.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());

export function assignmentMode(grievance, attempt) {
  const { status, fieldwork_anchor: anchor } = grievance;
  if (!anchor && !attempt && status === "intake_reviewed") return "offer";
  // Transfers can hide the latest attempt while older local attempts remain visible.
  // Django checks the current anchor and the reopened state under lock.
  if (status === "reopened" && anchor && attempt?.reference !== anchor) return "reassign";
  if (!anchor || (attempt && attempt.reference !== anchor)) return null;
  if (status === "reopened" && attempt?.status === "submitted") return "reassign";
  if (!attempt) return null;
  if (
    (status === "field_offered" && attempt.status === "offered") ||
    (status === "field_accepted" && attempt.status === "accepted") ||
    (status === "field_triage" && ["declined", "interrupted", "submitted"].includes(attempt.status))
  )
    return "reassign";
  return null;
}

export function useOfficerRows(rows) {
  const { user } = useAuth();
  const departments = useOfficerQuery("departments/", { mode: "all", enabled: rows.length > 0 });
  const areas = useOfficerQuery("service-areas/", { mode: "all", enabled: rows.length > 0 });
  const scopes = [
    ...new Set(
      rows
        .filter((row) => row.jurisdiction === row.handling_jurisdiction)
        .map((row) => row.jurisdiction),
    ),
  ];
  const categories = useQueries({
    queries: scopes.map((scope) => ({
      queryKey: [...officerKey(user.id), "categories", scope],
      queryFn: ({ signal }) =>
        readCollection(`jurisdictions/${scope}/grievance-categories/`, signal),
      retry: false,
    })),
  });
  return rows.map((row) => ({
    ...row,
    id: row.reference,
    submittedOn: row.created_at,
    status: statusLabel(row.status),
    systemPriority: row.priority,
    locality:
      areas.data?.find((area) => area.id === row.location?.service_area)?.name ??
      (row.location?.service_area
        ? `Service area #${row.location.service_area}`
        : "Location unavailable"),
    categoryLabel:
      categories[scopes.indexOf(row.jurisdiction)]?.data?.find(
        (option) => option.category === row.category,
      )?.name ?? `Category #${row.category}`,
    departmentLabel:
      departments.data?.find((department) => department.id === row.handling_department)?.name ??
      (row.handling_department
        ? `Department #${row.handling_department}`
        : "Department unavailable"),
    slaLabel: row.sla ? "Deadlines recorded" : "Not configured",
  }));
}
