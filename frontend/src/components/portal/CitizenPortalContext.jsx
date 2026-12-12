import { createContext, useContext, useState } from "react";
import { CITIZEN_NOTIFICATIONS, CITIZEN_PROFILE } from "@/data/citizenPortal";

// Profile and the standalone notification centre remain on their existing demo data.
const CitizenPortalContext = createContext(null);

export function CitizenPortalProvider({ children }) {
  const [notifications, setNotifications] = useState(CITIZEN_NOTIFICATIONS);
  const [profile, setProfile] = useState(CITIZEN_PROFILE);

  const markRead = (id) =>
    setNotifications((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
  const markAllRead = () => setNotifications((list) => list.map((n) => ({ ...n, read: true })));

  const value = {
    notifications,
    profile,
    setProfile,
    markRead,
    markAllRead,
    unreadCount: notifications.filter((n) => !n.read).length,
  };
  return <CitizenPortalContext.Provider value={value}>{children}</CitizenPortalContext.Provider>;
}

export function useCitizenPortal() {
  return useContext(CitizenPortalContext);
}
