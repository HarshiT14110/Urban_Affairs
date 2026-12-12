import { useQueries, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { apiPage, apiRequest } from "@/lib/api";

export const grievancePath = (reference, suffix = "") =>
  `grievances/${encodeURIComponent(reference)}/${suffix}`;

export const citizenKey = (userId, ...parts) => ["citizen", userId, ...parts];

export function useCitizenQuery(path, { enabled = true, page = false, all = false } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: citizenKey(user?.id, path),
    queryFn: ({ signal }) =>
      all ? readCollection(path, signal) : (page ? apiPage : apiRequest)(path, { signal }),
    enabled: Boolean(user?.id && path && enabled),
    retry: false,
  });
}

const categoriesPath = (jurisdiction) => `jurisdictions/${jurisdiction}/grievance-categories/`;
export { categoriesPath };

export function useGrievanceCategories(rows) {
  const { user } = useAuth();
  return useQueries({
    queries: [...new Set(rows.map((row) => row.jurisdiction))].map((jurisdiction) => ({
      queryKey: citizenKey(user?.id, categoriesPath(jurisdiction)),
      queryFn: ({ signal }) => readCollection(categoriesPath(jurisdiction), signal),
      enabled: Boolean(user?.id),
      retry: false,
    })),
    combine: (queries) => queries.flatMap((query) => query.data ?? []),
  });
}

export async function readCollection(path, signal) {
  const results = [];
  while (path) {
    const page = await apiPage(path, { signal });
    results.push(...page.results);
    path = page.next;
  }
  return results;
}

export function duplicateDecision(reference, target, signal) {
  return apiRequest(grievancePath(reference, "duplicate-decision/"), {
    method: "POST",
    body: target ? { action: "link", target } : { action: "continue" },
    signal,
  });
}

export function resolutionResponse(reference, verification, reason) {
  return apiRequest(
    grievancePath(reference, reason ? "resolution/reject/" : "resolution/confirm/"),
    {
      method: "POST",
      body: reason
        ? { expected_verification: verification, reason }
        : { expected_verification: verification },
    },
  );
}

export async function uploadEvidence(file, signal) {
  const body = new FormData();
  body.append("file", file);
  return apiRequest("grievance-evidence/", { method: "POST", body, signal });
}

export function fieldError(data) {
  if (typeof data === "string") return data;
  if (data && typeof data === "object")
    return Object.values(data).map(fieldError).filter(Boolean).join(" ");
  return "";
}

const STATUS = {
  routing_unresolved: "Awaiting routing",
  intake_queued: "Awaiting Review",
  intake_reviewed: "Reviewed",
  intake_rejected: "Rejected",
  field_in_progress: "In Progress",
  awaiting_verification: "Awaiting Officer Verification",
  awaiting_citizen: "Awaiting Citizen Verification",
  reopened: "Reopened",
  closed: "Closed",
};

export function grievanceRow(row, categories = []) {
  return {
    ...row,
    id: row.reference,
    submittedOn: row.created_at,
    status: STATUS[row.status] ?? "Status unavailable",
    categoryLabel:
      categories.find((entry) => entry.category === row.category)?.name ??
      `Category ${row.category}`,
  };
}

// Use the labels of Citizen-visible events rather than rendering arbitrary audit messages.
const EVENTS = {
  submitted: "Grievance submitted",
  duplicate_evaluated: "Checked for possible duplicates",
  duplicate_linked: "Linked to a possible duplicate",
  duplicate_declined: "Kept as a separate grievance",
  routing_unresolved: "Awaiting routing",
  routed: "Routed to a department",
  sla_started: "Service deadlines set",
  sla_unconfigured: "Service deadlines unavailable",
  intake_reviewed: "Intake reviewed",
  intake_rejected: "Submission rejected",
  field_work_started: "Field work started",
  field_completion_submitted: "Work submitted for Officer verification",
  resolution_verified: "Resolution verified",
  resolution_confirmed: "Resolution confirmed and grievance closed",
  resolution_rejected: "Grievance reopened",
};

export function citizenEvent(event) {
  return { ...event, label: EVENTS[event.kind] ?? "Grievance updated" };
}
