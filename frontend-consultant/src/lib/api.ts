const SERVER = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const API = `${SERVER}/api`;
export const LANDING_URL = process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:3000";

const STORAGE_KEY = "conssor_user";

export interface StoredUser {
  token: string;
  email: string;
  name: string;
  consultant_id: string;
}

/** The signed-in consultant, or null. */
export function getUser(): StoredUser | null {
  try {
    const user = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return user?.consultant_id && user.token ? user : null;
  } catch {
    return null;
  }
}

/** Returns an error message, or "" once signed in. */
export async function signIn(email: string, password: string): Promise<string> {
  try {
    const res = await fetch(`${API}/consultant/login/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) return data.error || "Login failed. Please try again.";
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data.user, token: data.token }));
    return "";
  } catch {
    return "Unable to connect. Please try again.";
  }
}

export function signOut() {
  localStorage.removeItem(STORAGE_KEY);
  window.location.href = "/login";
}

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
  headers.set("Authorization", `Bearer ${getUser()?.token ?? ""}`);
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { ...init, headers });
  } catch {
    throw new Error("Unable to connect. Please try again.");
  }
  if (res.status === 401) {
    signOut();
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

export function uploadFile<T>(path: string, file: File, fields: Record<string, string> = {}) {
  const body = new FormData();
  body.append("file", file);
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  return request<T>(path, { method: "POST", body });
}

export function needsSignature(err: unknown) {
  return err instanceof ApiError && err.data.requires_signature === true;
}

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}
