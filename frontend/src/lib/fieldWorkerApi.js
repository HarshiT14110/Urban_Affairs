import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { apiPage, apiRequest } from "@/lib/api";

export const assignmentQueue = "field-worker/assignments/";
export const taskRoute = "/field-worker/tasks/$id";
export const assignmentPath = (reference, suffix = "") =>
  `${assignmentQueue}${encodeURIComponent(reference)}/${suffix}`;
export const photoPath = (assignment, photo) =>
  assignmentPath(assignment, `evidence/${encodeURIComponent(photo)}/`);

const keys = (id) => ["field-worker", id];

export function workerPageSearch({ page }) {
  const value = Number(page);
  return { page: Number.isSafeInteger(value) && value > 0 ? value : 1 };
}

async function readWorkerList(path, options) {
  const rows = [];
  while (path) {
    const page = await apiPage(path, options);
    rows.push(...page.results);
    path = page.next;
  }
  return rows;
}

export function useWorkerQuery(path, { mode = "record", enabled = true } = {}) {
  const { user } = useAuth();
  const load = { record: apiRequest, page: apiPage, all: readWorkerList }[mode];
  return useQuery({
    queryKey: [...keys(user.id), path, mode],
    queryFn: ({ signal }) => load(path, { signal, cache: "no-store" }),
    enabled: enabled && user.role === "field_worker",
    retry: false,
    gcTime: 0,
  });
}

export function useWorkerPage(path, page = 1) {
  return useWorkerQuery(`${path}?page=${page}`, { mode: "page" });
}

export function useWorkerWrite() {
  const { user } = useAuth();
  const cache = useQueryClient();
  const locked = useRef(false);
  const refresh = () => cache.invalidateQueries({ queryKey: keys(user.id) });
  const mutation = useMutation({
    mutationFn: ({ path, body }) => apiRequest(path, { method: "POST", body, cache: "no-store" }),
    retry: false,
    gcTime: 0,
  });
  return {
    ...mutation,
    refresh,
    async send(path, body) {
      if (locked.current) return false;
      locked.current = true;
      try {
        await mutation.mutateAsync({ path, body });
        await refresh();
        return true;
      } catch (error) {
        if ([403, 404, 409].includes(error.status)) await refresh();
        return false;
      } finally {
        locked.current = false;
      }
    },
  };
}

const statusLabels = {
  offered: "New Assignment",
  accepted: "Accepted",
  in_progress: "In Progress",
  declined: "Declined",
  interrupted: "Interrupted",
  superseded: "Reassigned",
  submitted: "Submitted for Verification",
};

export const workerStatus = (status) => statusLabels[status] ?? "Status unavailable";
export const workerLocation = (task) => {
  if (task.status === "offered") return "Available after acceptance";
  if (!task.location) return "Location unavailable";
  return task.location.address || `Service area #${task.location.service_area}`;
};

export const photoLimits = { maxBytes: 5 * 1024 * 1024, maxCount: 20 };
export function validateWorkerPhoto(file) {
  if (!file || !file.size) return "Choose a non-empty JPG or PNG photo.";
  if (
    !["image/jpeg", "image/png"].includes(file.type) &&
    (file.type || !/\.(jpe?g|png)$/i.test(file.name))
  )
    return "Choose a JPG or PNG photo.";
  if (file.size > photoLimits.maxBytes) return "Choose a photo no larger than 5 MiB.";
  return "";
}
