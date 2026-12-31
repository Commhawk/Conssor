import { ApiError, errorMessage, imageToDataUrl, mockRequest, pdfText } from "@/lib/mock/api";
export { errorMessage, fileUrl } from "@/lib/mock/api";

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

/** Returns an error message, or "" once signed in. The password is never checked or stored. */
export async function signIn(email: string): Promise<string> {
  try {
    const data = await mockRequest<{ token: string; user: Omit<StoredUser, "token"> }>({ role: "public", path: "/consultant/login/", body: { email } });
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

const request = <T>(path: string, body?: unknown) => mockRequest<T>({ role: "consultant", userId: getUser()?.consultant_id, path, body });

export const getJSON = <T>(path: string) => request<T>(path);

export const postJSON = <T>(path: string, body: unknown) => request<T>(path, body);

/** Only signatures are kept. A resume is read for its text, and other files are just noted as uploaded. */
export async function uploadFile<T>(path: string, file: File, fields: Record<string, string> = {}) {
  if (path.includes("/upload_resume/")) return request<T>(path, { resume_text: await pdfText(file) });
  return request<T>(path, path.includes("/signature/") ? { data_url: await imageToDataUrl(file) } : fields);
}

export function needsSignature(err: unknown) {
  return err instanceof ApiError && err.data.requires_signature === true;
}
