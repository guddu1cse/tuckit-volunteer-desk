import { getStoredSession } from "./storage";

const STAGING_API_BASE_URL = "https://d1vjqm9so2wovt.cloudfront.net";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || STAGING_API_BASE_URL
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

type UnauthorizedCallback = () => void;
let unauthorizedHandler: UnauthorizedCallback | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedCallback): void {
  unauthorizedHandler = handler;
}

interface FetchOptions {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
  skipUnauthorizedHandler?: boolean;
  bearerToken?: string;
  omitAdminToken?: boolean;
  contentType?: "application/json" | "text/plain";
}

export async function apiRequest<T>({
  method,
  path,
  body,
  skipUnauthorizedHandler = false,
  bearerToken,
  omitAdminToken = false,
  contentType = "application/json",
}: FetchOptions): Promise<T> {
  const session = getStoredSession();
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    Accept: "application/json",
  };

  if (bearerToken) {
    headers["Authorization"] = `Bearer ${bearerToken}`;
  } else if (!omitAdminToken && session?.sessionToken) {
    headers["Admin-Session-Token"] = session.sessionToken;
  }

  const url = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
  const serializedBody =
    body === undefined
      ? undefined
      : contentType === "text/plain"
        ? String(body)
        : JSON.stringify(body);

  const response = await fetch(url, {
    method,
    headers,
    body: serializedBody,
  });

  if (response.status === 401) {
    if (!skipUnauthorizedHandler && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const errPayload = await response.json().catch(() => null);
    const msg =
      (errPayload as { message?: string; error?: string } | null)?.message ||
      (errPayload as { message?: string; error?: string } | null)?.error ||
      "Invalid credentials or session expired";
    throw new ApiError(msg, 401, errPayload);
  }

  if (!response.ok) {
    const errPayload = await response.json().catch(() => null);
    const msg =
      (errPayload as { message?: string; error?: string } | null)?.message ||
      (errPayload as { message?: string; error?: string } | null)?.error ||
      `Request failed (${response.status})`;
    throw new ApiError(msg, response.status, errPayload);
  }

  const text = await response.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}
