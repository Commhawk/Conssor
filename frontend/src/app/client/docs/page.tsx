"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleCheck, Download, FileText, ShieldCheck, Upload } from "lucide-react";
import { usePortalData } from "@/portals/client/components/PortalProvider";
import { Empty, Field, IconTile, PageHead, Panel, Pill } from "@/portals/client/components/portal-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { fileUrl } from "@/portals/client/lib/api";
import { formatDate, money } from "@/lib/format";
import { buildDocuments, quoteWeeks, type PortalDocument } from "@/portals/client/lib/portal";
import { cn } from "@/lib/utils";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[13.5px]">{title}</h3>
      <div className="max-w-[75ch] text-[13px] leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function ScopeOfWork({ doc: { engagement: e, quote }, organization }: { doc: PortalDocument; organization: string }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <Field label="Client organization">{organization}</Field>
        <Field label="Start date">{formatDate(e.start_date)}</Field>
        <Field label="Est. duration">{quote && quoteWeeks(quote) ? `${quoteWeeks(quote)} weeks` : ""}</Field>
        <Field label="Engagement value">{quote ? money(quote.final_price) : ""}</Field>
      </div>
      <Section title="1. Engagement objective">
        <p className="whitespace-pre-wrap">{e.description || `Strategic investigative advisory and technical consulting services for ${organization}.`}</p>
        {e.task && <div className="mt-3 rounded-[10px] border bg-background p-3"><Field label="Key objective">{e.task}</Field></div>}
      </Section>
      <Section title="2. Detailed scope of work">
        <p className="whitespace-pre-wrap">{quote?.ai_scope_of_work || "Scope analysis is in progress. Please check back shortly."}</p>
      </Section>
      {e.scope.length > 0 && (
        <Section title="3. Services">
          <ul className="grid gap-2.5 md:grid-cols-2">
            {e.scope.map(item => (
              <li key={item} className="flex items-start gap-2.5 rounded-[10px] border bg-background p-3">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" />{item}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function Documents() {
  const { profile, engagements } = usePortalData();
  const selectedId = useSearchParams().get("d");
  const documents = buildDocuments(engagements);
  const selected = documents.find(d => d.id === selectedId) ?? documents[0];

  if (!selected) {
    return (
      <>
        <PageHead title="Documents" sub="Scopes of work and agreements for your projects." />
        <Panel><Empty icon={FileText} title="No documents yet">Your scope of work appears here once you start an engagement.</Empty></Panel>
      </>
    );
  }

  return (
    <>
      <PageHead title="Documents" sub="Scopes of work and agreements for your projects.">
        <Button onClick={() => window.print()}><Download />Download PDF</Button>
      </PageHead>

      <div className="grid gap-[22px] xl:grid-cols-[320px_minmax(0,1fr)] print:block">
        <Panel title="All Documents" className="print:hidden">
          <div className="-mx-2 flex flex-col gap-0.5">
            {documents.map(d => (
              <Link key={d.id} href={`/client/docs?d=${d.id}`} scroll={false} aria-current={d.id === selected.id ? "true" : undefined}
                className={cn("flex items-center gap-3 rounded-[10px] p-2 hover:bg-muted", d.id === selected.id && "bg-accent hover:bg-accent")}>
                <IconTile icon={FileText} tone="ink" size="sm" />
                <span className="min-w-0">
                  <span title={d.title} className="block truncate text-[12.8px] font-bold">{d.title}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{d.meta}</span>
                </span>
              </Link>
            ))}
          </div>
        </Panel>

        <Panel className="print:border-0 print:p-0">
          <div className="mb-5 border-b pb-4">
            <div className="mb-1 hidden text-[11.5px] font-extrabold text-primary-hover print:block">CONSSOR</div>
            <h2 className="text-[15.5px] print:text-lg">{selected.title}</h2>
          </div>
          <div className="flex flex-col gap-6">
            <ScopeOfWork doc={selected} organization={profile.organization_name} />
            {selected.files.length > 0 && (
              <div className="print:hidden">
                <h3 className="mb-2 text-[13.5px]">Files</h3>
                <div className="flex flex-wrap gap-2">
                  {selected.files.map(f => <a key={f.path} href={fileUrl(f.path)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><FileText />{f.label}</a>)}
                </div>
              </div>
            )}
          </div>
        </Panel>
      </div>

      <Panel title="Compliance & Legal" className="print:hidden">
        <div className="grid gap-3 md:grid-cols-2">
          {[
            { icon: Upload, title: "Upload your NDA", text: "Send us your standard NDA for our legal team to review and counter-sign." },
            { icon: ShieldCheck, title: "Apply for the Conssor NDA", text: "Request our standard advisory NDA. This is the fastest way to get started." },
          ].map(({ icon, title, text }) => (
            <div key={title} className="flex items-start gap-3 rounded-[13px] border px-4 py-[15px]">
              <IconTile icon={icon} tone="slate" />
              <div className="min-w-0 flex-1">
                <h3 className="text-[13.5px]">{title}</h3>
                <p className="text-[12px] text-muted-foreground">{text}</p>
              </div>
              <Pill tone="slate">Coming soon</Pill>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

export default function DocsPage() {
  return <Suspense><Documents /></Suspense>;
}
