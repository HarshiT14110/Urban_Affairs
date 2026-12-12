import { Link } from "@tanstack/react-router";
import { formatDateTime } from "@/data/citizenPortal";

// One notification row; used by the dashboard and the notification centre.
export function NotificationItem({ notification: n, onRead, readPending }) {
  const verification = n.kind === "resolution_verified";
  const unread = !n.read_at;
  const highlight = verification
    ? "border-periwinkle"
    : unread
      ? "border-charcoal"
      : "border-transparent";
  return (
    <li className={`border-l-4 px-5 py-4 ${highlight} ${unread ? "bg-sage/20" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="eyebrow text-charcoal/80">
          {verification ? "Resolution verified" : "Grievance update"}
        </span>
        {unread && (
          <span className="rounded-sm bg-charcoal px-1.5 text-[0.7rem] font-bold uppercase text-ivory">
            New
          </span>
        )}
        <span className="text-xs text-muted-foreground">{formatDateTime(n.created_at)}</span>
      </div>
      <p className="mt-1.5 text-[0.95rem]">{n.message}</p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link
          to="/citizen/grievances/$id"
          params={{ id: n.grievance }}
          className="font-semibold underline underline-offset-4"
        >
          {verification ? "Review resolution" : `View ${n.grievance}`}
        </Link>
        {unread && onRead && (
          <button
            type="button"
            disabled={readPending}
            onClick={() => onRead(n.id)}
            className="text-charcoal/70 underline underline-offset-4 hover:text-charcoal"
          >
            Mark as read
          </button>
        )}
      </div>
    </li>
  );
}
