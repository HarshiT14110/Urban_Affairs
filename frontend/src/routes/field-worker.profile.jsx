import { createFileRoute } from "@tanstack/react-router";
import { Panel, PortalHeading } from "@/components/portal/PortalUI";
import { useAuth } from "@/auth/AuthContext";
import { WorkerFeedback } from "@/components/fieldworker/FieldWorkerLive";
import { useWorkerQuery } from "@/lib/fieldWorkerApi";
import { ProfileDetails } from "@/components/portal/ProfileDetails";
export const Route = createFileRoute("/field-worker/profile")({
  head: () => ({
    meta: [
      { title: "Profile — Field Worker · Urban Affairs" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FieldWorkerProfile,
});

function FieldWorkerProfile() {
  const { user } = useAuth();
  const departments = useWorkerQuery("departments/", { mode: "all" });
  return (
    <>
      <PortalHeading eyebrow="Field Worker" title="Profile" />
      <Panel title="Account details">
        <dl className="grid gap-5 p-5 sm:grid-cols-2">
          <div>
            <dt className="eyebrow">Name</dt>
            <dd>{user.name}</dd>
          </div>
          <div>
            <dt className="eyebrow">Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt className="eyebrow">Role</dt>
            <dd>Field Worker</dd>
          </div>
          <div>
            <dt className="eyebrow">Department</dt>
            <dd>
              <WorkerFeedback query={departments} label="departments" />
              {departments.isSuccess &&
                (departments.data.map((department) => department.name).join(", ") ||
                  "No active department")}
            </dd>
          </div>
        </dl>
      </Panel>
      <div className="mt-8">
        <ProfileDetails />
      </div>
    </>
  );
}
