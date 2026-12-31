import { mockRequest, errorMessage } from "@/lib/mock/api";
export { errorMessage, fileUrl } from "@/lib/mock/api";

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

/** Returns an error message, or "" once signed in. The password is never checked or stored. */
export async function signIn(email: string): Promise<string> {
  try {
    const data = await mockRequest<{ token: string; user: Omit<StoredUser, "token"> }>({ role: "public", path: "/admin/login/", body: { email } });
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data.user, token: data.token }));
    return "";
  } catch (err) {
    return errorMessage(err);
  }
}

export function signOut() {
  localStorage.removeItem(STORAGE_KEY);
  window.location.href = "/";
}

const request = <T>(path: string, body?: unknown) => mockRequest<T>({ role: "admin", path, body });

export const getJSON = <T>(path: string) => request<T>(path);

export const postJSON = <T>(path: string, body: unknown) => request<T>(path, body);
