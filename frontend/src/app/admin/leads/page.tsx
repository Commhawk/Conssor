"use client";

import { useState } from "react";
import { Zap } from "lucide-react";
import Modal from "@/components/Modal";
import { usePortal, usePortalData } from "@/portals/admin/components/PortalProvider";
import { Empty, ErrorNote, Field, PageHead, Panel, Person, Pill, SearchBox, Table, Tabs, fieldClass, targetClass } from "@/portals/admin/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/admin/lib/api";
import { formatDate, money, plural } from "@/lib/format";
import { LEAD_STAGES, leadBadge } from "@/portals/admin/lib/portal";
import type { Lead } from "@/portals/admin/lib/types";
import { cn } from "@/lib/utils";

function LeadDialog({ lead: l }: { lead: Lead }) {
  const [open, setOpen] = useState(false);
  return (
    <Modal open={open} onOpenChange={setOpen} title={l.organization_name} description={`Referred by ${l.submitted_by} on ${formatDate(l.submitted_at)}`}
      trigger={<Button variant="outline" size="sm" aria-label={`Details of ${l.organization_name}`}>Details</Button>}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Email"><a href={`mailto:${l.contact_email}`} className="text-primary-hover hover:underline">{l.contact_email}</a></Field>
          <Field label="Phone">{l.contact_phone}</Field>
          <Field label="Interest">{l.domain}</Field>
          <Field label="Engagement type">{l.engagement_type}</Field>
          <Field label="Estimated value">{money(l.estimated_value)}</Field>
          <Field label="Source">{l.source}</Field>
        </div>
        {l.description && <p className="rounded-[10px] border bg-background p-3 text-[12.5px] whitespace-pre-wrap text-muted-foreground">{l.description}</p>}
      </div>
    </Modal>
  );
}

export default function LeadsPage() {
  const { refresh } = usePortal();
  const { leads } = usePortalData();
  const [stage, setStage] = useState("all");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");

  const q = query.trim().toLowerCase();
  const shown = leads
    .filter(l => stage === "all" || l.pipeline_stage === stage)
    .filter(l => [l.organization_name, l.contact_email, l.domain, l.submitted_by].join(" ").toLowerCase().includes(q));
  const open = leads.filter(l => l.pipeline_stage !== "won" && l.pipeline_stage !== "lost");

  const update = async (lead: Lead, pipeline_stage: string) => {
    setSaving(lead.id);
    setError("");
    try {
      await postJSON("/admin/leads/update/", { lead_id: lead.id, pipeline_stage });
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving("");
    }
  };

  return (
    <>
      <PageHead title="Leads" sub={`${plural(open.length, "open lead")} worth ${money(open.reduce((s, l) => s + l.estimated_value, 0))}, referred by consultants.`}>
        <SearchBox value={query} onChange={setQuery} label="Search leads" />
      </PageHead>
      <Panel>
        <div className="mb-4">
          <Tabs label="Filter by stage" value={stage} onChange={setStage} options={[
            { value: "all", label: "All", count: leads.length },
            ...LEAD_STAGES.map(s => ({ value: s, label: leadBadge(s).label, count: leads.filter(l => l.pipeline_stage === s).length })),
          ]} />
        </div>
        {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
        {shown.length ? (
          <Table min="min-w-[960px]" head={<><th>Lead</th><th>Interest</th><th>Referred by</th><th>Submitted</th><th>Value</th><th>Status</th><th>Move to</th><th><span className="sr-only">Actions</span></th></>}>
            {shown.map(l => (
              <tr key={l.id} id={l.id} className={targetClass}>
                <td><Person name={l.organization_name} sub={l.contact_email} /></td>
                <td className="text-muted-foreground">{l.domain}</td>
                <td className="text-muted-foreground">{l.submitted_by}</td>
                <td className="whitespace-nowrap text-muted-foreground">{formatDate(l.submitted_at)}</td>
                <td className="font-bold">{money(l.estimated_value)}</td>
                <td><Pill tone={leadBadge(l.pipeline_stage).tone}>{leadBadge(l.pipeline_stage).label}</Pill></td>
                <td>
                  <select value={l.pipeline_stage} disabled={!!saving} onChange={e => update(l, e.target.value)} aria-label={`Stage of ${l.organization_name}`}
                    className={cn(fieldClass, "h-8 w-[132px] cursor-pointer px-2 disabled:opacity-50", saving === l.id && "animate-pulse")}>
                    {LEAD_STAGES.map(s => <option key={s} value={s}>{leadBadge(s).label}</option>)}
                  </select>
                </td>
                <td className="text-right"><LeadDialog lead={l} /></td>
              </tr>
            ))}
          </Table>
        ) : <Empty icon={Zap} title={leads.length ? "No leads match" : "No leads yet"}>{leads.length ? "Try another stage or search." : "Clients referred by consultants appear here."}</Empty>}
      </Panel>
    </>
  );
}
