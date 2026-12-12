import { formatDateTime } from "@/data/citizenPortal";
import { citizenEvent } from "@/lib/citizenApi";

export function WorkflowTimeline({ events }) {
  if (!events.length) return <p className="text-muted-foreground">No history is available yet.</p>;
  return (
    <ol aria-label="Grievance timeline">
      {events.map((event, index) => {
        const entry = citizenEvent(event);
        const warning = entry.kind === "intake_rejected" || entry.kind === "resolution_rejected";
        return (
          <li
            key={index}
            className="relative border-l-2 border-charcoal pb-6 pl-6 last:pb-2"
            data-state="completed"
          >
            <span
              className={`absolute -left-[7px] top-1 h-3 w-3 rotate-45 ${warning ? "bg-rose ring-1 ring-charcoal" : "bg-charcoal"}`}
            />
            <p className="text-xs text-muted-foreground">{formatDateTime(entry.created_at)}</p>
            <p className="mt-0.5 font-semibold">{entry.label}</p>
          </li>
        );
      })}
    </ol>
  );
}
