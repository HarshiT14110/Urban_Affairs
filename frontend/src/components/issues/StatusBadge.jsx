import { cn } from "@/lib/utils";

// Each public status gets one brand accent so the list can be scanned at a glance.
const STATUS_COLORS = {
  Received: "bg-ivory",
  Assigned: "bg-chartreuse",
  "In Progress": "bg-rose",
  Resolved: "bg-sage",
  Closed: "bg-charcoal",
  Reopened: "bg-rose",

  // Citizen portal statuses
  Pending: "bg-chartreuse",
  "Awaiting routing": "bg-chartreuse",
  Reviewed: "bg-periwinkle",
  "Awaiting Officer Verification": "bg-periwinkle",
  "Awaiting Verification": "bg-periwinkle",
  Rejected: "bg-destructive",
  Linked: "bg-ivory",

  // Staff portal statuses
  New: "bg-ivory",
  "Awaiting Review": "bg-chartreuse",
  Approved: "bg-periwinkle",
  "Resolution Submitted": "bg-sage",
  "Awaiting Citizen Verification": "bg-periwinkle",

  // Field worker task statuses
  "New Assignment": "bg-ivory",
  Accepted: "bg-periwinkle",
  "Submitted for Verification": "bg-chartreuse",
  "Rework Required": "bg-destructive",
  Verified: "bg-sage",
  Declined: "bg-charcoal",
  Reassigned: "bg-muted",
};

export function StatusBadge({ status, className }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm font-semibold", className)}>
      <span
        className={cn("h-2.5 w-2.5 rotate-45 ring-1 ring-charcoal/40", STATUS_COLORS[status])}
      />
      {status}
    </span>
  );
}
