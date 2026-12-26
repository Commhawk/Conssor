"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { API, LANDING_URL, storeClient } from "@/lib/api";
import { AuthLayout, authButton, authInput, authLabel } from "@/components/AuthLayout";
import { ErrorNote } from "@/components/portal-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const emailParam = searchParams.get("email");
    if (emailParam) setEmail(emailParam);
    // Clean the URL immediately so params never linger
    window.history.replaceState({}, "", "/login");
  }, [searchParams]);

  const handleSubmit = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${API}/auth/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed. Please try again.");
        return;
      }
      storeClient({ ...data.user, token: data.token });
      router.replace("/dashboard");
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <div className="space-y-2">
        <Label htmlFor="email" className={authLabel}>Email</Label>
        <Input
          id="email" className={authInput}
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password" className={authLabel}>Password</Label>
          <a href="#" className="text-xs font-semibold text-primary-hover hover:underline">Forgot your password?</a>
        </div>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={cn(authInput, "pr-12")}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-muted-foreground hover:text-primary-hover"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <Button type="submit" size="lg" disabled={loading} className={authButton}>
        {loading ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export default function ClientLogin() {
  return (
    <AuthLayout
      portal="Client Portal"
      headline="Clear Advice"
      accent="for Every Decision."
      intro="Follow your engagements, review quotes and talk to your consultants in one place."
      sub="Sign in to track engagements, milestones, and quotes."
      footer={<>New to CONSSOR? <a href={`${LANDING_URL}/?start=1`} className="font-semibold text-primary-hover hover:underline">Create an account</a></>}
    >
      <Suspense fallback={<div className="h-64" />}>
        <LoginFormContent />
      </Suspense>
    </AuthLayout>
  );
}
