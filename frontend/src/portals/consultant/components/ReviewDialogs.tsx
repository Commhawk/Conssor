"use client";

import { useState } from "react";
import Link from "next/link";
import Modal from "@/components/Modal";
import { usePortal } from "@/portals/consultant/components/PortalProvider";
import { ErrorNote, FormField, areaClass, fieldClass } from "@/portals/consultant/components/portal-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage, needsSignature, postJSON } from "@/portals/consultant/lib/api";
import { money, weeks } from "@/lib/format";
import { needsAmendmentReview, needsNocReview } from "@/portals/consultant/lib/portal";
import type { Engagement, Quote } from "@/portals/consultant/lib/types";
import { cn } from "@/lib/utils";

function Quoted({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[11.5px] font-semibold text-muted-foreground">{label}</div>
      <p className="text-[13px] whitespace-pre-wrap">{children}</p>
    </div>
  );
}

/** Runs a review decision, then closes the dialog and reloads. */
function useDecision(onDone?: () => void) {
  const { refresh } = usePortal();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unsigned, setUnsigned] = useState(false);

  const decide = async (path: string, body: object) => {
    setBusy(true);
    setError("");
    setUnsigned(false);
    try {
      await postJSON(path, body);
      setOpen(false);
      onDone?.();
      await refresh();
    } catch (err) {
      if (needsSignature(err)) setUnsigned(true);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const change = (next: boolean) => {
    if (busy) return;
    setError("");
    setUnsigned(false);
    setOpen(next);
  };

  return { open, change, busy, error, unsigned, decide };
}

/** The client asked for a change to the quote. Accepting sends the edited quote back to them. */
function AmendmentDialog({ quote: q, clientName, onDone }: { quote: Quote; clientName: string; onDone?: () => void }) {
  const { open, change, busy, error, decide } = useDecision(onDone);
  const [form, setForm] = useState({
    final_price: String(q.pending_suggested_price ?? q.final_price),
    timeline_weeks: String(q.pending_suggested_timeline_weeks ?? q.timeline_weeks),
    pointers: q.pending_suggested_pointers ?? q.pointers ?? "",
    terms_and_conditions: q.terms_and_conditions ?? "",
  });
  const set = (name: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [name]: e.target.value }));
  const path = `/quotes/${q.id}/resolve_amendment/`;

  return (
    <Modal open={open} onOpenChange={change} wide title="Review quote change" description={`Requested by ${clientName}`} trigger={<Button size="sm">Review change</Button>}>
      <form className="flex flex-col gap-4" onSubmit={e => {
        e.preventDefault();
        decide(path, { ...form, approved: true, final_price: Number(form.final_price), timeline_weeks: Number(form.timeline_weeks) });
      }}>
        <div className="flex flex-col gap-3 rounded-xl border bg-background p-4">
          <Quoted label="Current quote">{money(q.final_price)} over {weeks(q.timeline_weeks)}</Quoted>
          <Quoted label="What the client asked for">{q.pending_amendment_text}</Quoted>
          {q.pending_amendment_explanation && <Quoted label="AI Mediator's suggestion">{q.pending_amendment_explanation}</Quoted>}
        </div>
        <p className="text-[12.5px] text-muted-foreground">The fields below start from the suggestion. Adjust anything before you send it.</p>
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Price" hint="in USD"><input type="number" min={1} step="any" required value={form.final_price} onChange={set("final_price")} className={fieldClass} /></FormField>
          <FormField label="Timeline" hint="in weeks"><input type="number" min={1} step={1} required value={form.timeline_weeks} onChange={set("timeline_weeks")} className={fieldClass} /></FormField>
        </div>
        <FormField label="Deliverables"><textarea value={form.pointers} onChange={set("pointers")} className={cn(areaClass, "h-20")} /></FormField>
        <FormField label="Terms and conditions"><textarea value={form.terms_and_conditions} onChange={set("terms_and_conditions")} className={cn(areaClass, "h-20")} /></FormField>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="lg" disabled={busy} onClick={() => decide(path, { approved: false })}>Keep quote as it is</Button>
          <Button type="submit" size="lg" disabled={busy}>{busy ? "Sending…" : "Send updated quote"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function NocDialog({ engagement: e, onDone }: { engagement: Engagement; onDone?: () => void }) {
  const { open, change, busy, error, unsigned, decide } = useDecision(onDone);
  const [clauses, setClauses] = useState(e.noc_ai_suggestion || e.noc_pending_clauses || "");
  const [notes, setNotes] = useState("");
  const path = `/engagements/${e.id}/noc/consultant_review/`;

  return (
    <Modal open={open} onOpenChange={change} wide title="Review Non-Objection Certificate" description={`Requested by ${e.name}`} trigger={<Button size="sm">Review request</Button>}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 rounded-xl border bg-background p-4">
          {e.noc_clauses && <Quoted label="Last signed clauses">{e.noc_clauses}</Quoted>}
          <Quoted label="Clauses the client asked for">{e.noc_pending_clauses}</Quoted>
          {e.noc_ai_suggestion && <Quoted label="AI Mediator's suggestion">{e.noc_ai_suggestion}</Quoted>}
        </div>
        <FormField label="Final clauses" hint="as they'll appear on the certificate"><textarea value={clauses} onChange={ev => setClauses(ev.target.value)} className={cn(areaClass, "h-32")} /></FormField>
        <FormField label="Note to the client" hint="(optional)"><textarea value={notes} onChange={ev => setNotes(ev.target.value)} className={cn(areaClass, "h-16")} placeholder="If you ask for changes, say what should be different" /></FormField>
        {unsigned && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-100 px-3 py-2 text-[12.5px] font-semibold text-amber-700">
            <span className="flex-1 basis-48">Upload your signature first, then come back to sign.</span>
            <Link href="/consultant/profile#signature" className={buttonVariants({ variant: "outline", size: "sm" })}>Add signature</Link>
          </div>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="lg" disabled={busy} onClick={() => decide(path, { approved: false, notes })}>Ask for changes</Button>
          <Button size="lg" disabled={busy || !clauses.trim()} onClick={() => decide(path, { approved: true, notes, final_clauses: clauses })}>{busy ? "Saving…" : "Approve and sign"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Client requests waiting for this consultant's decision. Renders nothing when there are none. */
export default function PendingReviews({ engagement: e, onDone, className }: { engagement: Engagement; onDone?: () => void; className?: string }) {
  const row = cn("flex flex-wrap items-center justify-between gap-3 bg-amber-50 px-4 py-3 text-[12.5px] font-semibold text-amber-800", className);
  return (
    <>
      {needsAmendmentReview(e) && (
        <div className={row}>{e.name} asked for a change to the quote.<AmendmentDialog key={e.latest_quote!.pending_amendment_text} quote={e.latest_quote!} clientName={e.name} onDone={onDone} /></div>
      )}
      {needsNocReview(e) && (
        <div className={row}>{e.name} requested a Non-Objection Certificate.<NocDialog key={e.noc_pending_clauses} engagement={e} onDone={onDone} /></div>
      )}
    </>
  );
}
