import { Link } from "@tanstack/react-router";
import primaryLogo from "@/assets/urban-affairs-primary.png";

// Two-column frame for sign-in pages: form on the left, captioned photograph on the right.
export function AuthLayout({ label, title, intro, image, imageAlt, caption, children }) {
  return (
    <div className="mx-auto grid w-full max-w-7xl lg:grid-cols-2">
      <div className="px-5 py-12 sm:px-8 lg:px-12 lg:py-16">
        <div className="mx-auto max-w-md">
          <Link to="/" aria-label="Urban Affairs home">
            <img
              src={primaryLogo}
              alt="Urban Affairs"
              width={110}
              height={60}
              className="h-16 w-auto"
            />
          </Link>
          <p className="eyebrow mt-10 border-t-2 border-charcoal pt-4 text-muted-foreground">
            {label}
          </p>
          <h1 className="mt-5 text-4xl sm:text-5xl">{title}</h1>
          {intro && <p className="mt-4 text-lg text-charcoal/80">{intro}</p>}
          <div className="mt-10">{children}</div>
        </div>
      </div>
      <figure className="hidden px-12 py-16 lg:block lg:border-l lg:border-border">
        <div className="sticky top-28">
          <img
            src={image}
            alt={imageAlt}
            width={1200}
            height={912}
            className="aspect-[4/5] w-full object-cover"
          />
          <figcaption className="caption mt-4">{caption}</figcaption>
        </div>
      </figure>
    </div>
  );
}

// Banner reminding testers that sign-in here is a demonstration.
export function DemoNotice({ children }) {
  return (
    <p className="border-l-4 border-chartreuse bg-card p-4 text-sm text-charcoal/85">{children}</p>
  );
}
