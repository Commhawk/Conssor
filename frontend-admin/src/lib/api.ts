const SERVER = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const API = `${SERVER}/api`;
export const LANDING_URL = process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:3000";

const STORAGE_KEY = "conssor_admin";

export interface StoredUser {
  token: string;
  email: string;
  name: string;
}

/** The saved login as text, which stays the same value between renders. */
export const storedLogin = () => localStorage.getItem(STORAGE_KEY);

export function parseLogin(login: string | null): StoredUser | null {
  try {
    const user = JSON.parse(login || "null");
    return user?.token ? user : null;
  } catch {
    return null;
  }
}

/** The signed-in admin, or null. */
export const getUser = () => parseLogin(storedLogin());

/** Returns an error message, or "" once signed in. Accepts an email or a username. */
export async function signIn(email: string, password: string): Promise<string> {
  try {
    const res = await fetch(`${API}/admin/login/`, {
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
  if (!res.ok || data.error) throw new Error(data.error || data.message || "Something went wrong. Please try again.");
  return data as T;
}

export const getJSON = <T>(path: string) => request<T>(path);

export const postJSON = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}
