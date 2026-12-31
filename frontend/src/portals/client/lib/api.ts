import { ApiError, imageToDataUrl, mockRequest } from "@/lib/mock/api";
import type { StoredClient } from "@/portals/client/lib/types";
export { errorMessage, fileUrl } from "@/lib/mock/api";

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

/** The password is never checked or stored. */
export async function signIn(email: string) {
  const data = await mockRequest<{ token: string; user: Omit<StoredClient, "token"> }>({ role: "public", path: "/auth/login/", body: { email } });
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data.user, token: data.token }));
}

export const clearClient = () => localStorage.removeItem(STORAGE_KEY);

const request = <T>(path: string, body?: unknown) => mockRequest<T>({ role: "client", userId: getStoredClient()?.client_id, path, body });

export const getJSON = <T>(path: string) => request<T>(path);

export const postJSON = <T>(path: string, body: unknown) => request<T>(path, body);

/** The client portal only uploads signatures. */
export const uploadFile = async <T>(path: string, file: File) => request<T>(path, { data_url: await imageToDataUrl(file) });

export function needsSignature(err: unknown) {
  return err instanceof ApiError && err.data.requires_signature === true;
}
