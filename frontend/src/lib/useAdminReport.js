import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { apiPage, apiRequest } from "@/lib/api";

export function useAdminReport(resource, filters) {
  const { user } = useAuth();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value && value !== "all") params.set(key, value);
  }
  const path = "admin/" + resource + "/" + (params.size ? "?" + params : "");
  const request = resource === "audit-logs" ? apiPage : apiRequest;
  return useQuery({
    queryKey: ["admin-report", user.id, path],
    queryFn: ({ signal }) => request(path, { signal, cache: "no-store" }),
    retry: false,
    gcTime: 0,
  });
}
