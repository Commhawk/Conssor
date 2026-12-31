"use client";

import { useState } from "react";
import Link from "next/link";
import { SquareCheckBig } from "lucide-react";
import { usePortalData } from "@/portals/consultant/components/PortalProvider";
import { Empty, IconTile, PageHead, Panel, Pill, Tabs } from "@/portals/consultant/components/portal-ui";
import { formatDate } from "@/lib/format";
import { buildAssignments, dueText, isClosed, milestoneBadge, projectTitle, type Due } from "@/portals/consultant/lib/portal";
import type { Engagement, Milestone } from "@/portals/consultant/lib/types";
import { cn } from "@/lib/utils";

function Row({ milestone: m, engagement: e, done }: { milestone: Milestone; engagement: Engagement; done?: boolean }) {
  const badge = milestoneBadge(m.status);
  const late = !done && dueText(m.due_date).startsWith("Overdue");
  return (
    <Link href={`/consultant/engagements/${e.id}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0 hover:text-primary-hover md:grid-cols-[auto_minmax(0,1fr)_170px_100px]">
      <IconTile icon={SquareCheckBig} tone={badge.tone} size="sm" />
      <span className="min-w-0">
        <span className="block text-[13px] leading-snug font-bold">{m.name}</span>
        <span className="block truncate text-[11.5px] text-muted-foreground">{projectTitle(e)} · {e.name}{m.owner === "both" && " · Shared with client"}</span>
      </span>
      <span className="text-right text-[12px] max-md:col-span-2 max-md:col-start-2 max-md:row-start-2 max-md:text-left">
        <span className={cn("font-bold", late && "text-rose-700")}>{done ? "Completed" : dueText(m.due_date)}</span>
        <span className="block text-[11px] text-muted-foreground max-md:ml-1.5 max-md:inline">{formatDate(m.due_date)}</span>
      </span>
      <span className="text-right"><Pill tone={badge.tone}>{badge.label}</Pill></span>
    </Link>
  );
}

export default function AssignmentsPage() {
  const { engagements } = usePortalData();
  const [filter, setFilter] = useState<"all" | Due>("all");
  const mine = buildAssignments(engagements);
  const shown = mine.filter(a => filter === "all" || a.due === filter);
  const count = (due: Due) => mine.filter(a => a.due === due).length;

  const others = engagements.flatMap(engagement => engagement.milestones.map(milestone => ({ milestone, engagement })));
  const withClient = others.filter(({ milestone: m, engagement: e }) => m.owner === "client" && m.status !== "completed" && !isClosed(e));
  const completed = others.filter(({ milestone: m }) => m.owner !== "client" && m.status === "completed").reverse();

  return (
    <>
      <PageHead title="My Assignments" sub="Every milestone you're responsible for, soonest first." />
      <Panel>
        <div className="mb-4">
          <Tabs label="Filter assignments" value={filter} onChange={setFilter} options={[
            { value: "all", label: "All", count: mine.length },
            { value: "now", label: "Today and overdue", count: count("now") },
            { value: "week", label: "Next 7 days", count: count("week") },
            { value: "later", label: "Later", count: count("later") },
          ]} />
        </div>
        {shown.length
          ? <div className="divide-y divide-border/60">{shown.map(a => <Row key={a.milestone.id} {...a} />)}</div>
          : <Empty icon={SquareCheckBig} title="Nothing here">{mine.length ? "No milestones fall in this period." : "Milestones you own appear here once a project has a roadmap."}</Empty>}
      </Panel>
      {withClient.length > 0 && <Panel title="Waiting on Clients"><div className="divide-y divide-border/60">{withClient.map(a => <Row key={a.milestone.id} {...a} />)}</div></Panel>}
      {completed.length > 0 && <Panel title="Completed"><div className="divide-y divide-border/60">{completed.map(a => <Row key={a.milestone.id} {...a} done />)}</div></Panel>}
    </>
  );
}
