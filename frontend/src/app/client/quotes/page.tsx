"use client";

import { useEffect } from "react";
import Link from "next/link";
import { DollarSign, FileText } from "lucide-react";
import { usePortalData } from "@/portals/client/components/PortalProvider";
import AiText from "@/components/AiText";
import QuoteActions from "@/portals/client/components/QuoteActions";
import { Empty, Field, PageHead, Panel, Pill, Progress, Tag } from "@/portals/client/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { fileUrl } from "@/portals/client/lib/api";
import { formatDate, money } from "@/lib/format";
import { projectTitle, quoteBadge } from "@/portals/client/lib/portal";
import type { Quote } from "@/portals/client/lib/types";

function QuoteCard({ quote: q }: { quote: Quote }) {
  const badge = quoteBadge(q.status);
  const pdf = q.signed_pdf_url || q.generated_pdf_url;
  const actionable = q.status === "sent_to_client" || q.status === "negotiating";
  return (
    <article id={q.id} className="scroll-mt-20 rounded-2xl border bg-card target:border-primary">
      <div className="flex flex-wrap items-start justify-between gap-4 p-5">
        <div className="min-w-0 flex-1 basis-60">
          <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
            <Pill tone={badge.tone}>{badge.label}</Pill>
            <span className="text-[11.5px] text-muted-foreground">Created {formatDate(q.created_at)}</span>
          </div>
          <h2 className="text-[15.5px]">{projectTitle(q)}</h2>
          {q.scope.length > 0 && <div className="mt-2.5 flex flex-wrap gap-1.5">{q.scope.map(s => <Tag key={s}>{s}</Tag>)}</div>}
        </div>
        <div className="sm:text-right">
          <div className="text-[11.5px] font-semibold text-muted-foreground">Final price</div>
          <div className="text-[25px] leading-tight font-extrabold tracking-[-.5px]">{money(q.final_price)}</div>
        </div>
      </div>

      <div className="border-t p-5">
        <h3 className="mb-3.5 text-[13.5px]">AI pricing analysis</h3>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Field label="Recommended">{money(q.ai_recommended_price)}</Field>
          <Field label="Price range">{money(q.ai_price_range_low)} – {money(q.ai_price_range_high)}</Field>
          <Field label="Est. duration">{q.ai_estimated_weeks ? `${q.ai_estimated_weeks} weeks` : ""}</Field>
          <Field label="Project stage">{q.stage}</Field>
          <div className="col-span-2 lg:col-span-1">
            <div className="mb-1 text-[11.5px] font-semibold text-muted-foreground">Confidence</div>
            <Progress value={Math.round(q.ai_confidence_score * 100)} label="AI confidence" />
          </div>
        </div>
        {q.ai_rationale && <p className="mt-4 max-w-[80ch] text-[13px] leading-relaxed text-muted-foreground">{q.ai_rationale}</p>}
      </div>

      {q.ai_scope_of_work && (
        <div className="border-t p-5">
          <h3 className="mb-2 text-[13.5px]">Scope of work</h3>
          <p className="max-w-[80ch] text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{q.ai_scope_of_work}</p>
        </div>
      )}

      {(q.client_amendments || q.ai_review_notes) && (
        <div className="grid gap-4 border-t p-5 md:grid-cols-2">
          {q.client_amendments && <div><h3 className="mb-1 text-[13.5px]">Your last request</h3><p className="text-[13px] text-muted-foreground">{q.client_amendments}</p></div>}
          {q.ai_review_notes && <div><h3 className="mb-1 text-[13.5px]">AI Mediator review</h3><p className="text-[13px] text-muted-foreground"><AiText text={q.ai_review_notes} /></p></div>}
        </div>
      )}

      {(pdf || actionable) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-t p-5">
          <div className="min-w-0 flex-1 basis-72"><QuoteActions quote={q} /></div>
          {pdf && <a href={fileUrl(pdf)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><FileText />{q.signed_pdf_url ? "View signed quote" : "Review document"}</a>}
        </div>
      )}
    </article>
  );
}

export default function QuotesPage() {
  const { quotes } = usePortalData();

  // Quotes render after data loads, so the browser misses the hash on a direct visit
  useEffect(() => {
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <>
      <PageHead title="Quotes" sub="Pricing and scope for the work you've requested.">
        <Link href="/client/profile" className={buttonVariants({ variant: "outline" })}>View project submission</Link>
      </PageHead>
      {quotes.length
        ? quotes.map(q => <QuoteCard key={q.id} quote={q} />)
        : <Panel><Empty icon={DollarSign} title="No quotes yet">Your quote will appear here once your engagement is processed.</Empty></Panel>}
    </>
  );
}
