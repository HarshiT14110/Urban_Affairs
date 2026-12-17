import { createFileRoute } from "@tanstack/react-router";
import { PortalHeading } from "@/components/portal/PortalUI";
import { ProfileDetails } from "@/components/portal/ProfileDetails";

export const Route = createFileRoute("/super-admin/profile")({
  head: () => ({ meta: [{ title: "Profile — Administrator · Urban Affairs" }] }),
  component: AdministratorProfile,
});

function AdministratorProfile() {
  return (
    <>
      <PortalHeading eyebrow="Administrator" title="Profile">
        View your account information and update your name.
      </PortalHeading>
      <ProfileDetails />
    </>
  );
}
