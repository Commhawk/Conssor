"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, FileText, ListChecks, MessageSquare, TriangleAlert } from "lucide-react";
import { usePortalData } from "@/portals/consultant/components/PortalProvider";
import QuoteDialog from "@/portals/consultant/components/QuoteDialog";
import PendingReviews from "@/portals/consultant/components/ReviewDialogs";
import { Avatar, Empty, Field, PageHead, Panel, Pill, Progress, Tag } from "@/portals/consultant/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { fileUrl } from "@/portals/consultant/lib/api";
import { formatDate, money, weeks } from "@/lib/format";
import { buildDocuments, engagementBadge, milestoneBadge, needsQuote, paymentBadge, progress, projectTitle, quoteBadge, sumNet } from "@/portals/consultant/lib/portal";
import type { Milestone } from "@/portals/consultant/lib/types";
import { cn } from "@/lib/utils";

const DOT: Record<string, string> = {
  in_progress: "border-primary bg-accent",
  completed: "border-emerald-600 bg-emerald-600 text-white",
  overdue: "border-rose-600 bg-rose-100",
};

const OWNER: Record<string, string> = { consultant: "You", client: "Client", both: "You and the client" };

function Timeline({ milestones }: { milestones: Milestone[] }) {
  return (
    <ol>
      {milestones.map(m => {
        const badge = milestoneBadge(m.status);
        return (
          <li key={m.id} className="group relative flex gap-4 pb-6 last:pb-0">
            <span className="absolute top-5 bottom-0 left-[9px] w-px bg-border group-last:hidden" />
            <span className={cn("mt-px flex size-[19px] shrink-0 items-center justify-center rounded-full border-2 border-border bg-card", DOT[m.status])}>
              {m.status === "completed" && <Check className="size-3" strokeWidth={3} />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h3 className="text-[13.5px]">{m.name}</h3>
                <Pill tone={badge.tone}>{badge.label}</Pill>
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">Due {formatDate(m.due_date)} · Owner: {OWNER[m.owner] ?? m.owner}</p>
              {m.notes && <p className="mt-1.5 text-[12.5px] text-muted-foreground">{m.notes}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function EngagementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { engagements, payments } = usePortalData();
  const e = engagements.find(x => x.id === id);

  const back = (
    <Link href="/consultant/engagements" className="flex w-fit items-center gap-1.5 text-[12.5px] font-bold text-primary-hover hover:underline">
      <ArrowLeft className="size-3.5" />All engagements
    </Link>
  );

  if (!e) return <>{back}<Panel><Empty icon={TriangleAlert} title="Engagement not found">It may have been reassigned, or the link is incorrect.</Empty></Panel></>;

  const badge = engagementBadge(e.status);
  const { done, total, pct } = progress(e);
  const q = e.latest_quote;
  const files = buildDocuments([e]);
  const brief = e.description || e.project_summary;
  const paid = payments.filter(p => p.engagement_id === e.id && p.status === "paid");

  return (
    <>
      {back}
      <PageHead title={projectTitle(e)} sub={e.name}>
        <Link href={`/consultant/mediator?e=${e.id}`} className={buttonVariants({ variant: "outline" })}><TriangleAlert />Report an issue</Link>
        <Link href={`/consultant/messages?e=${e.id}`} className={buttonVariants()}><MessageSquare />Messages</Link>
      </PageHead>

      <PendingReviews engagement={e} className="-my-1 rounded-xl border border-amber-200" />

      <div className="grid grid-cols-1 gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[22px]">
          <Panel>
            <div className="mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <Pill tone={badge.tone}>{badge.label}</Pill>
              <Pill tone={paymentBadge(e.payment_status).tone}>{paymentBadge(e.payment_status).label}</Pill>
              <span className="text-[11.5px] font-semibold text-muted-foreground">ID {e.id.slice(0, 8).toUpperCase()}</span>
            </div>
            {brief && <p className="mb-4 max-w-[80ch] text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{brief}</p>}
            {e.task && <div className="mb-4 rounded-[10px] border bg-background p-3"><Field label="Key objective">{e.task}</Field></div>}
            <div className="mb-5 flex flex-wrap gap-1.5">{e.scope.map(s => <Tag key={s}>{s}</Tag>)}</div>
            <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field label="Start date">{formatDate(e.start)}</Field>
              <Field label="End date">{e.end ? formatDate(e.end) : "Continuous"}</Field>
              <Field label="Stage">{e.stage}</Field>
              <Field label="Milestones">{total ? `${done} of ${total}` : "None yet"}</Field>
            </div>
            {total > 0 && <Progress value={pct} label="Milestones completed" />}
          </Panel>
          <Panel title="Milestones" className="flex-1">
            {total ? <Timeline milestones={e.milestones} /> : <Empty icon={ListChecks} title="No milestones yet">The project roadmap will appear here.</Empty>}
          </Panel>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-[22px] md:grid-cols-2 xl:flex xl:flex-col xl:[&>*:last-child]:flex-1">
          <Panel title="Client">
            <div className="flex items-center gap-3">
              <Avatar name={e.name} />
              <div className="min-w-0">
                <div className="text-[13.5px] font-extrabold">{e.name}</div>
                <div className="text-[11.5px] text-muted-foreground">{e.contact}</div>
              </div>
            </div>
            {e.domain && <div className="mt-3"><Tag>{e.domain}</Tag></div>}
          </Panel>

          <Panel title="Quote">
            {q && (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-2.5">
                  <span className="text-xl font-extrabold">{money(q.final_price)}</span>
                  <Pill tone={quoteBadge(q.status).tone}>{quoteBadge(q.status).label}</Pill>
                </div>
                {q.generated_pdf_url && <Field label="Timeline">{weeks(q.timeline_weeks)}</Field>}
              </>
            )}
            {needsQuote(e) ? (
              <div className="mt-3 first:mt-0">
                {!q && <p className="mb-3 text-[12.5px] text-muted-foreground">No quote yet.</p>}
                <QuoteDialog engagementId={e.id} clientName={e.name} label="Prepare quote" />
              </div>
            ) : !q && <p className="text-[12.5px] text-muted-foreground">No quote for this project.</p>}
          </Panel>

          <Panel title="Your Earnings">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Earned so far">{money(sumNet(paid))}</Field>
              <Field label="Client payments">{paid.length}</Field>
            </div>
          </Panel>

          <Panel title="Files">
            {files.length ? (
              <div className="flex flex-col items-start gap-2">
                {files.map(f => <a key={f.id} href={fileUrl(f.path)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><FileText />{f.title}</a>)}
              </div>
            ) : <p className="text-[12.5px] text-muted-foreground">Quotes and certificates appear here once they&apos;re created.</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
