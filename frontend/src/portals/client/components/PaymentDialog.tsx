"use client";

import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Check, ChevronRight, X } from "lucide-react";
import { usePortal } from "@/portals/client/components/PortalProvider";
import { ErrorNote, Field, Progress } from "@/portals/client/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/client/lib/api";
import { money } from "@/lib/format";
import { installmentAmount, projectTitle } from "@/portals/client/lib/portal";
import type { Engagement } from "@/portals/client/lib/types";
import { cn } from "@/lib/utils";

interface Option { title: string; note: string; amount: number; installments: number; action: string; recommended?: boolean }

export default function PaymentDialog({ engagement, label, size, variant }: {
  engagement: Engagement;
  label: string;
  size?: "sm" | "default" | "lg";
  variant?: "default" | "outline";
}) {
  const { refresh } = usePortal();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState("");

  const { total_price: total, paid_amount, remaining_amount, paid_count, total_parts } = engagement.financials;

  const options: Option[] = engagement.payment_status === "unpaid"
    ? [
        { title: "Pay in full", note: "One payment, nothing left to track", amount: total, installments: 1, action: "initial", recommended: true },
        { title: "2 installments", note: "50% now, the rest later", amount: total / 2, installments: 2, action: "initial" },
        { title: "3 installments", note: "A third now, the rest later", amount: total / 3, installments: 3, action: "initial" },
      ]
    : [
        { title: "Clear outstanding balance", note: "Settles this engagement", amount: remaining_amount, installments: 0, action: "settle", recommended: true },
        { title: "Pay next installment", note: `Installment ${paid_count + 1} of ${total_parts}`, amount: installmentAmount(engagement), installments: 0, action: "next" },
      ];

  const pay = async (o: Option) => {
    setBusy(true);
    setError("");
    try {
      await postJSON("/payments/process/", { engagement_id: engagement.id, installments: o.installments, action: o.action });
      setPaid(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // Refresh on close: new data can unmount this button, and the confirmation with it
  const change = (next: boolean) => {
    if (busy) return;
    setOpen(next);
    if (next) { setPaid(false); setError(""); }
    else if (paid) refresh();
  };

  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Trigger render={<Button size={size} variant={variant} />}>{label}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-deep/40" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100vw-2rem)] max-w-[460px] -translate-1/2 overflow-y-auto rounded-2xl border bg-card p-6 shadow-xl outline-none">
          {paid ? (
            <div className="py-6 text-center">
              <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="size-7" /></span>
              <Dialog.Title className="text-lg">Payment successful</Dialog.Title>
              <Dialog.Description className="mt-1 mb-5 text-[13.5px] text-muted-foreground">Your engagement has been funded.</Dialog.Description>
              <Button size="lg" onClick={() => change(false)}>Done</Button>
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <Dialog.Title className="text-lg leading-tight">Choose how to pay</Dialog.Title>
                  <Dialog.Description className="mt-1 text-[12.5px] text-muted-foreground">{projectTitle(engagement)}</Dialog.Description>
                </div>
                <Dialog.Close aria-label="Close" className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="size-4" /></Dialog.Close>
              </div>
              <div className="mb-4 rounded-xl border bg-background p-4">
                <div className="mb-3 grid grid-cols-3 gap-3">
                  <Field label="Total">{money(total)}</Field>
                  <Field label="Paid">{money(paid_amount)}</Field>
                  <Field label="Remaining">{money(remaining_amount)}</Field>
                </div>
                <Progress label="Amount paid" value={total ? Math.round((paid_amount / total) * 100) : 0} />
              </div>
              <div className="flex flex-col gap-2.5">
                {options.map(o => (
                  <button key={o.title} disabled={busy} onClick={() => pay(o)}
                    className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-left transition-colors hover:border-primary disabled:cursor-wait disabled:opacity-60", o.recommended && "border-primary/40 bg-accent")}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-extrabold">{o.title}</span>
                      <span className="block text-[11.5px] text-muted-foreground">{o.note}</span>
                    </span>
                    <span className="text-sm font-extrabold">{money(o.amount)}</span>
                    <ChevronRight className="size-4 text-primary" />
                  </button>
                ))}
              </div>
              {busy && <p role="status" className="mt-3 text-[12.5px] text-muted-foreground">Processing payment…</p>}
              {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
