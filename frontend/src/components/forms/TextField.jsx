import { cn } from "@/lib/utils";

// Shared input styling, exported for selects and textareas too.
export const inputClass = (hasError) =>
  cn(
    "w-full rounded-sm border bg-card px-4 py-3 text-base outline-hidden transition-colors focus:border-charcoal",
    hasError ? "border-destructive" : "border-input",
  );

// Label + control + error message. Pass `as="select"` or `as="textarea"` for other controls.
export function TextField({
  id,
  label,
  error,
  hint,
  as: Control = "input",
  className,
  children,
  ...props
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="eyebrow mb-2 block text-charcoal/80">
        {label}
      </label>
      <Control
        id={id}
        name={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={inputClass(error)}
        {...props}
      >
        {children}
      </Control>
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  );
}

export function FieldMessage({ id, error, hint }) {
  if (error)
    return (
      <p id={`${id}-error`} className="mt-2 text-sm text-destructive">
        {error}
      </p>
    );
  if (hint) return <p className="mt-2 text-sm text-muted-foreground">{hint}</p>;
  return null;
}
