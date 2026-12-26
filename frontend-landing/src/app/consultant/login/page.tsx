import { redirect } from "next/navigation";

/** Consultants sign in on their own app. Kept so existing links still work. */
export default function ConsultantLogin() {
  redirect(`${process.env.NEXT_PUBLIC_CONSULTANT_URL || "http://localhost:3003"}/login`);
}
