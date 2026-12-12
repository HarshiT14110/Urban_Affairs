import { Navigate, useRouterState } from "@tanstack/react-router";
import { Container } from "@/components/common/Container";
import { Button } from "@/components/common/Button";
import { useAuth } from "@/auth/AuthContext";
import { ROLES } from "@/auth/roles";

export function PortalPlaceholder({ role }) {
  const { user, ready, sessionError, refreshSession, signOut, signingOut } = useAuth();
  const portal = ROLES[role];
  const requestedPath = useRouterState({ select: (state) => state.location.href });

  if (!ready) return <Container className="min-h-[60vh] py-24" />;
  if (sessionError) {
    return (
      <Container className="py-24 text-center">
        <p role="alert" className="mb-5">
          Could not check your session. Please try again.
        </p>
        <Button onClick={() => refreshSession()}>Try again</Button>
      </Container>
    );
  }
  if (!user) return <Navigate to="/login" search={{ redirect: requestedPath }} replace />;

  const allowed = user.role === role;
  return (
    <Container className="py-24 lg:py-32">
      <div className="mx-auto max-w-2xl border-t-2 border-charcoal pt-6 text-center">
        <p className="eyebrow text-muted-foreground">{portal.label} portal</p>
        {allowed ? (
          <>
            <h1 className="mt-6 text-5xl sm:text-6xl">
              Welcome, <em className="font-normal">{user.name.split(" ")[0]}.</em>
            </h1>
            <p className="mt-6 text-lg text-charcoal/80">
              You're signed in as a {portal.label}. This portal is being built in an upcoming stage,
              so there's nothing to manage here yet.
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-5xl sm:text-6xl">
              This portal isn't <em className="font-normal">yours.</em>
            </h1>
            <p className="mt-6 text-lg text-charcoal/80">
              You're signed in as a {ROLES[user.role].label}. The {portal.label} portal is only
              available to {portal.label} accounts.
            </p>
          </>
        )}
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          {allowed ? (
            <Button to="/explore-issues">Explore Issues</Button>
          ) : (
            <Button to={ROLES[user.role].home}>Go to my portal</Button>
          )}
          <Button variant="secondary" onClick={signOut} disabled={signingOut}>
            Log out
          </Button>
        </div>
      </div>
    </Container>
  );
}
