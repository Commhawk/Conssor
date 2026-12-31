"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import AssignDialog from "@/portals/admin/components/AssignDialog";
import { usePortalData } from "@/portals/admin/components/PortalProvider";
import { Empty, PageHead, Panel, Pill, SearchBox, Table, Tabs } from "@/portals/admin/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, plural } from "@/lib/format";
import { engagementBadge, needsConsultant, paymentBadge, projectTitle } from "@/portals/admin/lib/portal";
import type { Engagement } from "@/portals/admin/lib/types";

const FILTERS: { value: string; label: string; test: (e: Engagement) => boolean }[] = [
  { value: "all", label: "All", test: () => true },
  { value: "unassigned", label: "Needs a consultant", test: needsConsultant },
  { value: "active", label: "Active", test: e => e.status === "active" && !!e.consultant_id },
  { value: "on_hold", label: "On hold", test: e => e.status === "on_hold" },
  { value: "completed", label: "Completed", test: e => e.status === "completed" },
];

export default function EngagementsPage() {
  const { engagements } = usePortalData();
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = engagements
    .filter(FILTERS.find(f => f.value === filter)!.test)
    .filter(e => [projectTitle(e), e.client_name, e.consultant_name, e.domain, ...e.scope].join(" ").toLowerCase().includes(q));
  const waiting = engagements.filter(needsConsultant).length;

  return (
    <>
      <PageHead title="Engagements" sub={`${plural(engagements.length, "project")} on the platform. ${waiting ? `${waiting} need${waiting === 1 ? "s" : ""} a consultant.` : "All of them have a consultant."}`}>
        <SearchBox value={query} onChange={setQuery} label="Search engagements" />
      </PageHead>
      <Panel>
        <div className="mb-4">
          <Tabs label="Filter engagements" value={filter} onChange={setFilter} options={FILTERS.map(f => ({ value: f.value, label: f.label, count: engagements.filter(f.test).length }))} />
        </div>
        {shown.length ? (
          <Table min="min-w-[960px]" head={<><th>Project</th><th>Consultant</th><th>Started</th><th>Milestones</th><th>Status</th><th>Payment</th><th><span className="sr-only">Actions</span></th></>}>
            {shown.map(e => (
              <tr key={e.id}>
                <td>
                  <Link href={`/admin/engagements/${e.id}`} className="font-bold hover:text-primary-hover hover:underline">{projectTitle(e)}</Link>
                  <div className="text-[11.5px] text-muted-foreground">{e.client_name}</div>
                </td>
                <td>
                  {e.consultant_id ? (
                    <><div className="text-muted-foreground">{e.consultant_name}</div>{e.acceptance === "pending" && <div className="text-[11.5px] text-amber-700">Hasn&apos;t accepted yet</div>}</>
                  ) : <Pill tone={needsConsultant(e) ? "rose" : "slate"}>{e.reassign_requested ? "Reassign" : "None"}</Pill>}
                </td>
                <td className="whitespace-nowrap text-muted-foreground">{formatDate(e.start_date)}</td>
                <td className="text-muted-foreground">{e.milestones_total ? `${e.milestones_done} of ${e.milestones_total}` : "—"}</td>
                <td><Pill tone={engagementBadge(e.status).tone}>{engagementBadge(e.status).label}</Pill></td>
                <td><Pill tone={paymentBadge(e.payment_status).tone}>{paymentBadge(e.payment_status).label}</Pill></td>
                <td className="text-right">
                  {needsConsultant(e) ? <AssignDialog engagement={e} size="sm" /> : <Link href={`/admin/engagements/${e.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>View</Link>}
                </td>
              </tr>
            ))}
          </Table>
        ) : <Empty icon={CalendarDays} title={engagements.length ? "No engagements match" : "No engagements yet"}>{engagements.length ? "Try another filter or search." : "Projects appear here once a client signs up."}</Empty>}
      </Panel>
    </>
  );
}
