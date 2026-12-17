import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/common/Button";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { ProfileDetails } from "@/components/portal/ProfileDetails";

export const Route = createFileRoute("/citizen/profile")({
  head: () => ({ meta: [{ title: "Profile and Settings — Citizen portal · Urban Affairs" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  return (
    <>
      <PortalHeading eyebrow="Citizen portal" title="Profile and Settings">
        View your account information and update your name.
      </PortalHeading>
      <div className="grid gap-8 xl:grid-cols-2">
        <ProfileDetails />
        <div className="space-y-8">
          <Panel title="Change password">
            <div className="space-y-4 p-5">
              <p className="text-sm text-muted-foreground">
                Use the password reset process to set a new password.
              </p>
              <Button to="/forgot-password" variant="secondary">
                Request a password reset
              </Button>
            </div>
          </Panel>
          <Panel title="Notification preferences">
            <p className="p-5 text-sm text-muted-foreground">
              Notification preferences are unavailable.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}
