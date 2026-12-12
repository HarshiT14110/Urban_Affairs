import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

// Shared button styles. "variant" picks the look; pass `to` for in-app navigation.
const VARIANTS = {
  primary: "bg-charcoal text-ivory hover:bg-charcoal/85",
  secondary: "border border-charcoal text-charcoal hover:bg-charcoal hover:text-ivory",
  light: "bg-ivory text-charcoal hover:bg-sage",
  outlineLight: "border border-ivory/60 text-ivory hover:bg-ivory hover:text-charcoal",
};

export function Button({ to, variant = "primary", className, children, ...props }) {
  const classes = cn(
    "inline-flex items-center justify-center gap-2 rounded-sm px-6 py-3.5 text-sm font-semibold tracking-wide transition-colors duration-300",
    VARIANTS[variant],
    className,
  );
  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={classes} {...props}>
      {children}
    </button>
  );
}
