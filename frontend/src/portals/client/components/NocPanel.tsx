"use client";

import { useState } from "react";
import { FileSignature } from "lucide-react";
import Modal from "@/components/Modal";
import { usePortal } from "@/portals/client/components/PortalProvider";
import { SignatureNote } from "@/portals/client/components/QuoteActions";
import { ErrorNote, areaClass } from "@/portals/client/components/portal-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage, fileUrl, needsSignature, postJSON } from "@/portals/client/lib/api";
import type { Engagement } from "@/portals/client/lib/types";
import { cn } from "@/lib/utils";

/** Non-Objection Certificate: available once the quote is signed. Shows the next step for its current status. */
export default function NocPanel({ engagement: e, onDone }: { engagement: Engagement; onDone: () => void }) {
  const { client, refresh } = usePortal();
  const [open, setOpen] = useState(false);
  const [clauses, setClauses] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unsigned, setUnsigned] = useState(false);

  const bar = "flex flex-wrap items-center justify-between gap-3 border-t bg-accent px-4 py-3 text-[12.5px] text-muted-foreground";

  if (e.noc_status === "consultant_review") {
    return <div className={bar}>Your Non-Objection Certificate is with your consultant for review.</div>;
  }
  if (e.noc_status === "signed" && e.noc_document_url) {
    return (
      <div className={bar}>
        Your Non-Objection Certificate has been signed by both parties.
        <a href={fileUrl(e.noc_document_url)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm" })}>View certificate</a>
      </div>
    );
  }
  if (!e.direct_chat_unlocked || (e.noc_status !== "not_requested" && e.noc_status !== "pending")) return null;

  const submit = async () => {
    setBusy(true);
    setError("");
    setUnsigned(false);
    try {
      await postJSON(`/engagements/${e.id}/noc/generate/`, { clauses: clauses.trim(), client_id: client?.client_id });
      setOpen(false);
      setClauses("");
      await refresh();
      onDone();
    } catch (err) {
      if (needsSignature(err)) setUnsigned(true);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={bar}>
      Need a Non-Objection Certificate for this project?
      <Modal open={open} onOpenChange={next => { if (!busy) setOpen(next); }} title="Non-Objection Certificate"
        description="Describe the clauses you'd like. Your consultant reviews and signs it, using both of your saved signatures."
        trigger={<Button size="sm" variant="outline"><FileSignature />Create certificate</Button>}>
        <label htmlFor="noc-clauses" className="mb-1.5 block text-[12.5px] font-bold">Clauses</label>
        <textarea id="noc-clauses" value={clauses} onChange={ev => setClauses(ev.target.value)} className={cn(areaClass, "h-32")} placeholder="e.g. Both parties agree that…" />
        <div className="mt-3 flex flex-col gap-2">
          {unsigned && <SignatureNote action="create the certificate" />}
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" size="lg" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="lg" disabled={busy || !clauses.trim()} onClick={submit}>{busy ? "Sending…" : "Send to consultant"}</Button>
        </div>
      </Modal>
    </div>
  );
}
