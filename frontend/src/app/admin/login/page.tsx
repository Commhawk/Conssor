"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { AuthLayout, authButton, authInput, authLabel } from "@/components/AuthLayout";
import { ErrorNote } from "@/portals/admin/components/portal-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEMO } from "@/lib/mock/seed";
import { cn } from "@/lib/utils";
import { getUser, signIn } from "@/portals/admin/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState(DEMO.admin.email);
  const [password, setPassword] = useState("demo1234");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getUser()) router.replace("/admin");
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const problem = await signIn(email);
    if (problem) {
      setError(problem);
      setLoading(false);
      return;
    }
    router.replace("/admin");
  };

  return (
    <AuthLayout
      portal="Admin Portal"
      headline="The Whole Platform,"
      accent="in One View."
      intro="Oversee leads, consultants, engagements and payments across CONSSOR."
      sub="Sign in with your admin account."
    >
      <form className="space-y-6" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="email" className={authLabel}>Email or username</Label>
          <Input id="email" className={authInput} type="text" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password" className={authLabel}>Password</Label>
          <div className="relative">
            <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className={cn(authInput, "pr-12")} />
            <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-muted-foreground hover:text-primary-hover">
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
        <p className="text-[12.5px] text-muted-foreground">Demo account filled in. Just press Sign in: any password works.</p>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" size="lg" disabled={loading} className={authButton}>{loading ? "Signing in…" : "Sign in"}</Button>
      </form>
    </AuthLayout>
  );
}
