"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import { usePortal } from "@/portals/client/components/PortalProvider";
import { ErrorNote, areaClass } from "@/portals/client/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/client/lib/api";
import type { Engagement } from "@/portals/client/lib/types";
import { cn } from "@/lib/utils";

export default function ReassignDialog({ engagement }: { engagement: Engagement }) {
  const { refresh } = usePortal();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await postJSON(`/engagements/${engagement.id}/request_reassignment/`, { reason: reason.trim() });
      setOpen(false);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={next => { if (!busy) setOpen(next); }} title="Request a different consultant"
      description={`${engagement.consultant?.full_name} will be unassigned, direct chat will close and any open quote will be archived while we find a new match.`}
      trigger={<button className="cursor-pointer text-[12px] font-semibold text-muted-foreground hover:text-rose-700">Request a different consultant</button>}>
      <label htmlFor="reassign-reason" className="mb-1.5 block text-[12.5px] font-bold">What should we know? <span className="font-medium text-muted-foreground">(optional)</span></label>
      <textarea id="reassign-reason" value={reason} onChange={e => setReason(e.target.value)} className={cn(areaClass, "h-24")} />
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" size="lg" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="destructive" size="lg" disabled={busy} onClick={submit}>{busy ? "Sending…" : "Request change"}</Button>
      </div>
    </Modal>
  );
}
