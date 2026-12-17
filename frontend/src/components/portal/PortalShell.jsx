import { useState } from "react";
import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { Bell, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { ROLES } from "@/auth/roles";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PortalPlaceholder } from "@/components/portal/PortalPlaceholder";
import lightLogo from "@/assets/urban-affairs-light.png";

// Route navigation follows the session role. Django authorizes API requests.
export function RoleGate({ role, children }) {
  const { user, ready } = useAuth();
  if (!ready || user?.role !== role) {
    return (
      <>
        <Navbar />
        <main>
          <PortalPlaceholder role={role} />
        </main>
        <Footer />
      </>
    );
  }
  return children;
}

// Shared app shell for every portal: sidebar (drawer on small screens), top bar and page outlet.
// `links` is the role's own navigation: [{ label, to, icon }].
export function PortalShell({ portalLabel, links, notificationsTo, unreadCount = 0 }) {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-ivory lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 bg-charcoal/40 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-charcoal text-ivory transition-transform lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}
        aria-label={portalLabel}
      >
        <div className="flex h-20 items-center justify-between border-b border-ivory/15 px-6">
          <Link to="/" aria-label="Urban Affairs home">
            <img src={lightLogo} alt="Urban Affairs" className="h-10 w-auto" />
          </Link>
          <button
            type="button"
            className="p-1 lg:hidden"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="eyebrow px-6 pt-6 text-ivory/60">{portalLabel}</p>
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {links.map(({ label, to, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMenuOpen(false)}
              className="mb-1 flex items-center gap-3 rounded-sm border-l-2 border-transparent px-3 py-2.5 text-[0.95rem] text-ivory/80 transition-colors hover:bg-ivory/10 hover:text-ivory"
              activeProps={{ className: "!border-sage bg-ivory/10 !text-ivory font-semibold" }}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">{label}</span>
              {to === notificationsTo && unreadCount > 0 && (
                <span className="rounded-sm bg-sage px-1.5 text-xs font-bold text-charcoal">
                  {unreadCount}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <LogoutButton className="mx-3 mb-6 flex items-center gap-3 rounded-sm px-3 py-2.5 text-[0.95rem] text-ivory/80 hover:bg-ivory/10 hover:text-ivory" />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-ivory/95 px-5 backdrop-blur-sm sm:px-8">
          <button
            type="button"
            className="-ml-1 p-1 lg:hidden"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="h-6 w-6" />
          </button>
          <Link
            to="/"
            className="hidden text-sm text-muted-foreground hover:text-charcoal sm:block"
          >
            ← Public site
          </Link>
          <div className="ml-auto flex items-center gap-4">
            <Link
              to={notificationsTo}
              className="relative p-1"
              aria-label={`Notifications, ${unreadCount} unread`}
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-destructive" />
              )}
            </Link>
            <Link
              to={ROLES[user.role].home.replace("/dashboard", "/profile")}
              aria-label="My profile"
              className="flex items-center gap-2 border-l border-border pl-4"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-sage text-sm font-bold">
                {user.name
                  .split(" ")
                  .map((part) => part[0])
                  .join("")}
              </span>
              <span className="hidden text-sm font-semibold sm:block">{user.name}</span>
            </Link>
          </div>
        </header>
        <main className="flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function LogoutButton({ className }) {
  const { signOut, signingOut } = useAuth();
  const navigate = useNavigate();
  const logOut = async () => {
    if (await signOut()) await navigate({ to: "/", replace: true });
  };
  return (
    <button type="button" onClick={logOut} disabled={signingOut} className={className}>
      <LogOut className="h-4 w-4" /> Logout
    </button>
  );
}
