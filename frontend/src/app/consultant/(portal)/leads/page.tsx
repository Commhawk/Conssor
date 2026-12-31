"use client";

import { useState } from "react";
import { BriefcaseBusiness, Send, UserPlus, Zap } from "lucide-react";
import { usePortal, usePortalData } from "@/portals/consultant/components/PortalProvider";
import QuoteDialog from "@/portals/consultant/components/QuoteDialog";
import { Empty, ErrorNote, Field, FormField, IconTile, PageHead, Panel, Pill, SuccessNote, Tabs, Tag, areaClass, fieldClass } from "@/portals/consultant/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/consultant/lib/api";
import { formatDate, money } from "@/lib/format";
import { projectTitle, referralBadge } from "@/portals/consultant/lib/portal";
import type { Lead } from "@/portals/consultant/lib/types";
import { cn } from "@/lib/utils";

function LeadCard({ lead: l, onDone }: { lead: Lead; onDone: (message: string) => void }) {
  const { refresh } = usePortal();
  const [mode, setMode] = useState<"negotiate" | "decline" | null>(null);
  const [price, setPrice] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError("");
    try {
      onDone(await action());
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const decline = () => run(async () => {
    await postJSON("/consultant/leads/respond/", { engagement_id: l.id, action: "decline" });
    return `You declined the project for ${l.client_name}.`;
  });

  const negotiate = () => run(async () => {
    const res = await postJSON<{ settled_price: number; note?: string }>("/consultant/leads/negotiate/", { engagement_id: l.id, counter_price: Number(price), reason: reason.trim() });
    return `The AI Mediator settled the fee for ${l.client_name} at ${money(res.settled_price)}, and the project is now yours. ${res.note ?? ""}`;
  });

  return (
    <article id={l.id} className="scroll-mt-24 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start gap-3">
        <IconTile icon={BriefcaseBusiness} tone="ink" />
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="text-[15.5px] leading-snug">{projectTitle(l)}</h2>
          <p className="text-[12px] text-muted-foreground">{[l.client_name, l.project_name, `Matched ${formatDate(l.created_at)}`].filter(Boolean).join(" · ")}</p>
        </div>
        {l.price_info && (
          <div className="sm:text-right">
            <div className="text-[11.5px] font-semibold text-muted-foreground">AI suggested fee</div>
            <div className="text-xl font-extrabold tracking-[-.3px]">{money(l.price_info.final_price)}</div>
          </div>
        )}
      </div>

      <p className="mt-4 max-w-[85ch] text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{l.project_summary || "The client hasn't added a summary."}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_140px] sm:gap-6">
        {([["Services", l.scope], ["Industry", l.domain_tags]] as const).map(([label, items]) => (
          <div key={label} className="min-w-0">
            <div className="mb-1.5 text-[11.5px] font-semibold text-muted-foreground">{label}</div>
            <div className="flex flex-wrap gap-1.5">{items.length ? items.map(t => <Tag key={t}>{t}</Tag>) : "—"}</div>
          </div>
        ))}
        <Field label="Project stage">{l.stage}</Field>
      </div>

      <div className="mt-4 border-t pt-4">
        {mode === null && (
          <div className="flex flex-wrap gap-2">
            <QuoteDialog engagementId={l.id} clientName={l.client_name} isLead label="Accept and prepare quote" onSent={() => onDone(`Project accepted. Your quote is with ${l.client_name}.`)} />
            {l.price_info && <Button variant="outline" onClick={() => setMode("negotiate")}>Ask for a different fee</Button>}
            <Button variant="outline" className="text-rose-700 hover:text-rose-700" onClick={() => setMode("decline")}>Decline</Button>
          </div>
        )}
        {mode === "decline" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[12.5px] font-semibold">Decline this project? It goes to another consultant.</span>
            <Button variant="destructive" disabled={busy} onClick={decline}>{busy ? "Declining…" : "Decline project"}</Button>
            <Button variant="outline" disabled={busy} onClick={() => setMode(null)}>Cancel</Button>
          </div>
        )}
        {mode === "negotiate" && (
          <form className="flex max-w-[640px] flex-col gap-3" onSubmit={e => { e.preventDefault(); negotiate(); }}>
            <p className="text-[12.5px] text-muted-foreground">The AI Mediator weighs your reason and sets a final fee. Sending this accepts the project at that fee.</p>
            <FormField label="Your fee" hint="in USD"><input type="number" min={1} step="any" required value={price} onChange={e => setPrice(e.target.value)} className={cn(fieldClass, "max-w-48")} /></FormField>
            <FormField label="Why it should be different"><textarea required value={reason} onChange={e => setReason(e.target.value)} className={cn(areaClass, "h-20")} placeholder="e.g. The scope needs an additional technical audit" /></FormField>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>{busy ? "Settling the fee…" : "Settle fee and accept"}</Button>
              <Button variant="outline" disabled={busy} onClick={() => setMode(null)}>Cancel</Button>
            </div>
          </form>
        )}
        {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      </div>
    </article>
  );
}

const EMPTY = { organization_name: "", contact_email: "", domain: "", estimated_value: "", engagement_type: "Project-based", source: "Referral", description: "" };

function Referrals() {
  const { user, refresh } = usePortal();
  const { referrals, profile } = usePortalData();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  const set = (name: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [name]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSent("");
    try {
      await postJSON(`/consultant/${user?.consultant_id}/referrals/`, form);
      setSent(`Thanks. We'll review ${form.organization_name} and update its status here.`);
      setForm(EMPTY);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-[22px] xl:grid-cols-[360px_minmax(0,1fr)]">
      <Panel title="Refer a Client">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <FormField label="Organization"><input required maxLength={255} value={form.organization_name} onChange={set("organization_name")} className={fieldClass} /></FormField>
          <FormField label="Contact email"><input type="email" required value={form.contact_email} onChange={set("contact_email")} className={fieldClass} placeholder="contact@company.com" /></FormField>
          <FormField label="Industry">
            <input required maxLength={100} list="industries" value={form.domain} onChange={set("domain")} className={fieldClass} />
            <datalist id="industries">{profile.domain_expertise.map(d => <option key={d} value={d} />)}</datalist>
          </FormField>
          <FormField label="Estimated value" hint="in USD"><input type="number" min={1} step="any" required value={form.estimated_value} onChange={set("estimated_value")} className={fieldClass} /></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Type"><select value={form.engagement_type} onChange={set("engagement_type")} className={fieldClass}><option>Project-based</option><option>Retainer</option></select></FormField>
            <FormField label="Source"><select value={form.source} onChange={set("source")} className={fieldClass}>{["Referral", "Existing network", "Conference", "LinkedIn", "Other"].map(s => <option key={s}>{s}</option>)}</select></FormField>
          </div>
          <FormField label="What they need"><textarea required value={form.description} onChange={set("description")} className={cn(areaClass, "h-20")} /></FormField>
          {error && <ErrorNote>{error}</ErrorNote>}
          {sent && <SuccessNote>{sent}</SuccessNote>}
          <Button type="submit" size="lg" disabled={busy}><Send />{busy ? "Submitting…" : "Submit referral"}</Button>
        </form>
      </Panel>

      <Panel title="Your Referrals">
        {referrals.length ? (
          <div className="divide-y divide-border/60">
            {referrals.map(r => {
              const badge = referralBadge(r.pipeline_stage);
              return (
                <div key={r.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <IconTile icon={UserPlus} tone={badge.tone} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold">{r.organization_name}</div>
                    <div className="truncate text-[11.5px] text-muted-foreground">{[r.domain, r.engagement_type, formatDate(r.submitted_at)].filter(Boolean).join(" · ")}</div>
                    {r.referral_bonus_amount !== null && <div className="text-[11.5px] font-semibold text-emerald-700">Bonus {money(r.referral_bonus_amount)}, {r.referral_bonus_status.replace(/_/g, " ")}</div>}
                  </div>
                  <div className="text-right">
                    <div className="mb-0.5 text-[13px] font-extrabold">{money(r.estimated_value)}</div>
                    <Pill tone={badge.tone}>{badge.label}</Pill>
                  </div>
                </div>
              );
            })}
          </div>
        ) : <Empty icon={UserPlus} title="No referrals yet">Clients you refer appear here with their progress.</Empty>}
      </Panel>
    </div>
  );
}

export default function LeadsPage() {
  const { leads, referrals } = usePortalData();
  const [tab, setTab] = useState<"leads" | "referrals">("leads");
  const [notice, setNotice] = useState("");

  return (
    <>
      <PageHead title="Leads" sub="Projects matched to your expertise, and clients you've referred." />
      <Tabs label="Leads" value={tab} onChange={setTab} options={[
        { value: "leads", label: "Matched projects", count: leads.length },
        { value: "referrals", label: "My referrals", count: referrals.length },
      ]} />
      {tab === "referrals" ? <Referrals /> : (
        <>
          {notice && <SuccessNote>{notice}</SuccessNote>}
          {leads.length
            ? leads.map(l => <LeadCard key={l.id} lead={l} onDone={setNotice} />)
            : <Panel><Empty icon={Zap} title="No new leads">We&apos;ll let you know when a project matches your expertise.</Empty></Panel>}
        </>
      )}
    </>
  );
}
