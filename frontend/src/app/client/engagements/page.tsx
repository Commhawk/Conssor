"use client";

import { CalendarDays } from "lucide-react";
import { usePortalData } from "@/portals/client/components/PortalProvider";
import NewEngagementDialog from "@/portals/client/components/NewEngagementDialog";
import EngagementCard from "@/portals/client/components/EngagementCard";
import { Empty, PageHead, Panel } from "@/portals/client/components/portal-ui";

export default function EngagementsPage() {
  const { engagements } = usePortalData();
  const isClosed = (s: string) => s === "completed" || s === "cancelled";
  const sections = [
    { title: "Current", items: engagements.filter(e => !isClosed(e.status)) },
    { title: "Past", items: engagements.filter(e => isClosed(e.status)) },
  ].filter(s => s.items.length);

  return (
    <>
      <PageHead title="Engagements" sub="Track progress, milestones and activation for each project."><NewEngagementDialog /></PageHead>
      {sections.length === 0 && (
        <Panel><Empty icon={CalendarDays} title="No engagements yet">Start one to get matched with an expert and receive a quote.</Empty></Panel>
      )}
      {sections.map(s => (
        <Panel key={s.title} title={s.title}>
          <div className="flex flex-col gap-3">{s.items.map(e => <EngagementCard key={e.id} engagement={e} />)}</div>
        </Panel>
      ))}
    </>
  );
}
