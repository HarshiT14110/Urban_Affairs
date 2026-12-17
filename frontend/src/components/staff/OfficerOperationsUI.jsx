import { Link } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { QueryFeedback } from "@/components/portal/CitizenApiUI";
import { Panel } from "@/components/portal/PortalUI";
import { HistoryList, StaffGrievanceTable } from "@/components/staff/StaffUI";
import { formatDateTime } from "@/data/citizenPortal";
import { fieldError } from "@/lib/citizenApi";
import {
  casePath,
  eventLabel,
  officerDetail,
  useOfficerQuery,
  useOfficerRows,
  useOfficerWrite,
} from "@/lib/officerApi";

export function OfficerFeedback({ query, label }) {
  const forbidden = [403, 404].includes(query.error?.status);
  return (
    <QueryFeedback
      query={query}
      loading={`Loading ${label}…`}
      failure={
        forbidden
          ? `You do not have access to ${label}, or the record is no longer available.`
          : `Could not load ${label}.`
      }
    />
  );
}

export function OfficerPageNav({ page, next, onPage }) {
  if (page < 2 && !next) return null;
  return (
    <nav aria-label="Queue pages" className="mt-5 flex items-center gap-4">
      <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span>Page {page}</span>
      <Button variant="secondary" disabled={!next} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </nav>
  );
}

export function OfficerQueue({ query, label, page, onPage, empty }) {
  const rows = useOfficerRows(query.isSuccess ? query.data.results : []);
  return (
    <>
      {query.isSuccess && (
        <p className="mb-3 text-sm text-muted-foreground">{query.data.count} grievances</p>
      )}
      <Panel>
        <OfficerFeedback query={query} label={label} />
        {query.isSuccess &&
          (rows.length ? (
            <StaffGrievanceTable grievances={rows} detailTo={officerDetail} showSla />
          ) : (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">{empty}</p>
          ))}
      </Panel>
      <OfficerPageNav page={page} next={query.isSuccess && query.data.next} onPage={onPage} />
    </>
  );
}

export function OfficerActionFeedback({ write, success }) {
  if (write.isSuccess)
    return (
      <p role="status" className="border-l-4 border-charcoal bg-sage/40 p-3 text-sm">
        {success}
      </p>
    );
  if (!write.isError) return null;
  return (
    <div role="alert" className="space-y-2 border-l-4 border-destructive bg-card p-3 text-sm">
      <p>{Array.isArray(write.error.data) ? fieldError(write.error.data) : write.error.message}</p>
      {write.error.status === 409 && (
        <button
          type="button"
          className="font-semibold underline underline-offset-4"
          onClick={write.refresh}
        >
          Refresh workflow
        </button>
      )}
    </div>
  );
}

export function OfficerFieldError({ write, name }) {
  const message = fieldError(write.error?.data?.[name]);
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

export function OfficerHistory({ reference }) {
  const query = useOfficerQuery(casePath(reference, "history/"), { mode: "all" });
  const entries = query.isSuccess
    ? query.data.map((event) => ({
        date: event.created_at,
        actor: event.actor_name || (event.actor_role ? eventLabel(event.actor_role) : "System"),
        type: event.kind,
        note: [
          eventLabel(event.kind),
          event.message,
          event.verification?.summary,
          event.resolution?.reason && event.resolution.reason !== event.message
            ? event.resolution.reason
            : null,
        ]
          .filter(Boolean)
          .join(" · "),
      }))
    : [];
  return (
    <Panel title="Activity history">
      <OfficerFeedback query={query} label="grievance history" />
      {query.isSuccess && (
        <div className="p-5">
          {entries.length ? (
            <HistoryList history={entries} />
          ) : (
            <p className="text-sm text-muted-foreground">No history recorded.</p>
          )}
        </div>
      )}
    </Panel>
  );
}

function NotificationRow({ notification, compact }) {
  const write = useOfficerWrite();
  const unread = !notification.read_at;
  return (
    <li
      className={`border-l-4 px-5 py-4 ${unread ? "border-charcoal bg-sage/20" : "border-transparent"}`}
    >
      <p className="text-xs text-muted-foreground">
        {formatDateTime(notification.created_at)}
        {unread && " · New"}
      </p>
      <p className="my-1.5 text-sm">{notification.message}</p>
      <div className="flex flex-wrap gap-4 text-sm">
        <Link
          to={officerDetail}
          params={{ id: notification.grievance }}
          className="font-semibold underline underline-offset-4"
        >
          View grievance
        </Link>
        {!compact && unread && (
          <button
            type="button"
            className="underline underline-offset-4"
            disabled={write.isPending}
            onClick={() => write.submit(`notifications/${notification.id}/read/`, {})}
          >
            Mark as read
          </button>
        )}
      </div>
      {write.isError && <OfficerActionFeedback write={write} />}
    </li>
  );
}

export function OfficerInbox({ query, compact = false }) {
  return (
    <>
      <OfficerFeedback query={query} label="notifications" />
      {query.isSuccess &&
        (query.data.results.length ? (
          <ul className="divide-y divide-border">
            {(compact ? query.data.results.slice(0, 5) : query.data.results).map((entry) => (
              <NotificationRow key={entry.id} notification={entry} compact={compact} />
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">No notifications.</p>
        ))}
    </>
  );
}
