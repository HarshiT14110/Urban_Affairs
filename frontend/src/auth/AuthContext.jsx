import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { apiRequest, fetchCsrfToken, onSessionExpired, resetApiSession } from "@/lib/api";
import { InvalidProfileError, normalizeProfile } from "./roles";

const AuthContext = createContext(null);

function clearLegacySessions() {
  try {
    window.localStorage.removeItem("ua_demo_session");
  } catch {
    // Browser policy may block storage access. Authentication does not depend on it.
  }
  try {
    window.sessionStorage.removeItem("ua_demo_session");
  } catch {
    // Browser policy may block storage access.
  }
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState({ user: null, ready: false, sessionError: null });
  const [signingOut, setSigningOut] = useState(false);
  const currentUser = useRef(null);
  const sessionRead = useRef(0);
  const changingSession = useRef(false);

  const replaceSession = useCallback(
    (user, { forceClear = false, sessionError = null } = {}) => {
      if (
        forceClear ||
        currentUser.current?.id !== user?.id ||
        currentUser.current?.role !== user?.role
      ) {
        resetApiSession();
        queryClient.clear();
      }
      currentUser.current = user;
      setSession({ user, ready: true, sessionError });
    },
    [queryClient],
  );

  const refreshSession = useCallback(
    async (signal, { clearIdentity = false } = {}) => {
      if (changingSession.current) return;
      if (clearIdentity) {
        currentUser.current = null;
        resetApiSession();
        queryClient.clear();
        setSession({ user: null, ready: false, sessionError: null });
      }
      const request = ++sessionRead.current;
      try {
        const profile = await apiRequest("auth/me/", {
          signal,
          cache: "no-store",
          notifyExpiry: false,
        });
        if (!signal?.aborted && request === sessionRead.current)
          replaceSession(normalizeProfile(profile));
      } catch (error) {
        if (signal?.aborted || request !== sessionRead.current) return;
        if (error.authenticationRequired) {
          replaceSession(null);
        } else if (error instanceof InvalidProfileError) {
          replaceSession(null, { sessionError: error.message });
        } else if (!currentUser.current) {
          setSession({ user: null, ready: true, sessionError: error.message });
        }
      }
    },
    [queryClient, replaceSession],
  );

  useEffect(() => {
    clearLegacySessions();
    const controller = new AbortController();
    const unsubscribe = onSessionExpired(() => {
      if (!currentUser.current || changingSession.current) return;
      sessionRead.current += 1;
      replaceSession(null);
    });
    const refreshOnFocus = () => refreshSession(controller.signal);
    refreshOnFocus();
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      controller.abort();
      unsubscribe();
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [refreshSession, replaceSession]);

  async function signIn({ email, password, remember_me }) {
    if (changingSession.current) throw new Error("An account request is already in progress.");
    changingSession.current = true;
    sessionRead.current += 1;
    try {
      const profile = await apiRequest("auth/login/", {
        method: "POST",
        body: { email, password, remember_me },
        notifyExpiry: false,
      });
      const user = normalizeProfile(profile);
      replaceSession(user, { forceClear: true });
      // Django rotates CSRF at login. A failed refresh is retried before the next write.
      await fetchCsrfToken().catch(() => undefined);
      return user;
    } catch (error) {
      if (error instanceof InvalidProfileError) {
        replaceSession(null, { forceClear: true, sessionError: error.message });
      }
      throw error;
    } finally {
      changingSession.current = false;
    }
  }

  async function signOut() {
    if (changingSession.current) return false;
    changingSession.current = true;
    sessionRead.current += 1;
    setSigningOut(true);
    try {
      await apiRequest("auth/logout/", { method: "POST", body: {}, notifyExpiry: false });
      replaceSession(null, { forceClear: true });
      return true;
    } catch (error) {
      if (error.authenticationRequired) {
        replaceSession(null, { forceClear: true });
        return true;
      }
      toast.error("Could not log out. Please try again.");
      return false;
    } finally {
      changingSession.current = false;
      setSigningOut(false);
    }
  }

  return (
    <AuthContext.Provider value={{ ...session, signIn, signOut, signingOut, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
