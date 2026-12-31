"use client";

import { Handshake, ListChecks, TrendingUp, Wallet } from "lucide-react";
import { BarList, MonthlyColumns } from "@/portals/admin/components/charts";
import { usePortalData } from "@/portals/admin/components/PortalProvider";
import { PageHead, Panel, StatCard } from "@/portals/admin/components/portal-ui";
import { money, moneyShort, plural } from "@/lib/format";
import { LEAD_STAGES, engagementBadge, isClosed, leadBadge, monthlyTotals, sumPaid } from "@/portals/admin/lib/portal";

const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "—");

/** Largest first. Past the limit, the rest is one "Other" row. */
function ranked(counts: Map<string, number>, limit: number) {
  const rows = [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  if (rows.length <= limit) return rows;
  return [...rows.slice(0, limit - 1), { label: "Other", value: rows.slice(limit - 1).reduce((s, r) => s + r.value, 0) }];
}

function tally(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return counts;
}

export default function ReportsPage() {
  const { leads, engagements, consultants, payments } = usePortalData();
  const months = monthlyTotals(payments, 12);
  const count = (stage: string) => leads.filter(l => l.pipeline_stage === stage).length;
  const decided = count("won") + count("lost");
  const done = engagements.reduce((s, e) => s + e.milestones_done, 0);
  const steps = engagements.reduce((s, e) => s + e.milestones_total, 0);
  const paid = payments.filter(p => p.status === "paid").length;
  const openLeads = leads.filter(l => l.pipeline_stage !== "won" && l.pipeline_stage !== "lost");

  return (
    <>
      <PageHead title="Reports & Analytics" sub="How the platform is doing, from live records." />

      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <StatCard href="/admin/payments" label="Client Payments" value={moneyShort(sumPaid(payments, "amount"))} icon={Wallet} tone="brass" foot={`${plural(paid, "payment")} to date`} />
        <StatCard href="/admin/payments" label="Platform Fees" value={moneyShort(sumPaid(payments, "fee"))} icon={TrendingUp} tone="green" foot={`${percent(sumPaid(payments, "fee"), sumPaid(payments, "amount"))} of client payments`} />
        <StatCard href="/admin/leads" label="Lead Win Rate" value={percent(count("won"), decided)} icon={Handshake} tone="steel" foot={`${count("won")} won of ${decided} decided`} />
        <StatCard href="/admin/engagements" label="Milestones Done" value={percent(done, steps)} icon={ListChecks} tone="ink" foot={`${done} of ${steps}`} />
      </div>

      <Panel title="Client Payments by Month">
        <p className="-mt-2 mb-5 text-[12.5px] text-muted-foreground">Last 12 months, in US dollars</p>
        {paid ? <MonthlyColumns months={months} /> : <p className="text-[12.5px] text-muted-foreground">Payments appear here once a client pays.</p>}
      </Panel>

      <div className="grid grid-cols-1 gap-[22px] lg:grid-cols-2">
        <Panel title="Leads by Stage" link={{ href: "/admin/leads", label: "View leads" }}>
          <BarList empty="No leads yet." rows={LEAD_STAGES.map(s => ({ label: leadBadge(s).label, value: count(s) }))} />
          {openLeads.length > 0 && <p className="mt-3 border-t pt-3 text-[12.5px] text-muted-foreground">Open leads are worth <strong>{money(openLeads.reduce((s, l) => s + l.estimated_value, 0))}</strong>.</p>}
        </Panel>
        <Panel title="Engagements by Status" link={{ href: "/admin/engagements", label: "View engagements" }}>
          <BarList empty="No engagements yet." rows={ranked(tally(engagements.map(e => engagementBadge(e.status).label)), 5)} />
        </Panel>
        <Panel title="Engagements by Service">
          <BarList empty="No engagements yet." rows={ranked(tally(engagements.flatMap(e => e.scope)), 7)} />
        </Panel>
        <Panel title="Open Projects per Consultant" link={{ href: "/admin/consultants", label: "View consultants" }}>
          <BarList empty="No consultant has an open project."
            rows={ranked(new Map(consultants.map(c => [c.full_name, engagements.filter(e => e.consultant_id === c.id && !isClosed(e)).length])), 8)} />
        </Panel>
      </div>
    </>
  );
}
