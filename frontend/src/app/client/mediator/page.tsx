"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, BriefcaseBusiness, CalendarDays, Send, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import AiText from "@/components/AiText";
import { usePortal, usePortalData } from "@/portals/client/components/PortalProvider";
import { Empty, ErrorNote, IconTile, PageHead, Panel, Pill, fieldClass } from "@/portals/client/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/client/lib/api";
import { projectTitle, type Tone } from "@/portals/client/lib/portal";
import type { ChatMessage, DisputeTicket, Engagement } from "@/portals/client/lib/types";
import { cn } from "@/lib/utils";

interface Case { ticket: DisputeTicket; messages: ChatMessage[] }

const TICKET_TONE: Record<string, Tone> = { open: "brass", escalated: "amber", resolved: "green" };

const SENDER: Record<string, string> = { client: "You", admin: "CONSSOR support", system: "AI Mediator", consultant: "Consultant" };

function CaseChat({ engagement, initial, reload, onClose }: {
  engagement: Engagement;
  initial: Case;
  reload: () => Promise<Case>;
  onClose: () => void;
}) {
  const { client } = usePortal();
  const [{ ticket, messages }, setCase] = useState(initial);
  const [text, setText] = useState("");
  const [pending, setPending] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [messages, pending]);

  /** Runs an action, then reloads the case even on failure: the server may have saved the message. */
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
    try {
      setCase(await reload());
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending("");
    setBusy(false);
  };

  const send = () => {
    const body = text.trim();
    if (!body || busy) return;
    setText("");
    setPending(body);
    run(() => postJSON("/ai_mediator/send_message/", { ticket_id: ticket.id, sender_type: "client", sender_id: client?.client_id, text: body }));
  };

  const escalate = () => {
    setConfirming(false);
    run(() => postJSON("/ai_mediator/escalate/", { ticket_id: ticket.id }));
  };

  return (
    <div className="flex h-[calc(100dvh-210px)] min-h-[440px] flex-col overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center gap-3 border-b p-4">
        <Button variant="outline" size="icon" onClick={onClose} aria-label="Back to projects"><ArrowLeft /></Button>
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="truncate text-[13.5px]">{projectTitle(engagement)}</h2>
          <Pill tone={TICKET_TONE[ticket.status] ?? "slate"} className="capitalize">{ticket.status}</Pill>
        </div>
        {ticket.status === "open" && (confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] font-semibold">Hand this to our support team?</span>
            <Button size="sm" onClick={escalate}>Escalate</Button>
            <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="outline" disabled={busy} onClick={() => setConfirming(true)}><TriangleAlert />Escalate to Admin</Button>
        ))}
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-3.5 overflow-y-auto bg-background p-5" aria-live="polite">
        {[...messages, ...(pending ? [{ id: "pending", sender_type: "client", text: pending }] : [])].map(m => {
          const mine = m.sender_type === "client";
          return (
            <div key={m.id} className={cn("flex max-w-[78%] flex-col", mine ? "items-end self-end" : "items-start self-start")}>
              <span className="mb-1 flex items-center gap-1 text-[10.5px] font-semibold text-muted-foreground">
                {m.sender_type === "system" && <Sparkles className="size-3 text-primary" />}
                {m.sender_type === "admin" && <ShieldCheck className="size-3 text-steel" />}
                {SENDER[m.sender_type] ?? m.sender_type}
              </span>
              <div className={cn("rounded-xl px-3.5 py-2.5 text-[13px] break-words whitespace-pre-wrap",
                mine ? "rounded-br-sm bg-primary text-primary-foreground" : m.sender_type === "admin" ? "rounded-bl-sm bg-steel-soft" : "rounded-bl-sm border bg-card")}>{m.sender_type === "system" ? <AiText text={m.text} /> : m.text}</div>
            </div>
          );
        })}
        {pending && ticket.status === "open" && <p className="animate-pulse text-[12.5px] text-muted-foreground">AI Mediator is replying…</p>}
      </div>

      <div className="flex flex-col gap-2 border-t p-4">
        {error && <ErrorNote>{error}</ErrorNote>}
        {ticket.status === "resolved" ? <p className="text-[12.5px] text-muted-foreground">This case has been resolved.</p> : (
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); send(); }}>
            <input value={text} onChange={e => setText(e.target.value)} aria-label="Your message" placeholder="Describe the issue…" className={fieldClass} />
            <Button type="submit" className="size-10 p-0" aria-label="Send" disabled={busy || !text.trim()}><Send /></Button>
          </form>
        )}
      </div>
    </div>
  );
}

function Mediator() {
  const preselected = useSearchParams().get("e");
  const { client } = usePortal();
  const { engagements } = usePortalData();
  const [selectedId, setSelectedId] = useState(preselected ?? "");
  const [current, setCurrent] = useState<Case | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const selected = engagements.find(e => e.id === selectedId);

  const loadCase = () => postJSON<Case>("/ai_mediator/get_or_create/", {
    engagement_id: selectedId, user_type: "client", user_id: client?.client_id,
  });

  const start = async () => {
    setLoading(true);
    setError("");
    try {
      setCurrent(await loadCase());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageHead title="Mediator / Disputes" sub="Our AI mediator helps first. You can escalate to a person at any time." />
      {current && selected ? (
        <CaseChat engagement={selected} initial={current} reload={loadCase} onClose={() => setCurrent(null)} />
      ) : (
        <Panel title="Which project is this about?">
          {engagements.length === 0 ? (
            <Empty icon={CalendarDays} title="No engagements yet">You can open a case once you have a project with us.</Empty>
          ) : (
            <>
              <fieldset className="mb-4 flex flex-col gap-2.5">
                <legend className="sr-only">Project</legend>
                {engagements.map(e => (
                  <label key={e.id} className="flex cursor-pointer items-center gap-3 rounded-[13px] border px-4 py-3 hover:border-primary/40 has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
                    <input type="radio" name="engagement" className="sr-only" checked={e.id === selectedId} onChange={() => setSelectedId(e.id)} />
                    <IconTile icon={BriefcaseBusiness} tone="brass" />
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-extrabold">{projectTitle(e)}</span>
                      <span className="block text-[11.5px] text-muted-foreground">{e.consultant ? `With ${e.consultant.full_name}` : "Consultant being matched"} · ID {e.id.slice(0, 8).toUpperCase()}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
              <Button size="lg" onClick={start} disabled={!selected || loading}>{loading ? "Opening…" : "Open case"}</Button>
            </>
          )}
        </Panel>
      )}
    </>
  );
}

export default function MediatorPage() {
  return <Suspense><Mediator /></Suspense>;
}
