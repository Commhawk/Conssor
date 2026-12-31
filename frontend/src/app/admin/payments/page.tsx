"use client";

import Link from "next/link";
import { Clock, Download, ReceiptText, TrendingUp, Wallet } from "lucide-react";
import { usePortalData } from "@/portals/admin/components/PortalProvider";
import { Empty, PageHead, Panel, Pill, StatCard, Table } from "@/portals/admin/components/portal-ui";
import { Button } from "@/components/ui/button";
import { formatDate, money, moneyShort, plural } from "@/lib/format";
import { moneyBadge, projectTitle, sumPaid } from "@/portals/admin/lib/portal";
import type { Payment } from "@/portals/admin/lib/types";

/** Quoted, and never read as a formula by a spreadsheet. */
const cell = (v: string | number) => typeof v === "number" ? v : `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

function downloadCsv(payments: Payment[]) {
  const rows = [
    ["Date", "Client", "Project", "Consultant", "Installment", "Status", "Currency", "Client paid", "Platform fee", "Consultant share"],
    ...payments.map(p => [p.paid_at?.slice(0, 10) ?? "", p.client_name, projectTitle(p), p.consultant_name ?? "", p.installment.replace("/", " of "), p.status, p.currency, p.amount, p.fee, p.net]),
  ];
  const url = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "conssor-payments.csv";
  link.click();
  URL.revokeObjectURL(url);
}

const month = (m: number, y: number) => new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

export default function PaymentsPage() {
  const { payments, payouts } = usePortalData();
  const paid = payments.filter(p => p.status === "paid");
  const owed = payouts.filter(p => p.status !== "paid");
  const settled = payouts.filter(p => p.status === "paid");
  const total = (list: typeof payouts) => list.reduce((s, p) => s + p.total_due, 0);

  return (
    <>
      <PageHead title="Payments & Payouts" sub="What clients have paid, and what consultants are due.">
        {payments.length > 0 && <Button variant="outline" onClick={() => downloadCsv(payments)}><Download />Export CSV</Button>}
      </PageHead>

      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <StatCard href="#payments" label="Client Payments" value={moneyShort(sumPaid(payments, "amount"))} icon={Wallet} tone="brass" foot={plural(paid.length, "payment")} />
        <StatCard href="#payments" label="Platform Fees" value={moneyShort(sumPaid(payments, "fee"))} icon={TrendingUp} tone="green" foot="Kept by CONSSOR" />
        <StatCard href="#payouts" label="Payouts Due" value={moneyShort(total(owed))} icon={Clock} tone="amber" foot={owed.length ? `${plural(owed.length, "payout")} not paid yet` : "Nothing outstanding"} footTone={owed.length ? "warn" : undefined} />
        <StatCard href="#payouts" label="Paid to Consultants" value={moneyShort(total(settled))} icon={ReceiptText} tone="ink" foot={plural(settled.length, "payout")} />
      </div>

      <div id="payouts" className="scroll-mt-20">
        <Panel title="Consultant Payouts">
          {payouts.length ? (
            <Table min="min-w-[720px]" head={<><th>Consultant</th><th>Month</th><th>Earned</th><th>Fee</th><th>Referral bonus</th><th>Status</th><th className="text-right">Payout</th></>}>
              {payouts.map(p => (
                <tr key={p.id}>
                  <td><Link href={`/admin/consultants?show=${p.consultant_id}`} className="font-bold hover:text-primary-hover hover:underline">{p.consultant_name}</Link></td>
                  <td className="whitespace-nowrap text-muted-foreground">{month(p.month, p.year)}</td>
                  <td className="text-muted-foreground">{money(p.gross)}</td>
                  <td className="text-muted-foreground">{money(p.fee)}</td>
                  <td className="text-muted-foreground">{p.referral_bonus ? money(p.referral_bonus) : "—"}</td>
                  <td><Pill tone={moneyBadge(p.status).tone}>{moneyBadge(p.status).label}</Pill></td>
                  <td className="text-right font-extrabold tabular-nums">{money(p.total_due)}</td>
                </tr>
              ))}
            </Table>
          ) : <Empty icon={Wallet} title="No payouts yet">Monthly payouts appear here once they&apos;re prepared.</Empty>}
        </Panel>
      </div>

      <div id="payments" className="scroll-mt-20">
        <Panel title="Client Payments">
          {payments.length ? (
            <Table min="min-w-[900px]" head={<><th>Client</th><th>Date</th><th>Consultant</th><th>Installment</th><th>Status</th><th className="text-right">Client paid</th><th className="text-right">Platform fee</th><th className="text-right">Consultant share</th></>}>
              {payments.map(p => (
                <tr key={p.id}>
                  <td><Link href={`/admin/engagements/${p.engagement_id}`} className="font-bold hover:text-primary-hover hover:underline">{p.client_name}</Link><div className="text-[11.5px] text-muted-foreground">{projectTitle(p)}</div></td>
                  <td className="whitespace-nowrap text-muted-foreground">{p.paid_at ? formatDate(p.paid_at) : "—"}</td>
                  <td className="text-muted-foreground">{p.consultant_name ?? "—"}</td>
                  <td className="text-muted-foreground">{p.installment.replace("/", " of ")}</td>
                  <td><Pill tone={moneyBadge(p.status).tone}>{moneyBadge(p.status).label}</Pill></td>
                  <td className="text-right font-extrabold tabular-nums">{money(p.amount)}</td>
                  <td className="text-right text-muted-foreground tabular-nums">{money(p.fee)}</td>
                  <td className="text-right text-muted-foreground tabular-nums">{money(p.net)}</td>
                </tr>
              ))}
            </Table>
          ) : <Empty icon={ReceiptText} title="No payments yet">Client payments appear here.</Empty>}
        </Panel>
      </div>
    </>
  );
}
