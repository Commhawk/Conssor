"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, FileText, ReceiptText, Search, Zap } from "lucide-react";
import { usePortal } from "@/portals/consultant/components/PortalProvider";
import { buildDocuments, projectTitle, quoteBadge } from "@/portals/consultant/lib/portal";
import { money } from "@/lib/format";

export default function PortalSearch() {
  const router = useRouter();
  const { data } = usePortal();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const q = query.trim().toLowerCase();
  const results = !q || !data ? [] : [
    ...data.engagements.map(e => ({
      key: `e-${e.id}`, icon: CalendarDays, href: `/consultant/engagements/${e.id}`, title: projectTitle(e), sub: `Engagement · ${e.name}`,
      text: [e.title, e.name, e.contact, e.domain, ...e.scope, e.id, ...e.milestones.map(m => m.name)].join(" "),
    })),
    ...data.leads.map(l => ({
      key: `l-${l.id}`, icon: Zap, href: `/consultant/leads#${l.id}`, title: projectTitle(l), sub: `Lead · ${l.client_name}`,
      text: [l.title, l.client_name, l.project_name, ...l.scope, ...l.domain_tags, "lead"].join(" "),
    })),
    ...data.engagements.flatMap(e => e.latest_quote ? [{
      key: `q-${e.id}`, icon: ReceiptText, href: `/consultant/quotes#${e.id}`, title: `Quote for ${e.name}`,
      sub: `${money(e.latest_quote.final_price)} · ${quoteBadge(e.latest_quote.status).label}`,
      text: ["quote", e.name, e.title, ...e.scope, e.latest_quote.final_price].join(" "),
    }] : []),
    ...buildDocuments(data.engagements).map(d => ({
      key: `d-${d.id}`, icon: FileText, href: "/consultant/docs", title: d.title, sub: `Document · ${d.engagement.name}`, text: `${d.title} ${d.meta} ${d.engagement.name}`,
    })),
  ].filter(r => r.text.toLowerCase().includes(q)).slice(0, 8);

  const close = () => { setOpen(false); setQuery(""); };

  return (
    <form
      role="search"
      className="relative max-w-[480px] min-w-0 flex-1"
      onSubmit={e => { e.preventDefault(); if (results[0]) { router.push(results[0].href); close(); } }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-3 size-[15px] -translate-y-1/2 text-muted-foreground" />
      <input
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        aria-label="Search engagements, leads, quotes and documents"
        placeholder="Search engagements, clients, documents…"
        className="h-9 w-full rounded-[9px] border bg-background pr-3 pl-[34px] text-base outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 md:text-[13px]"
      />
      {open && q && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 min-w-64 rounded-xl border bg-popover p-1.5 shadow-lg">
          {results.length === 0 && <p className="px-2.5 py-2 text-[12.5px] text-muted-foreground">No matches for “{query.trim()}”.</p>}
          {results.map(({ key, icon: Icon, href, title, sub }) => (
            <Link key={key} href={href} onClick={close} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none hover:bg-muted focus-visible:bg-muted">
              <Icon className="size-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-bold">{title}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{sub}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </form>
  );
}
