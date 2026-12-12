import { cn } from "@/lib/utils";

// Newspaper-style section opener: a thick rule, numbered label, then the headline.
export function SectionHeader({ number, label, title, intro, dark = false, className }) {
  return (
    <header className={cn("border-t-2 pt-5", dark ? "border-ivory" : "border-charcoal", className)}>
      <div
        className={cn(
          "eyebrow flex justify-between",
          dark ? "text-ivory/70" : "text-muted-foreground",
        )}
      >
        <span>{label}</span>
        <span>No. {number}</span>
      </div>
      <div
        className={cn(
          "mt-8 grid gap-6",
          intro && "lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-16",
        )}
      >
        <h2 className="text-4xl sm:text-5xl lg:text-6xl">{title}</h2>
        {intro && (
          <p className={cn("max-w-md text-lg", dark ? "text-ivory/80" : "text-muted-foreground")}>
            {intro}
          </p>
        )}
      </div>
    </header>
  );
}
