"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import Modal from "@/components/Modal";
import { usePortal } from "@/portals/consultant/components/PortalProvider";
import { ErrorNote, FormField, areaClass, fieldClass } from "@/portals/consultant/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/consultant/lib/api";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Pricing {
  quote_id: string;
  project_name: string;
  ai_recommended_price: number;
  ai_price_range_low: number | null;
  ai_price_range_high: number | null;
  ai_rationale: string | null;
  ai_estimated_weeks: number | null;
}

/** Prices the project with AI, then sends the finished quote to the client. For a lead, sending also accepts it. */
export default function QuoteDialog({ engagementId, clientName, isLead, label, onSent }: {
  engagementId: string;
  clientName: string;
  isLead?: boolean;
  label: string;
  onSent?: () => void;
}) {
  const { refresh } = usePortal();
  const [open, setOpen] = useState(false);
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [form, setForm] = useState({ mvp: "", timeline: "", pointers: "", tncs: "" });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (name: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [name]: e.target.value }));

  const loadPrice = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await postJSON<Pricing>("/quotes/ai_price/", { engagement_id: engagementId });
      setPricing(result);
      setForm(prev => ({ ...prev, timeline: prev.timeline || String(result.ai_estimated_weeks ?? "") }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const change = (next: boolean) => {
    if (busy) return;
    setOpen(next);
    // Each pricing run saves a draft quote, so reopening keeps the one we have
    if (next && !pricing && !loading) loadPrice();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pricing) return;
    setBusy(true);
    setError("");
    try {
      if (isLead) await postJSON("/consultant/leads/respond/", { engagement_id: engagementId, action: "accept" });
      await postJSON(`/quotes/${pricing.quote_id}/finalize/`, { ...form, timeline: Number(form.timeline) });
      setOpen(false);
      setPricing(null);
      onSent?.();
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={change} wide title="Prepare quote" description={`For ${clientName}: CONSSOR AI sets the price; you add the plan and terms.`} trigger={<Button>{label}</Button>}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="rounded-xl border border-accent-line bg-accent p-4" aria-live="polite">
          <div className="text-[11.5px] font-semibold text-muted-foreground">AI price{pricing?.project_name && ` for ${pricing.project_name}`}</div>
          {loading ? <p className="mt-1 animate-pulse text-[13px]">Pricing this project…</p> : pricing ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-[25px] font-extrabold tracking-[-.5px]">{money(pricing.ai_recommended_price)}</span>
                {pricing.ai_price_range_low !== null && pricing.ai_price_range_high !== null && (
                  <span className="text-[12px] text-muted-foreground">Range {money(pricing.ai_price_range_low)} – {money(pricing.ai_price_range_high)}</span>
                )}
              </div>
              {pricing.ai_rationale && <p className="mt-1.5 text-[12.5px] text-muted-foreground">{pricing.ai_rationale}</p>}
            </>
          ) : <Button type="button" size="sm" variant="outline" className="mt-2" onClick={loadPrice}>Try pricing again</Button>}
        </div>
        <FormField label="Timeline" hint="in weeks"><input type="number" min={1} step={1} required value={form.timeline} onChange={set("timeline")} className={cn(fieldClass, "max-w-40")} /></FormField>
        <FormField label="What you'll deliver first"><textarea required value={form.mvp} onChange={set("mvp")} className={cn(areaClass, "h-20")} placeholder="The first version or phase of the work" /></FormField>
        <FormField label="Deliverables"><textarea value={form.pointers} onChange={set("pointers")} className={cn(areaClass, "h-20")} placeholder="Key points and outputs the client will receive" /></FormField>
        <FormField label="Terms and conditions"><textarea value={form.tncs} onChange={set("tncs")} className={cn(areaClass, "h-20")} /></FormField>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="lg" disabled={busy} onClick={() => change(false)}>Cancel</Button>
          <Button type="submit" size="lg" disabled={busy || loading || !pricing}><Send />{busy ? "Sending…" : isLead ? "Accept and send quote" : "Send to client"}</Button>
        </div>
      </form>
    </Modal>
  );
}
