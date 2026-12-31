"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText, ReceiptText } from "lucide-react";
import { usePortalData } from "@/portals/consultant/components/PortalProvider";
import QuoteDialog from "@/portals/consultant/components/QuoteDialog";
import PendingReviews from "@/portals/consultant/components/ReviewDialogs";
import { Empty, IconTile, PageHead, Panel, Pill, SuccessNote } from "@/portals/consultant/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { fileUrl } from "@/portals/consultant/lib/api";
import { formatDate, money, weeks } from "@/lib/format";
import { needsAmendmentReview, needsQuote, projectTitle, quoteBadge } from "@/portals/consultant/lib/portal";
import type { Engagement } from "@/portals/consultant/lib/types";

function QuoteCard({ engagement: e, onSent }: { engagement: Engagement; onSent: () => void }) {
  const q = e.latest_quote;
  const badge = q ? quoteBadge(q.status) : { label: "No quote yet", tone: "slate" as const };
  const pdf = q?.signed_pdf_url || q?.generated_pdf_url;
  return (
    <article id={e.id} className="scroll-mt-24 overflow-hidden rounded-[13px] border">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-[15px]">
        <IconTile icon={ReceiptText} tone={badge.tone} />
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="text-[13.5px] leading-snug"><Link href={`/consultant/engagements/${e.id}`} className="hover:text-primary-hover hover:underline">{projectTitle(e)}</Link></h3>
          <p className="text-[11.5px] text-muted-foreground">{e.name}{q && ` · ${formatDate(q.created_at)}`}{q?.generated_pdf_url && ` · ${weeks(q.timeline_weeks)}`}</p>
        </div>
        <div className="flex items-center gap-3">
          <Pill tone={badge.tone}>{badge.label}</Pill>
          {q && <span className="text-base font-extrabold">{money(q.final_price)}</span>}
        </div>
        {(pdf || needsQuote(e)) && (
          <div className="flex gap-2">
            {pdf && <a href={fileUrl(pdf)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><FileText />{q?.signed_pdf_url ? "Signed quote" : "Document"}</a>}
            {needsQuote(e) && <QuoteDialog engagementId={e.id} clientName={e.name} label={q?.status === "revision_requested" ? "Prepare new quote" : "Prepare quote"} onSent={onSent} />}
          </div>
        )}
      </div>
      {needsAmendmentReview(e) && <PendingReviews engagement={{ ...e, noc_status: "" }} className="border-t border-amber-200" />}
    </article>
  );
}

export default function QuotesPage() {
  const { engagements } = usePortalData();
  const [notice, setNotice] = useState("");
  const needsAction = (e: Engagement) => needsQuote(e) || needsAmendmentReview(e);
  const sections = [
    { title: "Needs Your Action", items: engagements.filter(needsAction) },
    { title: "With Clients", items: engagements.filter(e => !needsAction(e) && e.latest_quote && ["sent_to_client", "negotiating"].includes(e.latest_quote.status)) },
    { title: "Accepted and Archived", items: engagements.filter(e => !needsAction(e) && e.latest_quote && !["sent_to_client", "negotiating"].includes(e.latest_quote.status)) },
  ].filter(s => s.items.length);

  return (
    <>
      <PageHead title="Quotes" sub="What you've quoted, and what clients are waiting for." />
      {notice && <SuccessNote>{notice}</SuccessNote>}
      {sections.length === 0 && <Panel><Empty icon={ReceiptText} title="No quotes yet">You prepare a quote when you accept a lead.</Empty></Panel>}
      {sections.map(s => (
        <Panel key={s.title} title={s.title}>
          <div className="flex flex-col gap-3">{s.items.map(e => <QuoteCard key={e.id} engagement={e} onSent={() => setNotice(`Your quote is with ${e.name}.`)} />)}</div>
        </Panel>
      ))}
    </>
  );
}
