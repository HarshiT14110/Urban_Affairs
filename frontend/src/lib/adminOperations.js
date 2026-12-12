import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { apiPage, apiRequest } from "@/lib/api";
import { readCollection } from "@/lib/citizenApi";

export const reviewQueues = {
  all: ["All grievances", "grievances/"],
  routing: ["Unresolved routing", "admin/grievances/unresolved-routing/"],
  sla: ["SLA review", "admin/grievances/sla-review/"],
  reopened: ["Reopened scope review", "admin/grievances/reopened-scope-review/"],
};

export const staffRoles = {
  officer: "Officer",
  field_worker: "Field Worker",
  administrator: "Administrator",
};

const key = (id) => ["administrator-operations", id];

export function useAdminOperation(path, mode = "all", enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...key(user?.id), path, mode],
    enabled: user?.role === "administrator" && Boolean(path) && enabled,
    queryFn: ({ signal }) =>
      mode === "all"
        ? readCollection(path, signal)
        : (mode === "page" ? apiPage : apiRequest)(path, { signal, cache: "no-store" }),
    retry: false,
  });
}

export function useAdminWrite() {
  const { user, refreshSession } = useAuth();
  const client = useQueryClient();
  const lock = useRef(false);
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: key(user.id) }),
      client.invalidateQueries({ queryKey: ["administrator-dashboard", user.id] }),
    ]);
  const mutation = useMutation({
    mutationFn: ({ path, body, responseType }) =>
      apiRequest(path, { method: "POST", body, responseType }),
    onSuccess: (_, { path }) => {
      if (path === `staff/${user.id}/role/` || path === `staff/${user.id}/deactivate/`) {
        return refreshSession(undefined, { clearIdentity: true });
      }
      return refresh();
    },
    retry: false,
  });
  return {
    ...mutation,
    refresh,
    async send(path, body = {}, responseType) {
      if (lock.current) return null;
      lock.current = true;
      try {
        return { data: await mutation.mutateAsync({ path, body, responseType }) };
      } catch {
        return null;
      } finally {
        lock.current = false;
      }
    },
  };
}
