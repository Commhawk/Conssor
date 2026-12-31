"use client";

import { useState } from "react";
import { money } from "@/lib/format";
import type { MonthTotal } from "@/portals/admin/lib/portal";
import { cn } from "@/lib/utils";

/** The next clean number a scale with four steps can end on. */
function niceMax(max: number) {
  const step = max / 4 || 1;
  const pow = 10 ** Math.floor(Math.log10(step));
  return [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= step)! * 4;
}

const axisMoney = (n: number) => `$${n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 })}`;

/** Client payments per month as columns. Each month shows its numbers on hover or focus, and in the table below. */
export function MonthlyColumns({ months }: { months: MonthTotal[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceMax(Math.max(...months.map(m => m.amount)));
  const peak = months.reduce((best, m, i) => (m.amount > months[best].amount ? i : best), 0);

  return (
    <figure>
      <div className="relative ml-11 h-56">
        {[4, 3, 2, 1, 0].map(i => (
          <div key={i} aria-hidden className={cn("absolute inset-x-0 border-t", i ? "border-border/60" : "border-border")} style={{ bottom: `${i * 25}%` }}>
            <span className="absolute -top-2 right-full pr-2 text-[10.5px] whitespace-nowrap text-muted-foreground tabular-nums">{axisMoney((top / 4) * i)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {months.map((m, i) => (
            <button key={m.key} type="button" onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              aria-label={`${m.label}: ${money(m.amount)} from clients, ${money(m.fee)} platform fee`}
              className="relative flex h-full min-w-0 flex-1 items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {m.amount > 0 && (
                <span className={cn("w-[62%] max-w-6 rounded-t-[4px] bg-primary transition-opacity", active !== null && active !== i && "opacity-55")} style={{ height: `${(m.amount / top) * 100}%` }} />
              )}
              {i === peak && m.amount > 0 && active === null && (
                <span aria-hidden className="absolute text-[11px] font-extrabold" style={{ bottom: `calc(${(m.amount / top) * 100}% + 4px)` }}>{axisMoney(m.amount)}</span>
              )}
            </button>
          ))}
        </div>
        {active !== null && (
          <div aria-hidden className="pointer-events-none absolute top-0 z-10 w-40 rounded-lg border bg-popover px-3 py-2 text-[11.5px] shadow-lg"
            style={active < months.length / 2 ? { left: `${((active + 1) / months.length) * 100}%` } : { right: `${((months.length - active) / months.length) * 100}%` }}>
            <div className="text-[15px] font-extrabold">{money(months[active].amount)}</div>
            <div className="text-muted-foreground">{months[active].label}</div>
            <div className="mt-1 text-muted-foreground">Platform fee <strong>{money(months[active].fee)}</strong></div>
          </div>
        )}
      </div>
      <div aria-hidden className="mt-1.5 ml-11 flex">
        {months.map(m => <span key={m.key} className="min-w-0 flex-1 text-center text-[10.5px] text-muted-foreground">{m.label.slice(0, 3)}</span>)}
      </div>
      <details className="mt-3">
        <summary className="w-fit cursor-pointer text-[12px] font-bold text-primary-hover">Show as a table</summary>
        <table className="mt-2 w-full text-left text-[12.5px]">
          <thead><tr className="border-b text-[11.5px] text-muted-foreground [&>th]:pb-1.5 [&>th]:font-semibold"><th>Month</th><th className="text-right">Client payments</th><th className="text-right">Platform fee</th></tr></thead>
          <tbody className="divide-y divide-border/60 tabular-nums [&_td]:py-1.5">
            {months.map(m => <tr key={m.key}><td>{m.label}</td><td className="text-right font-bold">{money(m.amount)}</td><td className="text-right text-muted-foreground">{money(m.fee)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Counts or amounts compared as horizontal bars, each with its value at the end. */
export function BarList({ rows, format = String, empty }: { rows: { label: string; value: number }[]; format?: (n: number) => string; empty: string }) {
  const max = Math.max(...rows.map(r => r.value), 0);
  if (!max) return <p className="text-[12.5px] text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1">
      {rows.map(r => (
        <li key={r.label} className="-mx-2 grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted">
          <span className="text-[12.5px] leading-tight text-muted-foreground">{r.label}</span>
          <span className="flex items-center gap-2">
            {r.value > 0 && <span aria-hidden className="h-3 rounded-r-[4px] bg-primary" style={{ width: `calc(${(r.value / max) * 100}% - ${(r.value / max) * 3.5}rem)` }} />}
            <span className="text-[12.5px] font-extrabold tabular-nums">{format(r.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
