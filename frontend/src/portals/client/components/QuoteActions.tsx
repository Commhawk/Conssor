"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { usePortal } from "@/portals/client/components/PortalProvider";
import { ErrorNote, areaClass } from "@/portals/client/components/portal-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage, needsSignature, postJSON } from "@/portals/client/lib/api";
import type { Quote } from "@/portals/client/lib/types";
import { cn } from "@/lib/utils";

export function SignatureNote({ action }: { action: string }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-100 px-3 py-2 text-[12.5px] font-semibold text-amber-700">
      <span className="flex-1 basis-48">Upload your signature first, then come back to {action}.</span>
      <Link href="/client/profile#signature" className={buttonVariants({ variant: "outline", size: "sm" })}>Add signature</Link>
    </div>
  );
}

/** Accept, amend or reject. Only a quote that is waiting on the client can be acted on. */
export default function QuoteActions({ quote, onDone }: { quote: Pick<Quote, "id" | "status">; onDone?: () => void }) {
  const { client, refresh } = usePortal();
  const [mode, setMode] = useState<"accept" | "amend" | "reject" | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unsigned, setUnsigned] = useState(false);

  if (quote.status === "negotiating") {
    return <p className="text-[12.5px] text-muted-foreground">Your amendment request is with your consultant. You&apos;ll see an update once they respond.</p>;
  }
  if (quote.status !== "sent_to_client") return null;

  const open = (next: typeof mode) => { setMode(next); setText(""); setError(""); setUnsigned(false); };

  const submit = async () => {
    setBusy(true);
    setError("");
    setUnsigned(false);
    try {
      if (mode === "accept") await postJSON(`/quotes/${quote.id}/accept/`, {});
      if (mode === "amend") await postJSON(`/quotes/${quote.id}/request_amendment/`, { amendment_text: text.trim(), client_id: client?.client_id });
      if (mode === "reject") await postJSON(`/quotes/${quote.id}/reject/`, { reason: text.trim(), client_id: client?.client_id });
      setMode(null);
      await refresh();
      onDone?.();
    } catch (err) {
      if (needsSignature(err)) setUnsigned(true);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      {mode === null ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => open("accept")}><Check />Accept quote</Button>
          <Button variant="outline" onClick={() => open("amend")}>Request a change</Button>
          <Button variant="outline" className="text-rose-700 hover:text-rose-700" onClick={() => open("reject")}>Reject</Button>
        </div>
      ) : (
        <>
          {mode === "accept" ? (
            <p className="text-[12.5px] font-semibold">This signs the quote with your saved signature and opens direct chat with your consultant.</p>
          ) : (
            <textarea autoFocus value={text} onChange={e => setText(e.target.value)} className={cn(areaClass, "h-20")}
              aria-label={mode === "amend" ? "What would you like changed?" : "Reason for rejecting"}
              placeholder={mode === "amend" ? "Describe what you'd like changed: price, timeline or scope" : "Why are you rejecting this quote? (optional)"} />
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || (mode === "amend" && !text.trim())} onClick={submit}>
              {busy ? "Submitting…" : mode === "accept" ? "Sign and accept" : mode === "amend" ? "Send request" : "Reject quote"}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => open(null)}>Cancel</Button>
          </div>
        </>
      )}
      {unsigned && <SignatureNote action="accept the quote" />}
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  );
}
