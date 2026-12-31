"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, Copy, DollarSign, ExternalLink, FileText, ListChecks, Lock, MessageSquare, Star, TriangleAlert, Users } from "lucide-react";
import { usePortalData } from "@/portals/client/components/PortalProvider";
import NewEngagementDialog from "@/portals/client/components/NewEngagementDialog";
import PaymentDialog from "@/portals/client/components/PaymentDialog";
import QuoteActions from "@/portals/client/components/QuoteActions";
import ReassignDialog from "@/portals/client/components/ReassignDialog";
import { Avatar, Empty, Field, IconTile, PageHead, Panel, Pill, Progress, Tag } from "@/portals/client/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { fileUrl } from "@/portals/client/lib/api";
import { formatDate, money } from "@/lib/format";
import { engagementBadge, lockState, milestoneBadge, paymentBadge, progress, projectTitle, quoteBadge, quoteWeeks } from "@/portals/client/lib/portal";
import type { Milestone, Quote } from "@/portals/client/lib/types";
import { cn } from "@/lib/utils";

const DOT: Record<string, string> = {
  in_progress: "border-primary bg-accent",
  completed: "border-emerald-600 bg-emerald-600 text-white",
  overdue: "border-rose-600 bg-rose-100",
};

function CopyId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={copy} title={id} className="inline-flex cursor-pointer items-center gap-1.5 rounded-md text-[11.5px] font-semibold text-muted-foreground hover:text-primary-hover">
      ID {id.slice(0, 8).toUpperCase()}
      {copied ? <><Check className="size-3" />Copied</> : <Copy className="size-3" aria-label="Copy full ID" />}
    </button>
  );
}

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
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">Due {formatDate(m.due_date)} · Owner: {m.owner}</p>
              {m.notes && <p className="mt-1.5 text-[12.5px] text-muted-foreground">{m.notes}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function QuoteRow({ quote: q }: { quote: Quote }) {
  const badge = quoteBadge(q.status);
  const pdf = q.signed_pdf_url || q.generated_pdf_url;
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="text-base font-extrabold">{money(q.final_price)}</span>
        <Pill tone={badge.tone}>{badge.label}</Pill>
        <span className="text-[11.5px] text-muted-foreground">{formatDate(q.created_at)}{quoteWeeks(q) ? ` · about ${quoteWeeks(q)} weeks` : ""}</span>
        {pdf && <a href={fileUrl(pdf)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm", className: "ml-auto" })}><FileText />{q.signed_pdf_url ? "Signed quote" : "Document"}</a>}
      </div>
      {q.ai_rationale && <p className="mt-2 max-w-[80ch] text-[12.5px] text-muted-foreground">{q.ai_rationale}</p>}
      {q.ai_scope_of_work && <p className="mt-2 max-w-[80ch] text-[12.5px] whitespace-pre-wrap text-muted-foreground"><strong className="text-foreground">Scope: </strong>{q.ai_scope_of_work}</p>}
      {(q.status === "sent_to_client" || q.status === "negotiating") && <div className="mt-3"><QuoteActions quote={q} /></div>}
    </div>
  );
}

export default function EngagementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { engagements, profile } = usePortalData();
  const e = engagements.find(x => x.id === id);

  const back = (
    <Link href="/client/engagements" className="flex w-fit items-center gap-1.5 text-[12.5px] font-bold text-primary-hover hover:underline">
      <ArrowLeft className="size-3.5" />All engagements
    </Link>
  );

  if (!e) {
    return <>{back}<Panel><Empty icon={TriangleAlert} title="Engagement not found">It may have been removed, or the link is incorrect.</Empty></Panel></>;
  }

  const badge = engagementBadge(e);
  const lock = lockState(e);
  const { done, total, pct } = progress(e);
  const f = e.financials;
  const c = e.consultant;

  return (
    <>
      {back}
      <PageHead title={projectTitle(e)}>
        <NewEngagementDialog basedOn={e} />
        <Link href={`/client/mediator?e=${e.id}`} className={buttonVariants({ variant: "outline" })}><TriangleAlert />Report an issue</Link>
        {c && <Link href={`/client/messages?e=${e.id}`} className={buttonVariants()}><MessageSquare />Message consultant</Link>}
      </PageHead>

      {lock && (
        <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-accent-line bg-accent p-5">
          <IconTile icon={lock === "matching" ? Users : Lock} tone={lock === "matching" ? "ink" : "amber"} />
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="text-[15.5px]">{lock === "matching" ? "Matching in progress" : "Activation required"}</h2>
            <p className="text-[12.5px] text-muted-foreground">
              {lock === "matching"
                ? e.reassign_requested ? "You asked for a different consultant. Our team is finding you a new match." : "We're selecting the right expert for your scope. Milestones and payment open once they're assigned."
                : "Complete your activation payment to secure your consultant and unlock milestones."}
            </p>
          </div>
          {lock === "payment" && <PaymentDialog engagement={e} label="Activate project" size="lg" />}
        </section>
      )}

      <div className="grid gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[22px]">
          <Panel>
            <div className="mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <Pill tone={badge.tone}>{badge.label}</Pill>
              <Pill tone={paymentBadge(e.payment_status).tone}>{paymentBadge(e.payment_status).label}</Pill>
              <CopyId id={e.id} />
            </div>
            {e.description && <p className="mb-4 max-w-[80ch] text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{e.description}</p>}
            {e.task && <div className="mb-4 rounded-[10px] border bg-background p-3"><Field label="Key objective">{e.task}</Field></div>}
            <div className="mb-5 flex flex-wrap gap-1.5">{e.scope.map(s => <Tag key={s}>{s}</Tag>)}</div>
            <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field label="Start date">{formatDate(e.start_date)}</Field>
              <Field label="End date">{e.end_date ? formatDate(e.end_date) : "Continuous"}</Field>
              <Field label="Stage">{e.stage}</Field>
              <Field label="Milestones">{lock ? "Locked" : total ? `${done} of ${total}` : "None yet"}</Field>
            </div>
            {!lock && total > 0 && <Progress value={pct} label="Milestones completed" />}
          </Panel>

          <Panel title="Milestones">
            {lock ? <Empty icon={Lock} title="Locked for now">Your roadmap opens when the project is activated.</Empty>
              : total ? <Timeline milestones={e.milestones} />
              : <Empty icon={ListChecks} title="No milestones yet">Your consultant will add the project roadmap here.</Empty>}
          </Panel>

          <Panel title="Quotes" link={{ href: "/client/quotes", label: "View all" }} className="flex-1">
            {e.quotes?.length
              ? <div className="divide-y divide-border/60">{e.quotes.map(q => <QuoteRow key={q.id} quote={q} />)}</div>
              : <Empty icon={DollarSign} title="No quote yet">We&apos;re preparing the pricing and scope for this project.</Empty>}
          </Panel>
        </div>

        <div className="grid min-w-0 gap-[22px] md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2 xl:flex xl:flex-col xl:[&>*:last-child]:flex-1">
          <Panel title="Your Consultant">
            {c ? (
              <>
                <div className="flex items-center gap-3">
                  <Avatar name={c.full_name} />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold">{c.full_name}</div>
                    <div className="flex items-center gap-1 text-[11.5px] text-muted-foreground">
                      {c.years_experience || 0} yrs experience · <Star className="size-3 fill-amber-400 text-amber-400" aria-label="Rating" />{(c.rating || 0).toFixed(1)}
                    </div>
                  </div>
                </div>
                {c.bio && <p className="mt-3 text-[12.5px] text-muted-foreground">{c.bio}</p>}
                {c.domain_expertise?.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{c.domain_expertise.map(d => <Tag key={d}>{d}</Tag>)}</div>}
                {c.linkedin_url && (
                  <a href={c.linkedin_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-primary-hover hover:underline">
                    LinkedIn<ExternalLink className="size-3" />
                  </a>
                )}
                {e.status !== "completed" && e.status !== "cancelled" && <div className="mt-4 border-t pt-3"><ReassignDialog engagement={e} /></div>}
              </>
            ) : <p className="text-[12.5px] text-muted-foreground">Consultant assignment is in progress.</p>}
          </Panel>

          <Panel title="Payment">
            <div className="mb-3 grid grid-cols-2 gap-3">
              <Field label="Total">{money(f.total_price)}</Field>
              <Field label="Remaining">{money(f.remaining_amount)}</Field>
            </div>
            <Progress label="Amount paid" value={f.total_price ? Math.round((f.paid_amount / f.total_price) * 100) : 0} />
            {e.payment_status === "partially_paid" && <div className="mt-3"><PaymentDialog engagement={e} label="Pay balance" /></div>}
          </Panel>

          {(profile.project_summary || e.domain || profile.domain_tags?.length > 0) && (
            <Panel title="Project Context">
              <div className="mb-3 flex flex-wrap gap-1.5">{(e.domain ? [e.domain] : profile.domain_tags ?? []).map(t => <Tag key={t}>{t}</Tag>)}</div>
              {profile.project_summary && <p className="line-clamp-6 text-[12.5px] text-muted-foreground">{profile.project_summary}</p>}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
