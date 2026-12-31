"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import Modal from "@/components/Modal";
import { usePortal, usePortalData } from "@/portals/client/components/PortalProvider";
import { ErrorNote, areaClass, fieldClass } from "@/portals/client/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/client/lib/api";
import type { Engagement } from "@/portals/client/lib/types";
import { cn } from "@/lib/utils";

const SERVICES = [
  "Strategy & Advisory", "Digital Transformation", "Financial Advisory",
  "Technical Architecture", "Market Research & Analysis", "Organizational Design",
  "M&A Due Diligence", "Product Development", "Operations Consulting",
];

const DOMAINS = [
  "Aerospace & Defense", "Agriculture & FoodTech", "Automotive & Mobility",
  "Chemicals & Materials", "Smart Infrastructure", "Consumer & Retail",
  "Digital Economy & ICT", "Energy & Utilities", "Financial Services",
  "Healthcare & Life Sciences", "Industrial & Manufacturing", "Media & Entertainment",
  "Private Equity", "Public Sector", "Telecommunications", "Transportation & Logistics",
];

const STAGES = ["Ideation", "Prototype / MVP", "Growth Stage", "Scale Stage", "M&A / Transaction"];

const label = "mb-1.5 block text-[12.5px] font-bold";

/** Keeps a saved value selectable even when it isn't one of the standard options. */
const withValue = (options: string[], value: string) => (value && !options.includes(value) ? [value, ...options] : options);

export default function NewEngagementDialog({ basedOn }: { basedOn?: Engagement }) {
  const router = useRouter();
  const { client, refresh } = usePortal();
  const { profile } = usePortalData();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const blank = () => ({
    title: "",
    description: "",
    task: basedOn?.task ?? "",
    services: basedOn?.scope ?? profile.engagement_scope ?? [],
    domain: basedOn?.domain || profile.domain_tags?.[0] || "",
    stage: basedOn?.stage || profile.project_stage || "",
  });
  const [form, setForm] = useState(blank);
  const set = (patch: Partial<typeof form>) => setForm(prev => ({ ...prev, ...patch }));

  const change = (next: boolean) => {
    if (busy) return;
    if (next) { setForm(blank()); setError(""); }
    setOpen(next);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { title, ...rest } = form;
      const d = await postJSON<{ engagement_id: string }>("/engagements/create/", {
        ...rest, client_id: client?.client_id, title: title.trim() || form.services[0] || "New Engagement",
      });
      await refresh();
      setOpen(false);
      router.push(`/client/engagements/${d.engagement_id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal wide open={open} onOpenChange={change} title="Start a new engagement"
      description="Tell us what you need. We'll match an expert and prepare a quote."
      trigger={<Button variant={basedOn ? "outline" : "default"}><Plus />New engagement</Button>}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="ne-title" className={label}>Project title</label>
          <input id="ne-title" className={fieldClass} value={form.title} onChange={e => set({ title: e.target.value })} placeholder="e.g. Q3 strategy review" />
        </div>
        <div>
          <label htmlFor="ne-desc" className={label}>Description</label>
          <textarea id="ne-desc" required className={cn(areaClass, "h-28")} value={form.description} onChange={e => set({ description: e.target.value })} placeholder="Describe the work you need in detail" />
        </div>
        <div>
          <label htmlFor="ne-task" className={label}>Key objective <span className="font-medium text-muted-foreground">(optional)</span></label>
          <input id="ne-task" className={fieldClass} value={form.task} onChange={e => set({ task: e.target.value })} placeholder="The one thing you definitely want to achieve" />
        </div>
        <fieldset>
          <legend className={label}>Services needed</legend>
          <div className="flex flex-wrap gap-1.5">
            {withServices(form.services).map(s => {
              const on = form.services.includes(s);
              return (
                <button key={s} type="button" aria-pressed={on}
                  onClick={() => set({ services: on ? form.services.filter(x => x !== s) : [...form.services, s] })}
                  className={cn("cursor-pointer rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold text-muted-foreground hover:border-primary/40", on && "border-primary bg-accent text-primary-hover")}>
                  {s}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ne-domain" className={label}>Industry</label>
            <select id="ne-domain" className={fieldClass} value={form.domain} onChange={e => set({ domain: e.target.value })}>
              <option value="" disabled>Select industry</option>
              {withValue(DOMAINS, form.domain).map(d => <option key={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ne-stage" className={label}>Project stage</label>
            <select id="ne-stage" className={fieldClass} value={form.stage} onChange={e => set({ stage: e.target.value })}>
              <option value="" disabled>Select stage</option>
              {withValue(STAGES, form.stage).map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="lg" disabled={busy} onClick={() => change(false)}>Cancel</Button>
          <Button type="submit" size="lg" disabled={busy || !form.description.trim()}>{busy ? "Creating…" : "Create engagement"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function withServices(selected: string[]) {
  return [...SERVICES, ...selected.filter(s => !SERVICES.includes(s))];
}
