import { Bell, FileText, LayoutGrid, PlusSquare, UserRound } from "lucide-react";
import { Navigate, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/auth/AuthContext";
import { PortalShell, RoleGate } from "@/components/portal/PortalShell";
import { useCitizenQuery } from "@/lib/citizenApi";

const CITIZEN_LINKS = [
  { label: "Overview", to: "/citizen/dashboard", icon: LayoutGrid },
  { label: "Report an Issue", to: "/citizen/report", icon: PlusSquare },
  { label: "My Grievances", to: "/citizen/grievances", icon: FileText },
  { label: "Notifications", to: "/citizen/notifications", icon: Bell },
  { label: "Profile and Settings", to: "/citizen/profile", icon: UserRound },
];

export function CitizenLayout() {
  const { user, ready, sessionError } = useAuth();
  const requestedPath = useRouterState({
    select: ({ location }) => (location.pathname === "/login" ? null : location.href),
  });
  if (ready && !user && !sessionError) {
    return requestedPath ? (
      <Navigate to="/login" search={{ redirect: requestedPath }} replace />
    ) : null;
  }
  return (
    <RoleGate role="citizen">
      <CitizenShell key={user?.id} />
    </RoleGate>
  );
}

function CitizenShell() {
  const { data } = useCitizenQuery("notifications/", { page: true });
  const unreadCount = data && !data.next ? data.results.filter((item) => !item.read_at).length : 0;
  return (
    <PortalShell
      portalLabel="Citizen portal"
      links={CITIZEN_LINKS}
      notificationsTo="/citizen/notifications"
      unreadCount={unreadCount}
    />
  );
}
