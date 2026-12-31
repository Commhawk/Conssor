"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, FileText, ListChecks, TriangleAlert } from "lucide-react";
import AssignDialog from "@/portals/admin/components/AssignDialog";
import { usePortalData } from "@/portals/admin/components/PortalProvider";
import { Avatar, Empty, ErrorNote, Field, PageHead, Panel, Pill, Progress, Tag } from "@/portals/admin/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { errorMessage, fileUrl, getJSON } from "@/portals/admin/lib/api";
import { formatDate, money } from "@/lib/format";
import { engagementBadge, milestoneBadge, needsConsultant, paymentBadge, projectTitle, quoteBadge, sumPaid } from "@/portals/admin/lib/portal";
import type { Engagement, EngagementDetail, Milestone } from "@/portals/admin/lib/types";
import { cn } from "@/lib/utils";

const DOT: Record<string, string> = {
  in_progress: "border-primary bg-accent",
  completed: "border-emerald-600 bg-emerald-600 text-white",
  overdue: "border-rose-600 bg-rose-100",
};

const OWNER: Record<string, string> = { consultant: "Consultant", client: "Client", both: "Client and consultant" };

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

function PartyCard({ title, name, sub, href, children }: { title: string; name: string; sub?: string; href: string; children?: React.ReactNode }) {
  return (
    <Panel title={title}>
      <div className="flex items-center gap-3">
        <Avatar name={name} />
        <div className="min-w-0">
          <Link href={href} className="block truncate text-[13.5px] font-extrabold hover:text-primary-hover hover:underline">{name}</Link>
          {sub && <div className="truncate text-[11.5px] text-muted-foreground">{sub}</div>}
        </div>
      </div>
      {children}
    </Panel>
  );
}

function Detail({ e }: { e: Engagement }) {
  const { payments, tickets, clients, consultants } = usePortalData();
  const [detail, setDetail] = useState<EngagementDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    getJSON<{ engagement: EngagementDetail }>(`/engagement/${e.id}/`)
      .then(d => { if (!stale) setDetail(d.engagement); })
      .catch(err => { if (!stale) setError(errorMessage(err)); });
    return () => { stale = true; };
  }, [e]);

  const client = clients.find(c => c.id === e.client_id);
  const consultant = consultants.find(c => c.id === e.consultant_id);
  const ticket = tickets.find(t => t.engagement_id === e.id);
  const paid = payments.filter(p => p.engagement_id === e.id);
  const brief = detail && (detail.description || detail.client.project_summary);
  const quote = detail?.quotes[0];
  const pdf = quote?.signed_pdf_url || quote?.generated_pdf_url;
  const pct = e.milestones_total ? Math.round((e.milestones_done / e.milestones_total) * 100) : 0;

  return (
    <>
      <PageHead title={projectTitle(e)} sub={e.client_name}>
        {ticket && <Link href={`/admin/disputes?t=${ticket.id}`} className={buttonVariants({ variant: "outline" })}><TriangleAlert />{ticket.status === "resolved" ? "Past dispute" : "Open dispute"}</Link>}
        {needsConsultant(e) && <AssignDialog engagement={e} />}
      </PageHead>

      {error && <ErrorNote>{error}</ErrorNote>}
      {e.reassign_requested && !e.consultant_id && (
        <p className="rounded-lg bg-amber-100 px-3 py-2 text-[12.5px] text-amber-700"><strong>The client asked for a different consultant.</strong> {e.reassign_reason || "No reason given."}</p>
      )}

      <div className="grid grid-cols-1 gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[22px]">
          <Panel>
            <div className="mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <Pill tone={engagementBadge(e.status).tone}>{engagementBadge(e.status).label}</Pill>
              <Pill tone={paymentBadge(e.payment_status).tone}>{paymentBadge(e.payment_status).label}</Pill>
              <span className="text-[11.5px] font-semibold text-muted-foreground">ID {e.id.slice(0, 8).toUpperCase()}</span>
            </div>
            {brief && <p className="mb-4 max-w-[80ch] text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{brief}</p>}
            {detail?.task && <div className="mb-4 rounded-[10px] border bg-background p-3"><Field label="Key objective">{detail.task}</Field></div>}
            <div className="mb-5 flex flex-wrap gap-1.5">{e.scope.map(s => <Tag key={s}>{s}</Tag>)}</div>
            <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field label="Start date">{formatDate(e.start_date)}</Field>
              <Field label="End date">{detail && (detail.end_date ? formatDate(detail.end_date) : "Continuous")}</Field>
              <Field label="Stage">{e.stage}</Field>
              <Field label="Milestones">{e.milestones_total ? `${e.milestones_done} of ${e.milestones_total}` : "None yet"}</Field>
            </div>
            {e.milestones_total > 0 && <Progress value={pct} label="Milestones completed" />}
          </Panel>
          <Panel title="Milestones" className="flex-1">
            {!detail ? <div className={cn("h-32 rounded-lg bg-muted", !error && "animate-pulse")} />
              : detail.milestones.length ? <Timeline milestones={detail.milestones} />
              : <Empty icon={ListChecks} title="No milestones yet">The project roadmap will appear here.</Empty>}
          </Panel>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-[22px] md:grid-cols-2 xl:flex xl:flex-col xl:[&>*:last-child]:flex-1">
          <PartyCard title="Client" name={e.client_name} sub={client?.email} href={`/admin/clients?show=${e.client_id}`} />
          {e.consultant_id ? (
            <PartyCard title="Consultant" name={e.consultant_name} sub={consultant?.email} href={`/admin/consultants?show=${e.consultant_id}`}>
              {e.acceptance === "pending" && <p className="mt-3 text-[12.5px] text-amber-700">Hasn&apos;t accepted this project yet.</p>}
            </PartyCard>
          ) : <Panel title="Consultant"><p className="text-[12.5px] text-muted-foreground">Nobody is assigned.</p></Panel>}

          <Panel title="Quote">
            {quote ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xl font-extrabold">{money(quote.final_price)}</span>
                <Pill tone={quoteBadge(quote.status).tone}>{quoteBadge(quote.status).label}</Pill>
              </div>
            ) : <p className="text-[12.5px] text-muted-foreground">{detail ? "No quote yet." : "Loading…"}</p>}
            {(pdf || detail?.noc_document_url) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {pdf && <a href={fileUrl(pdf)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><FileText />{quote?.signed_pdf_url ? "Signed quote" : "Quote"}</a>}
                {detail?.noc_document_url && <a href={fileUrl(detail.noc_document_url)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><FileText />NOC certificate</a>}
              </div>
            )}
          </Panel>

          <Panel title="Payments" link={{ href: "/admin/payments", label: "View all" }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Client has paid">{money(sumPaid(paid, "amount"))}</Field>
              <Field label="Platform fee">{money(sumPaid(paid, "fee"))}</Field>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

export default function EngagementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { engagements } = usePortalData();
  const e = engagements.find(x => x.id === id);

  return (
    <>
      <Link href="/admin/engagements" className="flex w-fit items-center gap-1.5 text-[12.5px] font-bold text-primary-hover hover:underline">
        <ArrowLeft className="size-3.5" />All engagements
      </Link>
      {e ? <Detail key={e.id} e={e} /> : <Panel><Empty icon={TriangleAlert} title="Engagement not found">The link may be incorrect.</Empty></Panel>}
    </>
  );
}
