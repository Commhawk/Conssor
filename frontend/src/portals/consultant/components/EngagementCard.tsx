import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";
import { IconTile, Pill, Progress } from "@/portals/consultant/components/portal-ui";
import { daysUntil, formatDate } from "@/lib/format";
import { dueText, engagementBadge, isClosed, nextMilestone, progress, projectTitle } from "@/portals/consultant/lib/portal";
import type { Engagement } from "@/portals/consultant/lib/types";
import { cn } from "@/lib/utils";

export default function EngagementCard({ engagement: e }: { engagement: Engagement }) {
  const badge = engagementBadge(e.status);
  const { done, total, pct } = progress(e);
  const next = isClosed(e) ? null : nextMilestone(e);

  return (
    <article className="relative flex flex-col gap-2.5 rounded-[13px] border bg-card px-4 py-[15px] transition-colors hover:border-primary/40">
      <div className="flex items-start gap-3">
        <IconTile icon={BriefcaseBusiness} tone={badge.tone} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[13.5px] leading-snug">
            {/* Stretched link: the whole card opens the engagement */}
            <Link href={`/consultant/engagements/${e.id}`} className="after:absolute after:inset-0 after:rounded-[13px]">{projectTitle(e)}</Link>
          </h3>
          <p className="mt-px text-[11.5px] text-muted-foreground">{[e.name, e.domain, e.stage].filter(Boolean).join(" · ")}</p>
        </div>
        <Pill tone={badge.tone}>{badge.label}</Pill>
      </div>
      {total > 0 && <Progress value={pct} label="Milestones completed" />}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted-foreground [&_strong]:font-bold [&_strong]:text-foreground">
        {total > 0 ? <span><strong>{done}</strong> of <strong>{total}</strong> milestones</span> : <span>Started <strong>{formatDate(e.start)}</strong></span>}
        {next && <span>Next: <strong>{next.name}</strong></span>}
        {next && <span className={cn("font-bold text-foreground", daysUntil(next.due_date) < 0 && "text-rose-700")}>{dueText(next.due_date)}</span>}
      </div>
    </article>
  );
}
