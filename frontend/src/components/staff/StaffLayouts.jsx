import {
  BarChart3,
  Bell,
  ClipboardCheck,
  FileText,
  LayoutGrid,
  UserRound,
  Users,
} from "lucide-react";
import { Navigate, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { PortalShell, RoleGate } from "@/components/portal/PortalShell";
import { useOfficerPage } from "@/lib/officerApi";

const OFFICER_LINKS = [
  { label: "Overview", to: "/officer/dashboard", icon: LayoutGrid },
  { label: "Assigned Grievances", to: "/officer/grievances", icon: FileText },
  { label: "Assignments", to: "/officer/assignments", icon: Users },
  { label: "Evidence Verification", to: "/officer/verification", icon: ClipboardCheck },
  { label: "Reports", to: "/officer/reports", icon: BarChart3 },
  { label: "Notifications", to: "/officer/notifications", icon: Bell },
  { label: "Profile", to: "/officer/profile", icon: UserRound },
];

function OfficerShell() {
  const inbox = useOfficerPage("notifications/");
  const unreadCount =
    inbox.isSuccess && !inbox.data.next
      ? inbox.data.results.filter((notification) => !notification.read_at).length
      : 0;
  return (
    <PortalShell
      portalLabel="Department Officer"
      links={OFFICER_LINKS}
      notificationsTo="/officer/notifications"
      unreadCount={unreadCount}
    />
  );
}

export const AdminLayout = () => <Navigate to="/super-admin/dashboard" replace />;

export function OfficerLayout() {
  const { user, ready, sessionError } = useAuth();
  const requestedPath = useRouterState({
    // The Officer layout can still render briefly after navigation to login has started.
    select: ({ location }) => (location.pathname === "/login" ? null : location.href),
  });
  if (ready && !user && !sessionError) {
    return requestedPath ? (
      <Navigate to="/login" search={{ redirect: requestedPath }} replace />
    ) : null;
  }
  return (
    <RoleGate role="officer">
      <OfficerShell key={user?.id} />
    </RoleGate>
  );
}
