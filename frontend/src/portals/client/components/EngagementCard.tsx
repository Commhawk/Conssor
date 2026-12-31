import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";
import { IconTile, Pill, Progress } from "@/portals/client/components/portal-ui";
import PaymentDialog from "@/portals/client/components/PaymentDialog";
import { daysUntil, dueLabel, formatDate } from "@/lib/format";
import { engagementBadge, lockState, nextMilestone, progress, projectTitle } from "@/portals/client/lib/portal";
import type { Engagement } from "@/portals/client/lib/types";

export default function EngagementCard({ engagement: e }: { engagement: Engagement }) {
  const badge = engagementBadge(e);
  const lock = lockState(e);
  const { done, total, pct } = progress(e);
  const next = nextMilestone(e);

  return (
    <article className="relative flex flex-col gap-2.5 rounded-[13px] border bg-card px-4 py-[15px] transition-colors hover:border-primary/40">
      <div className="flex items-start gap-3">
        <IconTile icon={BriefcaseBusiness} tone={badge.tone === "slate" ? "slate" : lock === "matching" ? "ink" : "brass"} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[13.5px] leading-snug">
            {/* Stretched link: the whole card opens the engagement */}
            <Link href={`/client/engagements/${e.id}`} className="after:absolute after:inset-0 after:rounded-[13px]">{projectTitle(e)}</Link>
          </h3>
          <p className="mt-px text-[11.5px] text-muted-foreground">
            {e.consultant ? `Lead consultant: ${e.consultant.full_name}` : "Consultant being matched"}
            {e.scope.length > 1 && ` · +${e.scope.length - 1} more service${e.scope.length > 2 ? "s" : ""}`}
          </p>
        </div>
        <Pill tone={badge.tone}>{badge.label}</Pill>
      </div>

      {lock === "matching" ? (
        <p className="text-[12px] text-muted-foreground">We&apos;re selecting the right expert for your project. You&apos;ll be able to activate it once they&apos;re assigned.</p>
      ) : lock === "payment" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] text-muted-foreground">Fund the project to secure your consultant and unlock milestones.</p>
          <div className="relative z-10"><PaymentDialog engagement={e} label="Activate project" size="sm" /></div>
        </div>
      ) : (
        <>
          {total > 0 && <Progress value={pct} label="Milestones completed" />}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted-foreground [&_strong]:font-bold [&_strong]:text-foreground">
            {total > 0 ? <span><strong>{done}</strong> of <strong>{total}</strong> milestones</span> : <span>Started <strong>{formatDate(e.start_date)}</strong></span>}
            {next && <span>Next: <strong>{next.name}</strong></span>}
            {next && <span className={daysUntil(next.due_date) < 0 ? "text-rose-700 [&_strong]:text-rose-700" : ""}>Due <strong>{dueLabel(next.due_date)}</strong></span>}
            {e.payment_status === "partially_paid" && <div className="relative z-10 ml-auto"><PaymentDialog engagement={e} label="Pay balance" size="sm" variant="outline" /></div>}
          </div>
        </>
      )}
    </article>
  );
}
