import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/common/Button";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { NotificationItem } from "@/components/portal/NotificationItem";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { apiRequest } from "@/lib/api";
import { citizenKey, fieldError, useCitizenQuery } from "@/lib/citizenApi";

export const Route = createFileRoute("/citizen/notifications")({
  head: () => ({ meta: [{ title: "Notifications — Citizen portal · Urban Affairs" }] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { user } = useAuth();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);
  const query = useCitizenQuery(page === 1 ? "notifications/" : `notifications/?page=${page}`, {
    page: true,
  });
  const read = useMutation({
    mutationFn: (id) => apiRequest(`notifications/${id}/read/`, { method: "POST", body: {} }),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: citizenKey(user.id),
        predicate: ({ queryKey }) =>
          queryKey[2] === "notifications/" || queryKey[2]?.startsWith("notifications/?"),
      }),
  });
  const rows = query.isSuccess ? query.data.results : [];
  const visible = showUnreadOnly ? rows.filter((row) => !row.read_at) : rows;

  return (
    <>
      <PortalHeading eyebrow="Citizen portal" title="Notifications">
        Status updates and verification requests for your grievances.
      </PortalHeading>
      <div className="mb-4 flex gap-2" role="group" aria-label="Show notifications on this page">
        {[
          ["All", false],
          ["Unread", true],
        ].map(([label, value]) => (
          <button
            key={label}
            type="button"
            aria-pressed={showUnreadOnly === value}
            onClick={() => setShowUnreadOnly(value)}
            className={`rounded-sm border px-4 py-2 text-sm font-semibold ${showUnreadOnly === value ? "border-charcoal bg-charcoal text-ivory" : "border-border hover:border-charcoal"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <Panel>
        <QueryFeedback
          query={query}
          loading="Loading notifications…"
          failure="Could not load notifications."
        />
        {read.isError && (
          <p className="px-5 pt-4 text-sm text-destructive" role="alert">
            {fieldError(read.error.data) || "Could not mark the notification as read. Try again."}
          </p>
        )}
        {query.isSuccess &&
          (visible.length ? (
            <ul className="divide-y divide-border">
              {visible.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onRead={(id) => read.mutate(id)}
                  readPending={read.isPending}
                />
              ))}
            </ul>
          ) : (
            <p className="px-5 py-10 text-center text-muted-foreground">
              {showUnreadOnly
                ? "No unread notifications on this page."
                : "No notifications on this page."}
            </p>
          ))}
      </Panel>
      {(page > 1 || query.data?.next) && (
        <nav aria-label="Notification pages" className="mt-4 flex items-center gap-4">
          <Button variant="secondary" onClick={() => setPage(page - 1)} disabled={page === 1}>
            Previous
          </Button>
          <span>Page {page}</span>
          <Button
            variant="secondary"
            onClick={() => setPage(page + 1)}
            disabled={!query.data?.next}
          >
            Next
          </Button>
        </nav>
      )}
    </>
  );
}
