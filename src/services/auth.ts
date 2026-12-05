import type { AuthSession } from "@/types";
import { apiRequest } from "./api";
import { clearStoredSession, setStoredSession } from "./storage";

export async function loginAdmin(
  username: string,
  password: string,
): Promise<AuthSession> {
  const session = await apiRequest<AuthSession>({
    method: "POST",
    path: "/api/v1/admin/auth/login",
    body: { username: username.trim(), password },
    skipUnauthorizedHandler: true,
  });

  setStoredSession(session);
  return session;
}

export async function logoutAdmin(): Promise<void> {
  try {
    await apiRequest<{ message: string }>({
      method: "POST",
      path: "/api/v1/admin/auth/logout",
      body: {},
      skipUnauthorizedHandler: true,
    });
  } catch {
    // Clear local session even if backend logout request fails or token already expired
  } finally {
    clearStoredSession();
  }
}

export async function validateSession(): Promise<boolean> {
  try {
    const res = await apiRequest<{ valid: boolean }>({
      method: "GET",
      path: "/api/v1/admin/auth/validate",
      skipUnauthorizedHandler: true,
    });
    return Boolean(res?.valid);
  } catch {
    return false;
  }
}
