"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageSquare, Search, Users } from "lucide-react";
import { usePortal, usePortalData } from "@/portals/consultant/components/PortalProvider";
import { Avatar, Empty, PageHead, Panel, Pill, fieldClass } from "@/portals/consultant/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { engagementBadge, projectTitle } from "@/portals/consultant/lib/portal";
import { cn } from "@/lib/utils";

export default function ClientsPage() {
  const { unread } = usePortal();
  const { engagements } = usePortalData();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = engagements
    .filter(e => [e.name, e.contact, e.domain, e.stage, e.title, ...e.scope].join(" ").toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
  const clients = new Set(engagements.map(e => e.client_id)).size;

  return (
    <>
      <PageHead title="Clients" sub={`${clients} client${clients === 1 ? "" : "s"} across ${engagements.length} project${engagements.length === 1 ? "" : "s"}.`}>
        {engagements.length > 0 && (
          <div className="relative w-64 max-w-full">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-[15px] -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={e => setQuery(e.target.value)} aria-label="Search clients" placeholder="Search clients…" className={cn(fieldClass, "h-9 bg-card pl-9")} />
          </div>
        )}
      </PageHead>
      <Panel>
        {engagements.length === 0 ? <Empty icon={Users} title="No clients yet">Clients appear here once you accept a lead.</Empty> : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b text-[11.5px] text-muted-foreground [&>th]:pr-4 [&>th]:pb-2.5 [&>th]:font-semibold">
                  <th>Client</th><th>Project</th><th>Stage</th><th>Started</th><th>Status</th><th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 [&_td]:py-3 [&_td]:pr-4 [&_td:last-child]:pr-0">
                {shown.map(e => (
                  <tr key={e.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={e.name} className="size-[34px] text-[11px]" />
                        <div><div className="font-bold">{e.name}</div><div className="text-[11.5px] text-muted-foreground">{e.contact}</div></div>
                      </div>
                    </td>
                    <td><Link href={`/consultant/engagements/${e.id}`} className="font-bold hover:text-primary-hover hover:underline">{projectTitle(e)}</Link><div className="text-[11.5px] text-muted-foreground">{e.domain}</div></td>
                    <td className="text-muted-foreground">{e.stage}</td>
                    <td className="whitespace-nowrap text-muted-foreground">{formatDate(e.start)}</td>
                    <td><Pill tone={engagementBadge(e.status).tone}>{engagementBadge(e.status).label}</Pill></td>
                    <td className="text-right whitespace-nowrap">
                      <Link href={`/consultant/messages?e=${e.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}><MessageSquare />Message{!!unread[e.id] && ` (${unread[e.id]})`}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && <p className="pt-4 text-[12.5px] text-muted-foreground">No clients match “{query.trim()}”.</p>}
          </div>
        )}
      </Panel>
    </>
  );
}
