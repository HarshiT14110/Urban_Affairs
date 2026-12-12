import { Link } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { getCategory } from "@/data/categories";
import { formatDate } from "@/data/issues";

// Article-style summary of one grievance, linking to its detail page.
export function IssueCard({ issue }) {
  const category = getCategory(issue.category);
  return (
    <Link
      to="/issues/$id"
      params={{ id: issue.id }}
      className="group flex flex-col border-t border-charcoal pt-4"
    >
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="eyebrow text-muted-foreground">{category?.name}</span>
        <span className="font-mono text-xs text-muted-foreground">{issue.id}</span>
      </div>
      <div className="mt-4 overflow-hidden">
        <img
          src={issue.images[0]}
          alt={issue.title}
          width={1200}
          height={912}
          loading="lazy"
          className="aspect-[3/2] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
        />
      </div>
      <h3 className="mt-4 text-2xl group-hover:underline group-hover:underline-offset-4">
        {issue.title}
      </h3>
      <p className="mt-2 flex items-center gap-1.5 text-base text-charcoal/75">
        <MapPin className="h-4 w-4 shrink-0" /> {issue.locality}, {issue.city}
      </p>
      <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
        <StatusBadge status={issue.status} />
        <span className="text-sm text-muted-foreground">{formatDate(issue.submittedOn)}</span>
      </div>
    </Link>
  );
}
