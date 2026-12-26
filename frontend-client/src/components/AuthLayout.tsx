import Image from "next/image";
import { LANDING_URL } from "@/lib/api";
import { cn } from "@/lib/utils";

export const authLabel = "text-[11px] font-semibold tracking-[.15em] text-muted-foreground uppercase";
export const authInput = "h-12 rounded-sm bg-white px-4 text-base md:text-sm";
export const authButton = "h-12 w-full rounded-sm text-xs font-semibold tracking-widest uppercase";

function Logo({ className }: { className?: string }) {
  return (
    <a href={LANDING_URL} className={cn("w-fit", className)}>
      <Image src="/assets/logo-combined-ink.png" alt="CONSSOR" width={800} height={205} priority className="h-8 w-auto" />
    </a>
  );
}

/** A full-screen sign-in page in the style of the landing page: photo and headline on the left, form on the right. */
export function AuthLayout({ portal, headline, accent, intro, sub, footer, children }: {
  portal: string;
  headline: string;
  /** Second line of the headline, in brass italics. */
  accent: string;
  intro: string;
  sub: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="grid h-dvh grid-cols-1 overflow-hidden bg-card lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-deep p-12 text-white lg:flex xl:p-16">
        <Image src="/assets/login.jpg" alt="" fill priority sizes="50vw" className="object-cover" />
        <div className="absolute inset-0 bg-deep/45" />
        <div className="absolute inset-0 bg-linear-to-t from-deep via-deep/50 to-transparent" />
        <Logo className="relative brightness-0 invert" />
        <div className="relative max-w-xl">
          <p className="mb-6 font-heading text-5xl leading-tight font-medium tracking-tight xl:text-6xl">
            {headline}<br /><span className="text-primary italic">{accent}</span>
          </p>
          <p className="text-base leading-relaxed tracking-wide text-white/85">{intro}</p>
        </div>
      </div>

      <div className="flex h-full min-w-0 flex-col overflow-y-auto border-border px-6 py-8 sm:px-10 lg:border-l lg:px-14 lg:py-12">
        <Logo className="lg:hidden" />
        <div className="m-auto w-full py-10">
          <p className="mb-5 flex items-center gap-3 text-[11px] font-semibold tracking-[.25em] text-primary-hover uppercase">
            <span aria-hidden className="size-2 rounded-full bg-primary" />{portal}
          </p>
          <h1 className="mb-2 text-4xl leading-tight">Welcome back</h1>
          <p className="mb-9 text-sm leading-relaxed text-muted-foreground">{sub}</p>
          {children}
          {footer && <p className="mt-8 border-t pt-6 text-[13px] text-muted-foreground">{footer}</p>}
        </div>
        <p className="text-[11px] tracking-[.2em] text-muted-foreground uppercase">© 2026 CONSSOR</p>
      </div>
    </main>
  );
}
