import Link from "next/link";
import { Search, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import type { Tone } from "@/portals/admin/lib/portal";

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

/** A small percentage ring. */
export function Ring({ value, className }: { value: number; className?: string }) {
  return (
    <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center rounded-full p-1.5", className)}
      style={{ background: `conic-gradient(var(--primary) ${value}%, var(--muted) 0)` }}>
      <span className="flex size-full items-center justify-center rounded-full bg-card text-[10px] font-extrabold text-primary-hover">{value}%</span>
    </span>
  );
}

export function StatCard({ label, value, foot, footTone, icon: Icon, tone, href, ring }: {
  label: string;
  value: string | number;
  foot: string;
  footTone?: "up" | "warn";
  icon: LucideIcon;
  tone: Tone;
  href: string;
  ring?: number;
}) {
  return (
    <Link href={href} className="rounded-[14px] border bg-card p-4 pb-3.5 transition-colors hover:border-primary/40">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        {ring === undefined ? (
          <span className={cn("flex size-[30px] shrink-0 items-center justify-center rounded-lg", TONES[tone])}>
            <Icon className="size-[15px]" />
          </span>
        ) : <Ring value={ring} className="-mb-3.5" />}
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

export function SuccessNote({ children }: { children: React.ReactNode }) {
  return <p role="status" className="rounded-lg bg-emerald-100 px-3 py-2 text-[12.5px] font-semibold text-emerald-700">{children}</p>;
}

/** A labelled form control. */
export function FormField({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1.5 block text-[12.5px] font-bold">{label}{hint && <span className="font-normal text-muted-foreground"> {hint}</span>}</span>
      {children}
    </label>
  );
}

export function Tabs<T extends string>({ value, onChange, options, label }: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(o => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cn("cursor-pointer rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold text-muted-foreground hover:bg-muted", o.value === value && "bg-foreground text-white hover:bg-foreground")}>
          {o.label}{o.count !== undefined && ` (${o.count})`}
        </button>
      ))}
    </div>
  );
}

export const fieldClass =
  "h-10 w-full min-w-0 rounded-[9px] border bg-background px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 md:text-[13px]";

export const areaClass =
  "block w-full resize-y rounded-[9px] border bg-background px-3 py-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 md:text-[13px]";

/** A table that scrolls sideways inside its panel when there isn't room. Give `min` the width it needs. */
export function Table({ head, min, children }: { head: React.ReactNode; min: string; children: React.ReactNode }) {
  return (
    <div className="relative overflow-x-auto">
      <table className={cn("w-full text-left text-[12.5px]", min)}>
        <thead>
          <tr className="border-b text-[10.5px] tracking-[.5px] text-muted-foreground uppercase [&>th]:pr-4 [&>th]:pb-2.5 [&>th]:font-bold [&>th]:whitespace-nowrap [&>th:last-child]:pr-0">{head}</tr>
        </thead>
        <tbody className="divide-y divide-border/60 [&_td]:py-3 [&_td]:pr-4 [&_td:last-child]:pr-0">{children}</tbody>
      </table>
    </div>
  );
}

/** Rows and cards that search results link to. */
export const targetClass = "data-shown:bg-accent";

/** Avatar, name and a line below it. */
export function Person({ name, sub }: { name: string; sub?: string | null }) {
  return (
    <div className="flex items-center gap-2.5">
      <Avatar name={name} className="size-[34px] text-[11px]" />
      <div className="min-w-0"><div className="font-bold">{name}</div>{sub && <div className="text-[11.5px] text-muted-foreground">{sub}</div>}</div>
    </div>
  );
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative w-64 max-w-full">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-[15px] -translate-y-1/2 text-muted-foreground" />
      <input value={value} onChange={e => onChange(e.target.value)} aria-label={label} placeholder={`${label}…`} className={cn(fieldClass, "h-9 bg-card pl-9")} />
    </div>
  );
}
