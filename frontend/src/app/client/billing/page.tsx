"use client";

import { ReceiptText } from "lucide-react";
import { usePortalData } from "@/portals/client/components/PortalProvider";
import PaymentDialog from "@/portals/client/components/PaymentDialog";
import { Empty, Field, PageHead, Panel, Pill, Progress } from "@/portals/client/components/portal-ui";
import { formatDate, money } from "@/lib/format";
import { lockState, paymentBadge, projectTitle } from "@/portals/client/lib/portal";

export default function BillingPage() {
  const { engagements, payments, stats } = usePortalData();
  const payable = engagements.filter(e =>
    e.status !== "cancelled" && (e.payment_status === "partially_paid" || lockState(e) === "payment"));
  const outstanding = payable.reduce((sum, e) => sum + e.financials.remaining_amount, 0);

  return (
    <>
      <PageHead title="Billing & Payments" sub={`${money(stats.total_spend_usd)} paid to date · ${money(outstanding)} outstanding · ${money(stats.total_commitment_usd)} total commitment`} />

      <Panel title="Outstanding">
        {payable.length ? (
          <div className="flex flex-col gap-3">
            {payable.map(e => {
              const f = e.financials;
              return (
                <div key={e.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[13px] border px-4 py-[15px]">
                  <div className="min-w-0 flex-1 basis-64">
                    <div className="mb-2 flex flex-wrap items-center gap-2.5">
                      <h3 className="text-[13.5px]">{projectTitle(e)}</h3>
                      <Pill tone={paymentBadge(e.payment_status).tone}>{paymentBadge(e.payment_status).label}</Pill>
                    </div>
                    <Progress label="Amount paid" value={f.total_price ? Math.round((f.paid_amount / f.total_price) * 100) : 0} />
                  </div>
                  <Field label="Total">{money(f.total_price)}</Field>
                  <Field label="Remaining">{money(f.remaining_amount)}</Field>
                  <PaymentDialog engagement={e} label={e.payment_status === "unpaid" ? "Activate project" : "Pay balance"} />
                </div>
              );
            })}
          </div>
        ) : <Empty icon={ReceiptText} title="Nothing outstanding">You have no payments to make right now.</Empty>}
      </Panel>

      <Panel title="Transaction History">
        {payments.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b text-[11.5px] text-muted-foreground [&>th]:pb-2.5 [&>th]:font-semibold">
                  <th>Date</th><th>Project</th><th>Installment</th><th>Status</th><th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 [&_td]:py-3 [&_td]:pr-4 [&_td:last-child]:pr-0">
                {payments.map(p => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap text-muted-foreground">{p.paid_at ? formatDate(p.paid_at.slice(0, 10)) : "—"}</td>
                    <td><div className="font-bold">{projectTitle({ title: p.engagement_title, scope: p.engagement_scope })}</div><div className="text-[11px] text-muted-foreground">{p.gateway_payment_id}</div></td>
                    <td className="text-muted-foreground">{p.installment}</td>
                    <td><Pill tone={p.status === "paid" ? "green" : p.status === "failed" ? "rose" : "slate"}><span className="capitalize">{p.status}</span></Pill></td>
                    <td className="text-right font-extrabold whitespace-nowrap tabular-nums">{p.currency} {p.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={ReceiptText} title="No transactions yet">Payments you make will be listed here.</Empty>}
      </Panel>
    </>
  );
}
