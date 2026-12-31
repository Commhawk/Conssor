"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { AuthLayout, authButton, authInput, authLabel } from "@/components/AuthLayout";
import { ErrorNote } from "@/portals/consultant/components/portal-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { DEMO } from "@/lib/mock/seed";
import { cn } from "@/lib/utils";
import { getUser, signIn } from "@/portals/consultant/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState(DEMO.consultant.email);
  const [password, setPassword] = useState("demo1234");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getUser()) router.replace("/consultant/dashboard");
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
    router.replace("/consultant/dashboard");
  };

  return (
    <AuthLayout
      portal="Consultant Portal"
      headline="Your Expertise,"
      accent="Well Placed."
      intro="Manage client work, quotes and payouts from one workspace."
      sub="Sign in to manage your engagements, leads and earnings."
      footer={<>Not a consultant yet? <Link href="/consultant/register" className="font-semibold text-primary-hover hover:underline">Apply as an expert</Link></>}
    >
      <form className="space-y-6" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="email" className={authLabel}>Email</Label>
          <Input id="email" className={authInput} type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className={authLabel}>Password</Label>
          </div>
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
