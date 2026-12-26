"use client";

import { CalendarDays } from "lucide-react";
import EngagementCard from "@/components/EngagementCard";
import { usePortalData } from "@/components/PortalProvider";
import { Empty, PageHead, Panel } from "@/components/portal-ui";
import { isClosed } from "@/lib/portal";

export default function EngagementsPage() {
  const { engagements } = usePortalData();
  const sections = [
    { title: "Current", items: engagements.filter(e => !isClosed(e)) },
    { title: "Past", items: engagements.filter(isClosed) },
  ].filter(s => s.items.length);

  return (
    <>
      <PageHead title="Engagements" sub="Progress and next steps for each of your projects." />
      {sections.length === 0 && <Panel><Empty icon={CalendarDays} title="No engagements yet">Projects appear here once you accept a lead.</Empty></Panel>}
      {sections.map(s => (
        <Panel key={s.title} title={s.title}>
          <div className="flex flex-col gap-3">{s.items.map(e => <EngagementCard key={e.id} engagement={e} />)}</div>
        </Panel>
      ))}
    </>
  );
}
