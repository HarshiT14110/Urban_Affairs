import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/issues/StatusBadge";
import { categoryName } from "@/data/citizenPortal";
import { formatDate } from "@/data/issues";

// Small building blocks shared by the citizen portal pages.

export function PortalHeading({ eyebrow, title, children, actions }) {
  return (
    <div className="mb-8 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow text-muted-foreground">{eyebrow}</p>}
        <h1 className="mt-2 text-3xl sm:text-4xl">{title}</h1>
        {children && <p className="mt-3 max-w-2xl text-charcoal/75">{children}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, className, children }) {
  return (
    <section className={cn("rounded-sm border border-border bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="font-sans text-base font-semibold tracking-normal">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

// Note shown wherever an action only changes in-memory demo data.
export function DemoNote({ children, className }) {
  return (
    <p
      className={cn(
        "border-l-2 border-chartreuse bg-chartreuse/25 px-4 py-3 text-sm text-charcoal/80",
        className,
      )}
    >
      <strong className="font-semibold">Demonstration only.</strong> {children}
    </p>
  );
}

// Grievance list as a table on wide screens and stacked rows on phones.
export function GrievanceTable({ grievances, empty = "No grievances match these filters." }) {
  if (grievances.length === 0) {
    return <p className="px-5 py-10 text-center text-muted-foreground">{empty}</p>;
  }
  return (
    <>
      <table className="hidden w-full text-left text-sm xl:table">
        <thead className="eyebrow border-b border-border text-muted-foreground">
          <tr>
            <th className="px-5 py-3 font-semibold">Grievance ID</th>
            <th className="px-5 py-3 font-semibold">Issue</th>
            <th className="px-5 py-3 font-semibold">Category</th>
            <th className="px-5 py-3 font-semibold">Submitted</th>
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {grievances.map((g) => (
            <tr key={g.id} className="border-b border-border last:border-0">
              <td className="px-5 py-4 font-mono text-xs">{g.id}</td>
              <td className="px-5 py-4 font-medium">{g.title}</td>
              <td className="px-5 py-4 text-charcoal/75">
                {g.categoryLabel ?? categoryName(g.category)}
              </td>
              <td className="whitespace-nowrap px-5 py-4 text-charcoal/75">
                {formatDate(g.submittedOn)}
              </td>
              <td className="whitespace-nowrap px-5 py-4">
                <StatusBadge status={g.status} />
              </td>
              <td className="px-5 py-4 text-right">
                <ViewLink id={g.id} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-border xl:hidden">
        {grievances.map((g) => (
          <li key={g.id} className="px-5 py-4">
            <p className="font-mono text-xs text-muted-foreground">
              {g.id} · {formatDate(g.submittedOn)}
            </p>
            <p className="mt-1 font-medium">{g.title}</p>
            <p className="mt-1 text-sm text-charcoal/75">
              {g.categoryLabel ?? categoryName(g.category)}
            </p>
            <div className="mt-3 flex items-center justify-between gap-3">
              <StatusBadge status={g.status} />
              <ViewLink id={g.id} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function ViewLink({ id }) {
  return (
    <Link
      to="/citizen/grievances/$id"
      params={{ id }}
      className="whitespace-nowrap text-sm font-semibold underline underline-offset-4 hover:text-charcoal/70"
    >
      View details
    </Link>
  );
}
