"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Send, Sparkles, X } from "lucide-react";
import AiText from "@/components/AiText";
import { usePortal, type PortalData } from "@/portals/admin/components/PortalProvider";
import { ErrorNote, fieldClass } from "@/portals/admin/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/admin/lib/api";
import { money } from "@/lib/format";
import { LEAD_STAGES, kycType, leadBadge, monthlyTotals, needsConsultant, projectTitle, sumPaid, waitingKyc } from "@/portals/admin/lib/portal";
import { cn } from "@/lib/utils";

export const ASSISTANT_PROMPTS = [
  "Flag stalled KYC cases",
  "Summarize recent revenue",
  "Draft a dispute response",
];

interface Turn { role: "user" | "assistant"; content: string }

const AssistantContext = createContext<{ openAssistant: (prompt?: string) => void } | null>(null);

export function useAssistant() {
  const ctx = useContext(AssistantContext);
  if (!ctx) throw new Error("useAssistant must be used inside AssistantProvider");
  return ctx;
}

/** A short platform summary, so answers are about real records. Contact details stay out of it. */
function platformContext({ leads, clients, consultants, engagements, payments, payouts, tickets }: PortalData) {
  const months = monthlyTotals(payments, 6);
  const owed = payouts.filter(p => p.status !== "paid");
  return [
    "You are assisting a signed-in platform admin of CONSSOR. Answer in plain text, in under 80 words, using only the platform data below. If something is not in it, say so.",
    `Today: ${new Date().toDateString()}. ${clients.length} clients, ${consultants.length} consultants, ${engagements.length} engagements, ${engagements.filter(e => e.status === "active").length} active.`,
    `Client payments per month (platform fee): ${months.map(m => `${m.label} ${money(m.amount)} (${money(m.fee)})`).join("; ")}. All time ${money(sumPaid(payments, "amount"))} (${money(sumPaid(payments, "fee"))}).`,
    `Consultant payouts not paid yet: ${owed.map(p => `${p.consultant_name} ${money(p.total_due)}`).join("; ") || "none"}.`,
    `KYC documents waiting for review: ${waitingKyc(consultants).map(k => `${k.consultant.full_name}, ${kycType(k.doc.type)}, ${k.days} days`).join("; ") || "none"}.`,
    `Engagements without a consultant: ${engagements.filter(needsConsultant).map(e => `${projectTitle(e)} for ${e.client_name}`).join("; ") || "none"}.`,
    `Leads: ${LEAD_STAGES.map(s => `${leads.filter(l => l.pipeline_stage === s).length} ${leadBadge(s).label}`).join(", ")}. New: ${leads.filter(l => l.pipeline_stage === "submitted").map(l => `${l.organization_name} (${l.domain}, ${money(l.estimated_value)})`).join("; ") || "none"}.`,
    ...tickets.filter(t => t.status === "escalated").map(t => `Escalated dispute between client ${t.client_name} and consultant ${t.consultant_name ?? "(none)"}, raised by the ${t.created_by_type}. Their latest message: ${(t.last_message ?? "none").slice(0, 300)}`),
  ].join("\n");
}

export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const { data } = usePortal();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [turns, busy, open]);

  const ask = async (text: string) => {
    if (!text.trim() || busy || !data) return;
    const next: Turn[] = [...turns, { role: "user", content: text.trim() }];
    setTurns(next);
    setInput("");
    setError("");
    setBusy(true);
    try {
      // The endpoint keeps only the last 8 messages, so leave room for the context
      const res = await postJSON<{ message: string }>("/advisory/chat/", {
        messages: [{ role: "system", content: platformContext(data) }, ...next.slice(-7)],
      });
      setTurns([...next, { role: "assistant", content: res.message }]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const openAssistant = (prompt?: string) => {
    setOpen(true);
    if (prompt) ask(prompt);
  };

  return (
    <AssistantContext.Provider value={{ openAssistant }}>
      {children}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-deep/40" />
          <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col bg-card shadow-xl outline-none">
            <div className="flex items-center gap-2 bg-linear-to-r from-deep-2 to-deep px-5 py-4 text-white">
              <Sparkles className="size-4" />
              <Dialog.Title className="text-[13.5px]">CONSSOR AI Assistant</Dialog.Title>
              <Dialog.Close aria-label="Close assistant" className="ml-auto cursor-pointer rounded-md p-1 hover:bg-white/15"><X className="size-4" /></Dialog.Close>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5" aria-live="polite">
              {turns.length === 0 && (
                <div className="flex flex-col items-start gap-2">
                  <p className="mb-1 text-[13px] text-muted-foreground">Ask for a summary, flag risk, or draft a response.</p>
                  {ASSISTANT_PROMPTS.map(p => <Button key={p} variant="outline" onClick={() => ask(p)}>{p}</Button>)}
                </div>
              )}
              {turns.map((t, i) => (
                <div key={i} className={cn("w-fit max-w-[85%] rounded-xl px-3.5 py-2.5 text-[13px] whitespace-pre-wrap", t.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "border bg-background")}>
                  {t.role === "assistant" ? <AiText text={t.content} /> : t.content}
                </div>
              ))}
              {busy && <p className="animate-pulse text-[12.5px] text-muted-foreground">Thinking…</p>}
              {error && <ErrorNote>{error}</ErrorNote>}
              <div ref={endRef} />
            </div>
            <form className="flex gap-2 border-t p-4" onSubmit={e => { e.preventDefault(); ask(input); }}>
              <input value={input} onChange={e => setInput(e.target.value)} aria-label="Ask the assistant" placeholder="Ask a question…" className={fieldClass} />
              <Button type="submit" className="size-10 p-0" aria-label="Send" disabled={busy || !input.trim()}><Send /></Button>
            </form>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </AssistantContext.Provider>
  );
}
