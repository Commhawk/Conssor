"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { AuthLayout, authButton, authInput, authLabel } from "@/components/AuthLayout";
import { ErrorNote } from "@/components/portal-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { LANDING_URL, getUser, signIn } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getUser()) router.replace("/dashboard");
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const problem = await signIn(email, password);
    if (problem) {
      setError(problem);
      setLoading(false);
      return;
    }
    router.replace("/dashboard");
  };

  return (
    <AuthLayout
      portal="Consultant Portal"
      headline="Your Expertise,"
      accent="Well Placed."
      intro="Manage client work, quotes and payouts from one workspace."
      sub="Sign in to manage your engagements, leads and earnings."
      footer={<>Not a consultant yet? <a href={`${LANDING_URL}/consultant/register`} className="font-semibold text-primary-hover hover:underline">Apply as an expert</a></>}
    >
      <form className="space-y-6" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="email" className={authLabel}>Email</Label>
          <Input id="email" className={authInput} type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className={authLabel}>Password</Label>
            <a href="#" className="text-xs font-semibold text-primary-hover hover:underline">Forgot your password?</a>
          </div>
          <div className="relative">
            <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className={cn(authInput, "pr-12")} />
            <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-muted-foreground hover:text-primary-hover">
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" size="lg" disabled={loading} className={authButton}>{loading ? "Signing in…" : "Sign in"}</Button>
      </form>
    </AuthLayout>
  );
}
