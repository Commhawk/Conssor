import type { StoredClient } from "@/lib/types";

const SERVER = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const API = `${SERVER}/api`;
export const LANDING_URL = process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:3000";

const STORAGE_KEY = "conssor_client";

/** The signed-in client, or null. */
export function getStoredClient(): StoredClient | null {
  try {
    const user = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return user?.client_id && user.token ? user : null;
  } catch {
    return null;
  }
}

export const storeClient = (client: StoredClient) => localStorage.setItem(STORAGE_KEY, JSON.stringify(client));

export const clearClient = () => localStorage.removeItem(STORAGE_KEY);

/** Files the backend stores are returned as paths such as /media/quotes/x.pdf?t=<signature>. */
export const fileUrl = (path: string) => (path.startsWith("/") ? `${SERVER}${path}` : path);

/** An API error. `data` keeps the response, e.g. requires_signature. */
export class ApiError extends Error {
  constructor(message: string, readonly data: Record<string, unknown> = {}) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${getStoredClient()?.token ?? ""}`);
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { ...init, headers });
  } catch {
    throw new Error("Unable to connect. Please try again.");
  }
  if (res.status === 401) {
    clearClient();
    window.location.href = "/login";
    // The page is about to change, so callers should not go on to show an error
    return new Promise<T>(() => {});
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new ApiError(data.error || data.message || "Something went wrong. Please try again.", data);
  return data as T;
}

export const getJSON = <T>(path: string) => request<T>(path);

export const postJSON = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export function uploadFile<T>(path: string, file: File) {
  const body = new FormData();
  body.append("file", file);
  return request<T>(path, { method: "POST", body });
}

export function needsSignature(err: unknown) {
  return err instanceof ApiError && err.data.requires_signature === true;
}

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}
