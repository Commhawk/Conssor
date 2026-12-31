"use client";

import { Suspense, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, money } from "@/lib/format";
import { readDb } from "@/lib/mock/api";
import type { Db } from "@/lib/mock/seed";

interface Doc { title: string; rows: [label: string, value: string][]; sections: [heading: string, text: string | null][]; signatures: { name: string; image: string | null }[] }

/** Builds the document a stored file path stands for, e.g. /media/quotes/signed_quote_<id>.pdf. */
function buildDoc(db: Db, path: string): Doc | null {
  const [, folder, file] = path.match(/^\/media\/([^/]+)\/(.+)\.\w+$/) ?? [];

  if (folder === "quotes") {
    const signed = file.startsWith("signed_");
    const id = file.replace(/^(signed_)?quote_/, "");
    const e = db.engagements.find(x => x.quotes.some(q => q.id === id));
    const q = e?.quotes.find(x => x.id === id);
    const client = db.clients.find(c => c.id === e?.client_id);
    if (!e || !q || !client) return null;
    const consultant = db.consultants.find(c => c.id === e.consultant_id);
    return {
      title: signed ? "Signed Quote" : "Quote",
      rows: [
        ["Project", q.project_name], ["Client", client.organization_name], ["Consultant", consultant?.full_name ?? "Not assigned"], ["Date", formatDate(q.created_at)],
        ["Total price", money(q.final_price)], ["Timeline", `${q.timeline_weeks} weeks`],
      ],
      sections: [["Scope of work", q.ai_scope_of_work], ["Delivered first", q.mvp_description], ["Deliverables", q.pointers], ["Terms and conditions", q.terms_and_conditions]],
      signatures: signed ? [{ name: client.contact_name, image: client.signature_image }] : [],
    };
  }

  if (folder === "noc") {
    const e = db.engagements.find(x => x.id === file.replace(/^noc_/, ""));
    const client = db.clients.find(c => c.id === e?.client_id);
    if (!e || !client) return null;
    const consultant = db.consultants.find(c => c.id === e.consultant_id);
    return {
      title: "Non-Objection Certificate",
      rows: [["Project", e.title], ["Client", client.organization_name], ["Consultant", consultant?.full_name ?? "Not assigned"]],
      sections: [["Agreed clauses", e.noc_clauses]],
      signatures: [{ name: client.contact_name, image: client.signature_image }, ...(consultant ? [{ name: consultant.full_name, image: consultant.signature_image }] : [])],
    };
  }

  const person = db.consultants.find(c => (folder === "resumes" ? c.id === file : c.kyc_documents.some(k => k.id === file)));
  if (!person) return null;
  if (folder === "resumes") {
    return {
      title: "Resume",
      rows: [["Name", person.full_name], ["Experience", `${person.years_experience ?? 0} years`]],
      sections: [["Profile", person.bio], ["Expertise", person.domain_expertise.join(", ")]],
      signatures: [],
    };
  }
  const doc = person.kyc_documents.find(k => k.id === file)!;
  return {
    title: "Sample Document",
    rows: [["Consultant", person.full_name], ["Type", doc.type.replace(/_/g, " ")], ["Submitted", formatDate(doc.submitted_at)]],
    sections: [["About this file", "This stands in for an uploaded document. The demo does not store real identity papers."]],
    signatures: [],
  };
}

const noSubscription = () => () => {};

function DocumentPage() {
  const path = useSearchParams().get("f") ?? "";
  // The data lives in the browser, so there is nothing to draw on the server
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  if (!ready) return null;
  const doc = buildDoc(readDb(), path);

  return (
    <main className="mx-auto my-8 w-full max-w-3xl border bg-white p-8 sm:p-14 print:my-0 print:border-0">
      <header className="mb-8 flex items-center justify-between gap-4 border-b pb-6">
        <Image src="/assets/logo-combined-ink.png" alt="CONSSOR" width={800} height={205} className="h-7 w-auto" />
        <Button variant="outline" className="print:hidden" onClick={() => window.print()}><Printer />Print</Button>
      </header>
      {doc ? (
        <>
          <h1 className="mb-1 text-3xl">{doc.title}</h1>
          <p className="mb-8 text-xs text-muted-foreground">Demo document. Not valid for any real use.</p>
          <dl className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {doc.rows.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold first-letter:uppercase">{value}</dd></div>)}
          </dl>
          {doc.sections.filter(([, text]) => text).map(([heading, text]) => (
            <section key={heading} className="mb-6"><h2 className="mb-1.5 text-lg">{heading}</h2><p className="leading-relaxed whitespace-pre-wrap text-muted-foreground">{text}</p></section>
          ))}
          {doc.signatures.length > 0 && (
            <div className="mt-12 flex flex-wrap gap-12">
              {doc.signatures.map(s => (
                <div key={s.name} className="w-56">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a data URL kept in the browser */}
                  {s.image ? <img src={s.image} alt={`Signature of ${s.name}`} className="h-16 max-w-full object-contain object-left" /> : <div className="h-16" />}
                  <div className="border-t pt-1.5 text-xs text-muted-foreground">{s.name}</div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : <p>This document isn&apos;t in the demo data. It may have been removed when the demo was reset.</p>}
    </main>
  );
}

export default function Page() {
  return <Suspense><DocumentPage /></Suspense>;
}
