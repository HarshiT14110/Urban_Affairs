import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/common/Container";
import { Button } from "@/components/common/Button";
import { useAuth } from "@/auth/AuthContext";
import { ROLES } from "@/auth/roles";

// Entry point for reporting: guests are sent to log in or register; the reporting form
// itself arrives with the citizen portal in a later stage.
export const Route = createFileRoute("/report")({
  head: () => ({
    meta: [
      { title: "Report an Issue — Urban Affairs" },
      {
        name: "description",
        content: "Log in or create a citizen account to report a civic issue on Urban Affairs.",
      },
      { property: "og:title", content: "Report an Issue — Urban Affairs" },
      {
        property: "og:description",
        content: "Log in or create a citizen account to report a civic issue.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  const { user } = useAuth();
  const isCitizen = user?.role === "citizen";

  return (
    <Container className="py-24 lg:py-32">
      <div className="mx-auto max-w-2xl border-t-2 border-charcoal pt-6 text-center">
        <p className="eyebrow text-muted-foreground">Report an Issue</p>
        {user ? (
          <>
            <h1 className="mt-6 text-5xl sm:text-6xl">
              {isCitizen ? (
                <>
                  Ready to <em className="font-normal">report?</em>
                </>
              ) : (
                <>
                  Reporting is for <em className="font-normal">citizens.</em>
                </>
              )}
            </h1>
            <p className="mt-6 text-lg text-charcoal/80">
              {isCitizen
                ? "The reporting form lives in your citizen portal, with photographs, location details and a tracking number."
                : "Issues are reported by citizens. Staff accounts handle grievances from their own portal."}
            </p>
            <div className="mt-10 flex justify-center">
              {isCitizen ? (
                <Button to="/citizen/report">Open the reporting form</Button>
              ) : (
                <Button to={ROLES[user.role].home}>Go to my portal</Button>
              )}
            </div>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-5xl sm:text-6xl">
              Log in to <em className="font-normal">report.</em>
            </h1>
            <p className="mt-6 text-lg text-charcoal/80">
              A citizen account lets you file a grievance with photographs and a map pin, and follow
              it until it's fixed.
            </p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <Button to="/login">Log in</Button>
              <Button to="/register" variant="secondary">
                Create a citizen account
              </Button>
            </div>
          </>
        )}
      </div>
    </Container>
  );
}
