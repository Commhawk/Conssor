"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { FileText, Lock, MessageSquare, Search, Send, Sparkles } from "lucide-react";
import AiText from "@/components/AiText";
import NocPanel from "@/portals/client/components/NocPanel";
import QuoteActions from "@/portals/client/components/QuoteActions";
import { usePortal, usePortalData } from "@/portals/client/components/PortalProvider";
import { Avatar, Empty, ErrorNote, PageHead, Panel, fieldClass } from "@/portals/client/components/portal-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage, fileUrl, postJSON } from "@/portals/client/lib/api";
import { messageTime, money } from "@/lib/format";
import { currentQuote, projectTitle, quoteWeeks } from "@/portals/client/lib/portal";
import type { ChatMessage, Engagement } from "@/portals/client/lib/types";
import { cn } from "@/lib/utils";

type Thread = "ai" | "direct";

const FILE_PATH = /(\/media\/(?:quotes\/(?:signed_)?quote_[\w-]+\.pdf|noc\/noc_[\w-]+\.html)(?:\?t=[\w:-]+)?)/g;

/** Message text, with any quote or certificate path in it shown as a file link. */
function MessageBody({ message: m }: { message: ChatMessage }) {
  return m.text.split(FILE_PATH).map((part, i) => i % 2 ? (
    <a key={i} href={fileUrl(part)} target="_blank" rel="noopener noreferrer" className="my-1.5 flex w-fit items-center gap-2 rounded-lg border bg-card px-3 py-2 text-[12.5px] font-bold text-primary-hover hover:border-primary/40">
      <FileText className="size-4" />{part.includes("/noc/") ? "Non-Objection Certificate" : part.includes("signed_") ? "Signed quote (PDF)" : "Quote (PDF)"}
    </a>
  ) : m.sender_type === "system_ai" ? <AiText key={i} text={part} /> : part);
}

function Conversation({ engagement: e, thread, onThread }: { engagement: Engagement; thread: Thread; onThread: (t: Thread) => void }) {
  const { client, threads, loadThread, markRead, refresh, unread } = usePortal();
  const [text, setText] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const isAi = thread === "ai";
  const locked = !isAi && !e.direct_chat_unlocked;
  const loaded = threads[e.id];
  const messages = loaded?.filter(m => !!m.is_ai_thread === isAi);
  const count = messages?.length;
  const quote = currentQuote(e);
  const showQuote = isAi && quote && (quote.status === "sent_to_client" || quote.status === "negotiating");
  const name = e.consultant?.full_name ?? "Consultant";

  useEffect(() => {
    const load = () => loadThread(e.id).catch(() => {});
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [e.id, loadThread]);

  // A new AI-thread message usually means the quote or certificate changed
  const aiCount = loaded?.filter(m => m.is_ai_thread).length;
  const seenAi = useRef(aiCount);
  useEffect(() => {
    if (seenAi.current !== undefined && aiCount !== undefined && aiCount !== seenAi.current) refresh();
    seenAi.current = aiCount;
  }, [aiCount, refresh]);

  useEffect(() => {
    if (count === undefined) return;
    if (!isAi) markRead(e.id);
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [count, e.id, isAi, markRead, pending, showQuote]);

  const send = async () => {
    const body = text.trim();
    if (!body || pending || !client || locked) return;
    setText("");
    setPending(body);
    setError("");
    try {
      await postJSON(`/engagements/${e.id}/messages/${isAi ? "ai_chat" : "send"}/`, {
        text: body,
      });
    } catch (err) {
      setError(errorMessage(err));
      setText(body);
    }
    await loadThread(e.id).catch(() => {});
    setPending("");
  };

  const tab = (value: Thread, label: string, icon: React.ReactNode, badge = 0) => (
    <button role="tab" aria-selected={thread === value} onClick={() => onThread(value)}
      className={cn("flex cursor-pointer items-center gap-1.5 border-b-2 border-transparent px-1 pb-2.5 text-[12.5px] font-bold text-muted-foreground hover:text-foreground", thread === value && "border-primary text-primary-hover hover:text-primary-hover")}>
      {icon}{label}
      {badge > 0 && <span className="rounded-full bg-rose-100 px-1.5 text-[10.5px] font-extrabold text-rose-700">{badge}</span>}
    </button>
  );

  return (
    <>
      <div className="border-b px-4 pt-4">
        <div className="mb-3 flex items-center gap-3">
          <Avatar name={name} className="size-10 text-[13px]" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[13.5px]">{name}</h2>
            <p className="truncate text-[11.5px] text-muted-foreground">{projectTitle(e)}</p>
          </div>
          <Link href={`/client/engagements/${e.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>View project</Link>
        </div>
        <div role="tablist" aria-label="Conversation" className="flex gap-5">
          {tab("ai", "AI Mediator", <Sparkles className="size-3.5" />)}
          {tab("direct", "Direct chat", e.direct_chat_unlocked ? <MessageSquare className="size-3.5" /> : <Lock className="size-3.5" />, isAi ? unread[e.id] : 0)}
        </div>
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto bg-background p-5" aria-live="polite">
        {locked && count === 0 ? (
          <div className="m-auto"><Empty icon={Lock} title="Direct chat is locked">It opens once you accept and sign the quote. Until then, use the AI Mediator to ask about pricing or scope.</Empty></div>
        ) : count === 0 && !pending && !showQuote && (
          <div className="m-auto">
            {isAi ? <Empty icon={Sparkles} title="Ask the AI Mediator">It can explain your quote, check the pricing or send you the document.</Empty>
              : <Empty icon={MessageSquare} title="No messages yet">Say hello to {name} to get started.</Empty>}
          </div>
        )}
        {[...(messages ?? []), ...(pending ? [{ id: "pending", sender_type: "client", text: pending, created_at: "" }] : [])].map(m => {
          const mine = m.sender_type === "client";
          return (
            <div key={m.id} className={cn("flex max-w-[78%] flex-col", mine ? "items-end self-end" : "items-start self-start")}>
              <div className={cn("rounded-xl px-3.5 py-2.5 text-[13px] break-words whitespace-pre-wrap", mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-card")}><MessageBody message={m} /></div>
              <span className="mt-1 text-[10.5px] text-muted-foreground">{m.created_at ? messageTime(m.created_at) : "Sending…"}</span>
            </div>
          );
        })}
        {pending && isAi && <p className="animate-pulse text-[12.5px] text-muted-foreground">AI Mediator is replying…</p>}
        {showQuote && (
          <div className="w-full max-w-[560px] self-start rounded-xl border border-accent-line bg-accent p-4">
            <p className="mb-3 text-[13px]">
              <strong>Quote for {projectTitle(e)}</strong><br />
              {money(quote.final_price)}{quoteWeeks(quote) && ` over ${quoteWeeks(quote)} weeks`}
            </p>
            <QuoteActions key={quote.id + quote.status} quote={quote} onDone={() => loadThread(e.id).catch(() => {})} />
          </div>
        )}
      </div>

      {isAi && <NocPanel engagement={e} onDone={() => loadThread(e.id).catch(() => {})} />}

      <form className="flex flex-col gap-2 border-t p-4" onSubmit={ev => { ev.preventDefault(); send(); }}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex gap-2">
          <input value={text} onChange={ev => setText(ev.target.value)} disabled={locked} aria-label={isAi ? "Message the AI Mediator" : `Message ${name}`}
            placeholder={locked ? "Locked until the quote is signed" : isAi ? "Ask about your quote…" : `Message ${name}…`} className={cn(fieldClass, "disabled:opacity-60")} />
          <Button type="submit" className="size-10 p-0" aria-label="Send" disabled={locked || !!pending || !text.trim()}><Send /></Button>
        </div>
      </form>
    </>
  );
}

function Messages() {
  const router = useRouter();
  const params = useSearchParams();
  const { threads, unread } = usePortal();
  const { engagements } = usePortalData();
  const [query, setQuery] = useState("");

  const conversations = engagements.filter(e => e.consultant);
  const selected = conversations.find(e => e.id === params.get("e")) ?? conversations[0];
  // Before the quote is signed the AI Mediator is the only open line
  const requested = params.get("t");
  const thread: Thread = requested === "ai" || requested === "direct" ? requested : selected?.direct_chat_unlocked ? "direct" : "ai";
  const q = query.trim().toLowerCase();
  const visible = conversations.filter(e => `${e.consultant?.full_name} ${e.title} ${e.scope.join(" ")}`.toLowerCase().includes(q));

  const show = (id: string, t?: Thread) => router.replace(`/client/messages?e=${id}${t ? `&t=${t}` : ""}`, { scroll: false });

  return (
    <>
      <PageHead title="Messages" sub="Review quotes with the AI Mediator and talk directly with your consultants." />
      {!selected ? (
        <Panel><Empty icon={MessageSquare} title="No conversations yet">You can message your consultant as soon as they&apos;re assigned.</Empty></Panel>
      ) : (
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border bg-card lg:h-[calc(100dvh-210px)] lg:min-h-[480px] lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="flex min-h-0 flex-col max-lg:max-h-60 max-lg:border-b lg:border-r">
            <div className="relative border-b p-3">
              <Search className="pointer-events-none absolute top-1/2 left-6 size-[15px] -translate-y-1/2 text-muted-foreground" />
              <input value={query} onChange={e => setQuery(e.target.value)} aria-label="Search conversations" placeholder="Search conversations…" className={cn(fieldClass, "h-9 pl-9")} />
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {visible.length === 0 && <p className="p-3 text-[12.5px] text-muted-foreground">No matching conversations.</p>}
              {visible.map(e => {
                const last = threads[e.id]?.at(-1);
                const active = e.id === selected.id;
                return (
                  <button key={e.id} onClick={() => show(e.id)} aria-current={active ? "true" : undefined}
                    className={cn("flex w-full cursor-pointer gap-2.5 rounded-[10px] p-2.5 text-left hover:bg-muted", active && "bg-accent hover:bg-accent")}>
                    <Avatar name={e.consultant!.full_name} className="size-[34px] text-[11px]" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="truncate text-[12.5px] font-bold">{e.consultant!.full_name}</span>
                        {last && <span className="ml-auto shrink-0 text-[10.5px] text-muted-foreground">{messageTime(last.created_at)}</span>}
                      </span>
                      <span className="block truncate text-[11px] font-semibold text-muted-foreground">{projectTitle(e)}</span>
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[11.5px] text-muted-foreground">{!last ? "No messages yet" : last.sender_type === "system_ai" ? <>AI: <AiText text={last.text.replace(FILE_PATH, "")} /></> : `${last.sender_type === "client" ? "You: " : ""}${last.text}`}</span>
                        {!!unread[e.id] && <span className="ml-auto rounded-full bg-rose-100 px-1.5 text-[10.5px] font-extrabold text-rose-700">{unread[e.id]}</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex min-h-0 min-w-0 flex-col max-lg:h-[70dvh]"><Conversation key={`${selected.id}-${thread}`} engagement={selected} thread={thread} onThread={t => show(selected.id, t)} /></div>
        </div>
      )}
    </>
  );
}

export default function MessagesPage() {
  return <Suspense><Messages /></Suspense>;
}
