import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { PortalHeading, Panel } from "@/components/portal/PortalUI";
import { OfficerFeedback } from "@/components/staff/OfficerOperationsUI";
import { Fact } from "@/components/staff/OfficerWorkflow";
import { useOfficerQuery } from "@/lib/officerApi";
import { ProfileDetails } from "@/components/portal/ProfileDetails";

export const Route = createFileRoute("/officer/profile")({
  head: () => ({ meta: [{ title: "Profile — Department Officer · Urban Affairs" }] }),
  component: OfficerProfile,
});

function OfficerProfile() {
  const { user } = useAuth();
  const departments = useOfficerQuery("departments/", { mode: "all" });
  return (
    <>
      <PortalHeading eyebrow="Department Officer" title="Profile">
        Your signed-in account and current department.
      </PortalHeading>
      <Panel title="Account details">
        <dl className="grid gap-4 p-5 text-sm sm:grid-cols-2">
          <Fact label="Name">{user.name}</Fact>
          <Fact label="Email">{user.email}</Fact>
          <Fact label="Role">Officer</Fact>
          {departments.isSuccess && (
            <Fact label="Department">
              {departments.data.map((department) => department.name).join(", ") ||
                "No active department scope"}
            </Fact>
          )}
        </dl>
        <OfficerFeedback query={departments} label="your department" />
      </Panel>
      <div className="mt-8">
        <ProfileDetails />
      </div>
    </>
  );
}
