"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CircleCheck, MessageSquare, Send, ShieldCheck, Sparkles } from "lucide-react";
import AiText from "@/components/AiText";
import { useAssistant } from "@/portals/admin/components/Assistant";
import { usePortal, usePortalData } from "@/portals/admin/components/PortalProvider";
import { Empty, ErrorNote, PageHead, Panel, Pill, Tabs, areaClass } from "@/portals/admin/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/admin/lib/api";
import { messageTime, plural } from "@/lib/format";
import { projectTitle, ticketBadge } from "@/portals/admin/lib/portal";
import type { Ticket, TicketMessage } from "@/portals/admin/lib/types";
import { cn } from "@/lib/utils";

const STATUSES: Ticket["status"][] = ["escalated", "open", "resolved"];

function CaseChat({ ticket, onBack }: { ticket: Ticket; onBack: () => void }) {
  const { refresh } = usePortal();
  const { engagements } = usePortalData();
  const { openAssistant } = useAssistant();
  const [messages, setMessages] = useState<TicketMessage[] | null>(null);
  const [text, setText] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const engagement = engagements.find(e => e.id === ticket.engagement_id);

  const load = useCallback(() => postJSON<{ messages: TicketMessage[] }>("/ai_mediator/get_or_create/", { engagement_id: ticket.engagement_id })
    .then(d => setMessages(d.messages)), [ticket.engagement_id]);

  useEffect(() => {
    load().catch(err => setError(errorMessage(err)));
    const timer = setInterval(() => { load().catch(() => {}); }, 5_000);
    return () => clearInterval(timer);
  }, [load]);

  const count = messages?.length;
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [count]);

  const send = async (action: "reply" | "resolve") => {
    const body = text.trim();
    if (busy || (!body && action === "reply")) return;
    setBusy(true);
    setError("");
    try {
      await postJSON("/admin/disputes/reply/", { ticket_id: ticket.id, text: body || "Resolved by Admin", action });
      // Only cleared once it is sent, so a failed reply isn't lost
      setText("");
      setConfirming(false);
      await Promise.all([load(), action === "resolve" && refresh()]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const sender: Record<string, string> = { client: ticket.client_name, consultant: ticket.consultant_name ?? "Consultant", system: "AI Mediator", admin: "Admin" };
  const badge = ticketBadge(ticket.status);

  return (
    <div className="flex h-[calc(100dvh-190px)] min-h-[460px] min-w-0 flex-col overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center gap-3 border-b p-4">
        <Button variant="outline" size="icon" onClick={onBack} aria-label="Back to cases" className="lg:hidden"><ArrowLeft /></Button>
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="truncate text-[13.5px]">{ticket.client_name} and {ticket.consultant_name ?? "no consultant"}</h2>
          {engagement && <Link href={`/admin/engagements/${engagement.id}`} className="block w-fit max-w-full truncate text-[11.5px] font-semibold text-primary-hover hover:underline">{projectTitle(engagement)}</Link>}
        </div>
        <Pill tone={badge.tone}>{badge.label}</Pill>
        {ticket.status === "escalated" && (confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] font-semibold">{text.trim() ? "Send your reply and close this case?" : "Close this case?"}</span>
            <Button size="sm" disabled={busy} onClick={() => send("resolve")}>Resolve</Button>
            <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
          </div>
        ) : <Button variant="outline" disabled={busy} onClick={() => setConfirming(true)}><CircleCheck />Mark resolved</Button>)}
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-3.5 overflow-y-auto bg-background p-5" aria-live="polite">
        {!messages && !error && <p className="animate-pulse text-[12.5px] text-muted-foreground">Loading the conversation…</p>}
        {messages?.map(m => {
          const mine = m.sender_type === "admin";
          return (
            <div key={m.id} className={cn("flex max-w-[78%] flex-col", mine ? "items-end self-end" : "items-start self-start")}>
              <span className="mb-1 flex items-center gap-1 text-[10.5px] font-semibold text-muted-foreground">
                {m.sender_type === "system" && <Sparkles className="size-3 text-primary" />}
                {mine && <ShieldCheck className="size-3 text-primary" />}
                {sender[m.sender_type]} · {messageTime(m.created_at)}
              </span>
              <div className={cn("max-w-full rounded-xl px-3.5 py-2.5 text-[13px] break-words whitespace-pre-wrap",
                mine ? "rounded-br-sm bg-primary text-primary-foreground" : m.sender_type === "consultant" ? "rounded-bl-sm bg-steel-soft" : "rounded-bl-sm border bg-card")}>
                {m.sender_type === "system" ? <AiText text={m.text} /> : m.text}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 border-t p-4">
        {error && <ErrorNote>{error}</ErrorNote>}
        {ticket.status === "escalated" ? (
          <form className="flex flex-col gap-2" onSubmit={e => { e.preventDefault(); send("reply"); }}>
            <textarea rows={2} value={text} onChange={e => setText(e.target.value)} aria-label="Your reply" placeholder="Reply to both sides…" className={cn(areaClass, "max-h-40 resize-none")}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send("reply"); } }} />
            <div className="flex justify-between gap-2">
              <Button variant="outline" onClick={() => openAssistant(`Draft a short reply to the escalated dispute between ${ticket.client_name} and ${ticket.consultant_name ?? "their consultant"}`)}><Sparkles />Draft with AI</Button>
              <Button type="submit" disabled={busy || !text.trim()}><Send />{busy ? "Sending…" : "Send"}</Button>
            </div>
          </form>
        ) : (
          <p className="text-[12.5px] text-muted-foreground">{ticket.status === "resolved" ? "This case has been resolved." : "The AI mediator is handling this case. You can reply once either side escalates it."}</p>
        )}
      </div>
    </div>
  );
}

function Disputes() {
  const router = useRouter();
  const selectedId = useSearchParams().get("t");
  const { tickets } = usePortalData();
  const selected = tickets.find(t => t.id === selectedId);
  const [status, setStatus] = useState<Ticket["status"]>(selected?.status ?? "escalated");
  const shown = tickets.filter(t => t.status === status);
  const waiting = tickets.filter(t => t.status === "escalated").length;
  const select = (id?: string) => router.replace(id ? `/admin/disputes?t=${id}` : "/admin/disputes", { scroll: false });

  return (
    <>
      <PageHead title="Disputes & Support" sub={waiting ? `${plural(waiting, "case")} escalated to the admin team.` : "No cases are waiting for the admin team."} />
      <div className="grid grid-cols-1 items-start gap-[22px] lg:grid-cols-[340px_minmax(0,1fr)]">
        <Panel className={cn("p-3 lg:h-[calc(100dvh-190px)] lg:min-h-[460px] lg:overflow-y-auto", selected && "max-lg:hidden")}>
          <div className="mb-2 pt-1">
            <Tabs label="Filter by status" value={status} onChange={setStatus} options={STATUSES.map(s => ({ value: s, label: ticketBadge(s).label, count: tickets.filter(t => t.status === s).length }))} />
          </div>
          {shown.length ? (
            <ul className="flex flex-col gap-1">
              {shown.map(t => (
                <li key={t.id}>
                  <button onClick={() => select(t.id)} aria-current={t.id === selectedId || undefined}
                    className={cn("w-full cursor-pointer rounded-[10px] p-2.5 text-left hover:bg-muted", t.id === selectedId && "bg-accent hover:bg-accent")}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-bold">{t.client_name}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{messageTime(t.updated_at)}</span>
                    </span>
                    <span className="block truncate text-[11.5px] text-muted-foreground">Raised by the {t.created_by_type} · {t.consultant_name ?? "No consultant"}</span>
                    {t.last_message && <span className="mt-1 line-clamp-2 text-[12px] text-muted-foreground">{t.last_message}</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="px-2 py-4 text-[12.5px] text-muted-foreground">No cases here.</p>}
        </Panel>
        {selected ? <CaseChat key={selected.id} ticket={selected} onBack={() => select()} /> : (
          <Panel className="flex h-[calc(100dvh-190px)] min-h-[460px] items-center justify-center max-lg:hidden">
            <Empty icon={MessageSquare} title="Choose a case">The conversation between the client, the consultant and the AI mediator opens here.</Empty>
          </Panel>
        )}
      </div>
    </>
  );
}

export default function DisputesPage() {
  return <Suspense><Disputes /></Suspense>;
}
