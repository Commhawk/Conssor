"use client";

import { Clock, Download, ReceiptText, TrendingUp, Wallet } from "lucide-react";
import { usePortalData } from "@/portals/consultant/components/PortalProvider";
import { Empty, PageHead, Panel, Pill, StatCard } from "@/portals/consultant/components/portal-ui";
import { Button } from "@/components/ui/button";
import { formatDate, money, moneyShort } from "@/lib/format";
import { earningsByProject, isThisMonth, payoutBadge, projectTitle, sumNet } from "@/portals/consultant/lib/portal";
import type { Payment } from "@/portals/consultant/lib/types";

const TABLE = "w-full text-left text-[12.5px]";
const HEAD = "border-b text-[11.5px] text-muted-foreground [&>th]:pr-4 [&>th]:pb-2.5 [&>th]:font-semibold [&>th:last-child]:pr-0";
const BODY = "divide-y divide-border/60 [&_td]:py-3 [&_td]:pr-4 [&_td:last-child]:pr-0";

function downloadCsv(payments: Payment[]) {
  // A leading = + - or @ would run as a formula when the file is opened in a spreadsheet
  const cell = (v: string | number) => `"${(typeof v === "string" ? v.replace(/^[=+\-@]/, "'$&") : String(v)).replace(/"/g, '""')}"`;
  const rows = [
    ["Date", "Client", "Project", "Installment", "Status", "Currency", "Client paid", "Platform fee", "Your share"],
    ...payments.map(p => [p.paid_at?.slice(0, 10) ?? "", p.client_name, projectTitle(p), `${p.installment.replace("/", " of ")}`, p.status, p.currency, p.gross, p.fee, p.net]),
  ];
  const url = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "conssor-earnings.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function EarningsPage() {
  const { payments, payouts } = usePortalData();
  const paid = payments.filter(p => p.status === "paid");
  const total = sumNet(payments);
  const fees = paid.reduce((s, p) => s + p.fee, 0);
  const waiting = payouts.filter(p => p.status !== "paid");
  const projects = earningsByProject(payments);
  const month = (m: number, y: number) => new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <>
      <PageHead title="Earnings & Payouts" sub="Your share of client payments, and what's been paid out to you.">
        {payments.length > 0 && <Button variant="outline" onClick={() => downloadCsv(payments)}><Download />Export CSV</Button>}
      </PageHead>

      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <StatCard href="#payments" label="Total Earned" value={moneyShort(total)} icon={Wallet} tone="brass" foot={`From ${paid.length} payment${paid.length === 1 ? "" : "s"}`} />
        <StatCard href="#payments" label="This Month" value={moneyShort(sumNet(payments.filter(p => isThisMonth(p.paid_at))))} icon={TrendingUp} tone="green" foot="Your share" />
        <StatCard href="#payouts" label="Pending Payouts" value={moneyShort(waiting.reduce((s, p) => s + p.total_due, 0))} icon={Clock} tone="amber" foot={waiting.length ? `${waiting.length} on the way` : "Nothing pending"} />
        <StatCard href="#payments" label="Platform Fees" value={moneyShort(fees)} icon={ReceiptText} tone="ink" foot="Already deducted" />
      </div>

      <div className="grid grid-cols-1 gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Payouts">
          <div id="payouts" className="scroll-mt-36 overflow-x-auto">
            {payouts.length ? (
              <table className={`${TABLE} min-w-[520px]`}>
                <thead><tr className={HEAD}><th>Month</th><th>Earned</th><th>Fee</th><th>Referral bonus</th><th>Status</th><th className="text-right">Payout</th></tr></thead>
                <tbody className={BODY}>
                  {payouts.map(p => (
                    <tr key={p.id}>
                      <td className="font-bold whitespace-nowrap">{month(p.month, p.year)}</td>
                      <td className="text-muted-foreground">{money(p.gross)}</td>
                      <td className="text-muted-foreground">{money(p.fee)}</td>
                      <td className="text-muted-foreground">{p.referral_bonus ? money(p.referral_bonus) : "—"}</td>
                      <td><Pill tone={payoutBadge(p.status).tone}>{payoutBadge(p.status).label}</Pill></td>
                      <td className="text-right font-extrabold">{money(p.total_due)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty icon={Wallet} title="No payouts yet">Monthly payouts appear here once they&apos;re prepared.</Empty>}
          </div>
        </Panel>

        <Panel title="By Project">
          {projects.length ? (
            <div className="flex flex-col gap-4">
              {projects.map(p => (
                <div key={p.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[12.8px] font-bold">{p.title}</span>
                    <span className="text-[13px] font-extrabold">{money(p.net)}</span>
                  </div>
                  <div className="mb-1.5 truncate text-[11px] text-muted-foreground">{p.client}</div>
                  <div aria-hidden className="h-[7px] overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-linear-to-r from-primary to-primary-hover" style={{ width: `${(p.net / total) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          ) : <p className="text-[12.5px] text-muted-foreground">Projects appear here once a client pays.</p>}
        </Panel>
      </div>

      <Panel title="Client Payments">
        <div id="payments" className="scroll-mt-36 overflow-x-auto">
          {payments.length ? (
            <table className={`${TABLE} min-w-[720px]`}>
              <thead><tr className={HEAD}><th>Date</th><th>Client</th><th>Installment</th><th>Client paid</th><th>Fee</th><th>Status</th><th className="text-right">Your share</th></tr></thead>
              <tbody className={BODY}>
                {payments.map(p => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap text-muted-foreground">{p.paid_at ? formatDate(p.paid_at) : "—"}</td>
                    <td><div className="font-bold">{p.client_name}</div><div className="text-[11.5px] text-muted-foreground">{projectTitle(p)}</div></td>
                    <td className="text-muted-foreground">{p.installment.replace("/", " of ")}</td>
                    <td className="text-muted-foreground">{money(p.gross)}</td>
                    <td className="text-muted-foreground">{money(p.fee)}</td>
                    <td><Pill tone={payoutBadge(p.status).tone}>{payoutBadge(p.status).label}</Pill></td>
                    <td className="text-right font-extrabold">{money(p.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty icon={ReceiptText} title="No payments yet">Payments from your clients appear here.</Empty>}
        </div>
      </Panel>
    </>
  );
}
