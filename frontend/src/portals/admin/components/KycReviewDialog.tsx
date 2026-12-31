"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import Modal from "@/components/Modal";
import { usePortal } from "@/portals/admin/components/PortalProvider";
import { ErrorNote, Field, FormField, Pill, areaClass } from "@/portals/admin/components/portal-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage, fileUrl, postJSON } from "@/portals/admin/lib/api";
import { formatDate } from "@/lib/format";
import { daysAgo, kycBadge, kycType, type KycItem } from "@/portals/admin/lib/portal";

export default function KycReviewDialog({ item: { doc, consultant, days } }: { item: KycItem }) {
  const { refresh } = usePortal();
  const [open, setOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const waiting = doc.status === "submitted";

  const review = async (action: "approve" | "reject") => {
    setBusy(true);
    setError("");
    try {
      await postJSON("/admin/review_kyc/", { document_id: doc.id, action, reason: reason.trim() });
      await refresh();
      setOpen(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={o => { setOpen(o); setRejecting(false); setReason(""); setError(""); }}
      trigger={<Button size="sm" variant={waiting ? "default" : "outline"}>{waiting ? "Review" : "View"}</Button>}
      title={kycType(doc.type)} description={consultant.full_name}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Submitted">{formatDate(doc.submitted_at)} ({daysAgo(days)})</Field>
          <Field label="Status"><Pill tone={kycBadge(doc.status).tone}>{kycBadge(doc.status).label}</Pill></Field>
        </div>
        {doc.status === "rejected" && doc.rejection_reason && <Field label="Reason for rejecting">{doc.rejection_reason}</Field>}
        {doc.url
          ? <a href={fileUrl(doc.url)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><ExternalLink />Open the document</a>
          : <p className="text-[12.5px] text-muted-foreground">No file was attached.</p>}
        {rejecting && (
          <FormField label="What needs to change?">
            <textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="The consultant sees this when they upload again." className={areaClass} />
          </FormField>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        {rejecting ? (
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejecting(false)}>Back</Button>
            <Button variant="destructive" disabled={busy || !reason.trim()} onClick={() => review("reject")}>{busy ? "Rejecting…" : "Reject document"}</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            {doc.status !== "rejected" && <Button variant="outline" disabled={busy} onClick={() => setRejecting(true)}>Reject</Button>}
            {doc.status !== "verified" && <Button disabled={busy} onClick={() => review("approve")}>{busy ? "Saving…" : "Approve"}</Button>}
          </div>
        )}
      </div>
    </Modal>
  );
}
