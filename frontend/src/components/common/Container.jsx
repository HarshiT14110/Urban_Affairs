import { cn } from "@/lib/utils";

// Centred page-width wrapper used by every section.
export function Container({ className, children }) {
  return (
    <div className={cn("mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-12", className)}>
      {children}
    </div>
  );
}
