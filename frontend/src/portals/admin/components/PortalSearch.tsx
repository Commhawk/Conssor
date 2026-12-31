"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, Search, UserRoundCheck, Users, Zap } from "lucide-react";
import { usePortal } from "@/portals/admin/components/PortalProvider";
import { clientName, projectTitle } from "@/portals/admin/lib/portal";

export default function PortalSearch() {
  const router = useRouter();
  const { data } = usePortal();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const q = query.trim().toLowerCase();
  const results = !q || !data ? [] : [
    ...data.leads.map(l => ({
      key: `l-${l.id}`, icon: Zap, href: `/admin/leads?show=${l.id}`, title: l.organization_name, sub: `Lead · ${l.domain}`,
      text: [l.organization_name, l.contact_email, l.domain, l.submitted_by, "lead"].join(" "),
    })),
    ...data.clients.map(c => ({
      key: `c-${c.id}`, icon: Users, href: `/admin/clients?show=${c.id}`, title: clientName(c), sub: `Client · ${c.contact}`,
      text: [c.organization, c.contact, c.email, c.country, "client"].join(" "),
    })),
    ...data.consultants.map(c => ({
      key: `s-${c.id}`, icon: UserRoundCheck, href: `/admin/consultants?show=${c.id}`, title: c.full_name, sub: `Consultant · ${c.expertise.slice(0, 2).join(", ")}`,
      text: [c.full_name, c.email, ...c.expertise, "consultant"].join(" "),
    })),
    ...data.engagements.map(e => ({
      key: `e-${e.id}`, icon: CalendarDays, href: `/admin/engagements/${e.id}`, title: projectTitle(e), sub: `Engagement · ${e.client_name}`,
      text: [e.title, e.client_name, e.consultant_name, e.domain, ...e.scope, e.id, "engagement"].join(" "),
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
        aria-label="Search leads, clients, consultants and engagements"
        placeholder="Search leads, clients, consultants, engagements…"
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
