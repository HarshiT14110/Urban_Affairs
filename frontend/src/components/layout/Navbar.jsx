import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { Container } from "@/components/common/Container";
import { Button } from "@/components/common/Button";
import { useAuth } from "@/auth/AuthContext";
import { ROLES } from "@/auth/roles";
import primaryLogo from "@/assets/urban-affairs-primary.png";

// Public site links, shared with the footer.
export const NAV_LINKS = [
  { label: "Explore Issues", to: "/explore-issues" },
  { label: "How It Works", to: "/how-it-works" },
  { label: "Categories", to: "/categories" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, signOut, signingOut } = useAuth();
  // Account links: Login/Register for guests, the user's portal and Log out when signed in
  const accountLinks = user
    ? [{ label: "My portal", to: ROLES[user.role].home }]
    : [
        { label: "Log in", to: "/login" },
        { label: "Register", to: "/register" },
      ];

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-ivory/95 backdrop-blur-sm">
      <Container className="flex h-20 items-center justify-between">
        <Link to="/" aria-label="Urban Affairs home" className="shrink-0">
          <img
            src={primaryLogo}
            alt="Urban Affairs"
            width={110}
            height={60}
            className="h-12 w-auto"
          />
        </Link>

        <nav className="hidden items-center gap-7 xl:gap-9 lg:flex" aria-label="Main">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              activeProps={{ className: "text-charcoal underline underline-offset-8" }}
              className="text-[0.95rem] font-medium text-charcoal/80 transition-colors hover:text-charcoal"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-5">
          <div className="hidden items-center gap-5 border-l border-border pl-5 lg:flex">
            {accountLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-[0.95rem] font-semibold text-charcoal hover:underline"
              >
                {link.label}
              </Link>
            ))}
            {user && (
              <button
                type="button"
                onClick={signOut}
                disabled={signingOut}
                className="text-[0.95rem] font-semibold text-charcoal hover:underline"
              >
                Log out
              </button>
            )}
          </div>
          <Button to="/report" className="hidden sm:inline-flex">
            Report an Issue
          </Button>
          <button
            type="button"
            className="p-2 lg:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </Container>

      {menuOpen && (
        <nav className="border-t border-border bg-ivory lg:hidden" aria-label="Mobile">
          <Container className="flex flex-col py-4">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMenuOpen(false)}
                className="border-b border-border py-4 font-serif text-2xl"
              >
                {link.label}
              </Link>
            ))}
            {accountLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMenuOpen(false)}
                className="border-b border-border py-4 text-lg font-semibold"
              >
                {link.label}
              </Link>
            ))}
            {user && (
              <button
                type="button"
                onClick={async () => {
                  if (await signOut()) setMenuOpen(false);
                }}
                disabled={signingOut}
                className="border-b border-border py-4 text-left text-lg font-semibold"
              >
                Log out
              </button>
            )}
            <Button to="/report" className="mt-6" onClick={() => setMenuOpen(false)}>
              Report an Issue
            </Button>
          </Container>
        </nav>
      )}
    </header>
  );
}
