"use client";

import { useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { usePortalData } from "@/portals/admin/components/PortalProvider";
import { Empty, PageHead, Panel, Person, Pill, SearchBox, Table, Tabs, targetClass } from "@/portals/admin/components/portal-ui";
import { formatDate, plural } from "@/lib/format";
import { clientBadge, clientName, projectTitle } from "@/portals/admin/lib/portal";

const STATUSES = ["unassigned", "assigned", "active", "completed"];

export default function ClientsPage() {
  const { clients, engagements } = usePortalData();
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const projects = Map.groupBy(engagements, e => e.client_id);
  const shown = clients
    .filter(c => status === "all" || c.status === status)
    .filter(c => [c.organization, c.contact, c.email, c.country].join(" ").toLowerCase().includes(q));

  return (
    <>
      <PageHead title="Clients" sub={`${plural(clients.length, "client")} with ${plural(engagements.length, "project")}.`}>
        <SearchBox value={query} onChange={setQuery} label="Search clients" />
      </PageHead>
      <Panel>
        <div className="mb-4">
          <Tabs label="Filter by status" value={status} onChange={setStatus} options={[
            { value: "all", label: "All", count: clients.length },
            ...STATUSES.map(s => ({ value: s, label: clientBadge(s).label, count: clients.filter(c => c.status === s).length })),
          ]} />
        </div>
        {shown.length ? (
          <Table min="min-w-[860px]" head={<><th>Client</th><th>Email</th><th>Country</th><th>Projects</th><th>Joined</th><th>Status</th></>}>
            {shown.map(c => (
              <tr key={c.id} id={c.id} className={targetClass}>
                <td><Person name={clientName(c)} sub={c.organization ? c.contact : null} /></td>
                <td><a href={`mailto:${c.email}`} className="text-muted-foreground hover:text-primary-hover hover:underline">{c.email}</a></td>
                <td className="text-muted-foreground">{c.country || "—"}</td>
                <td>
                  {(projects.get(c.id) ?? []).map(e => (
                    <Link key={e.id} href={`/admin/engagements/${e.id}`} className="block w-fit font-bold hover:text-primary-hover hover:underline">{projectTitle(e)}</Link>
                  ))}
                  {!projects.has(c.id) && <span className="text-muted-foreground">None</span>}
                </td>
                <td className="whitespace-nowrap text-muted-foreground">{formatDate(c.joined_at)}</td>
                <td><Pill tone={clientBadge(c.status).tone}>{clientBadge(c.status).label}</Pill></td>
              </tr>
            ))}
          </Table>
        ) : <Empty icon={Users} title={clients.length ? "No clients match" : "No clients yet"}>{clients.length ? "Try another status or search." : "Clients appear here once they sign up."}</Empty>}
      </Panel>
    </>
  );
}
