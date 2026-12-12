import { Link } from "@tanstack/react-router";
import { Container } from "@/components/common/Container";
import { NAV_LINKS } from "@/components/layout/Navbar";
import lightLogo from "@/assets/urban-affairs-light.png";
import monogram from "@/assets/urban-affairs-monogram.png";

const CITIZEN_LINKS = [
  { label: "Report an Issue", to: "/report" },
  { label: "Browse grievances", to: "/explore-issues" },
];

export function Footer() {
  return (
    <footer className="bg-charcoal text-ivory">
      <Container className="grid gap-12 py-20 md:grid-cols-[1.6fr_1fr_1fr] md:gap-16">
        <div>
          <img
            src={lightLogo}
            alt="Urban Affairs"
            width={200}
            height={109}
            loading="lazy"
            className="h-24 w-auto"
          />
          <p className="mt-8 max-w-sm font-serif text-2xl italic leading-snug text-ivory/90">
            The City Has Issues. Let's Get Them Sorted.
          </p>
        </div>
        <FooterColumn title="Platform" links={NAV_LINKS} />
        <FooterColumn title="Citizens" links={CITIZEN_LINKS} />
      </Container>
      <div className="border-t border-ivory/15">
        <Container className="flex flex-col items-start justify-between gap-4 py-6 text-sm text-ivory/70 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <img
              src={monogram}
              alt=""
              width={28}
              height={28}
              loading="lazy"
              className="h-7 w-7 rounded-sm"
            />
            <span>© {new Date().getFullYear()} Urban Affairs. Built for Indian cities.</span>
          </div>
          <span>Civic grievance reporting & resolution</span>
        </Container>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }) {
  return (
    <div>
      <p className="eyebrow text-sage">{title}</p>
      <ul className="mt-6 space-y-4 border-t border-ivory/15 pt-6">
        {links.map((link) => (
          <li key={link.to}>
            <Link
              to={link.to}
              className="text-base text-ivory/85 transition-colors hover:text-ivory"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
