import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import type { AuthSession } from "@/types";
import { registerUnauthorizedHandler } from "@/services/api";
import { loginAdmin, logoutAdmin, validateSession } from "@/services/auth";
import { clearStoredSession, getStoredSession } from "@/services/storage";

interface AuthContextValue {
  session: AuthSession | null;
  isAuthenticated: boolean;
  isCheckingSession: boolean;
  login: (username: string, password: string) => Promise<AuthSession>;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() =>
    getStoredSession(),
  );
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(() =>
    Boolean(getStoredSession()),
  );

  const handleSessionExpired = useCallback(() => {
    clearStoredSession();
    setSession(null);
    toast.error("Session expired. Please sign in again.");
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(handleSessionExpired);
  }, [handleSessionExpired]);

  useEffect(() => {
    const existing = getStoredSession();
    if (!existing) {
      setIsCheckingSession(false);
      return;
    }

    let cancelled = false;
    validateSession()
      .then((isValid) => {
        if (cancelled) return;
        if (!isValid) {
          clearStoredSession();
          setSession(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsCheckingSession(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const nextSession = await loginAdmin(username, password);
    setSession(nextSession);
    return nextSession;
  }, []);

  const logout = useCallback(async () => {
    await logoutAdmin();
    setSession(null);
  }, []);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!session) return false;
      if (
        session.role === "SUPERADMIN" ||
        session.permissions?.includes("ALL")
      ) {
        return true;
      }
      return session.permissions?.includes(permission) ?? false;
    },
    [session],
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: Boolean(session?.sessionToken),
        isCheckingSession,
        login,
        logout,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
