import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import type { Tone } from "@/portals/client/lib/portal";

export const TONES: Record<Tone, string> = {
  brass:  "bg-accent text-accent-foreground",
  amber:  "bg-amber-100 text-amber-700",
  steel:  "bg-steel-soft text-steel-strong",
  green:  "bg-emerald-100 text-emerald-700",
  ink:    "bg-foreground/12 text-foreground",
  rose:   "bg-rose-100 text-rose-700",
  slate:  "bg-muted text-muted-foreground",
};

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
      <div className="min-w-0">
        <h1 className="mb-1 text-[22px] leading-tight tracking-[-.3px]">{title}</h1>
        {sub && <p className="text-[13.5px] text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ title, link, className, children }: {
  title?: string;
  link?: { href: string; label: string };
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-2xl border bg-card p-5", className)}>
      {title && (
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <h2 className="text-[15.5px]">{title}</h2>
          {link && <Link href={link.href} className="text-[12.5px] font-bold text-primary-hover hover:underline">{link.label}</Link>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Pill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold whitespace-nowrap", TONES[tone], className)}>
      {children}
    </span>
  );
}

export function IconTile({ icon: Icon, tone, size = "md" }: { icon: LucideIcon; tone: Tone; size?: "sm" | "md" }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center", TONES[tone], size === "sm" ? "size-8 rounded-lg" : "size-[38px] rounded-[10px]")}>
      <Icon className={size === "sm" ? "size-[15px]" : "size-[18px]"} />
    </span>
  );
}

export function StatCard({ label, value, foot, footTone, icon: Icon, tone, href }: {
  label: string;
  value: string | number;
  foot: string;
  footTone?: "up" | "warn";
  icon: LucideIcon;
  tone: Tone;
  href: string;
}) {
  return (
    <Link href={href} className="rounded-[14px] border bg-card p-4 pb-3.5 transition-colors hover:border-primary/40">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        <span className={cn("flex size-[30px] shrink-0 items-center justify-center rounded-lg", TONES[tone])}>
          <Icon className="size-[15px]" />
        </span>
      </div>
      <div className="mt-2.5 text-[25px] leading-tight font-extrabold tracking-[-.5px]">{value}</div>
      <div className={cn("mt-0.5 text-[11.5px] leading-snug font-semibold text-muted-foreground", footTone === "up" && "text-emerald-700", footTone === "warn" && "text-amber-700")}>
        {foot}
      </div>
    </Link>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-[7px] flex-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-linear-to-r from-primary to-primary-hover transition-[width] duration-500" style={{ width: `${value}%` }} />
      </div>
      <span className="w-9 text-right text-[11.5px] font-extrabold text-primary-hover">{value}%</span>
    </div>
  );
}

export function Avatar({ name, tone = "steel", className }: { name: string; tone?: "steel" | "ink"; className?: string }) {
  return (
    <span aria-hidden className={cn(
      "flex size-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br text-sm font-extrabold text-white",
      tone === "steel" ? "from-steel to-steel-strong" : "from-deep-2 to-deep",
      className,
    )}>
      {initials(name)}
    </span>
  );
}

export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="rounded-md border bg-background px-2 py-1 text-[11px] font-semibold text-muted-foreground">{children}</span>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[11.5px] font-semibold text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-[13.5px] font-bold break-words">{children || "—"}</div>
    </div>
  );
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-3 flex size-11 items-center justify-center rounded-xl bg-accent text-primary-hover"><Icon className="size-5" /></span>
      <p className="text-[13.5px] font-extrabold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-[12.5px] text-muted-foreground">{children}</p>}
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-lg bg-rose-100 px-3 py-2 text-[12.5px] font-semibold text-rose-700">{children}</p>;
}

export const fieldClass =
  "h-10 w-full min-w-0 rounded-[9px] border bg-background px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 md:text-[13px]";

export const areaClass =
  "block w-full resize-y rounded-[9px] border bg-background px-3 py-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 md:text-[13px]";
