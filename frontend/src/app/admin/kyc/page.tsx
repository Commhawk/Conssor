"use client";

import { useState } from "react";
import { FileText, ShieldCheck } from "lucide-react";
import KycReviewDialog from "@/portals/admin/components/KycReviewDialog";
import { usePortalData } from "@/portals/admin/components/PortalProvider";
import { Empty, IconTile, PageHead, Panel, Pill, Tabs } from "@/portals/admin/components/portal-ui";
import { plural } from "@/lib/format";
import { buildKycItems, daysAgo, kycBadge, kycType, waitingKyc } from "@/portals/admin/lib/portal";

const STATUSES = ["submitted", "verified", "rejected"];

export default function KycPage() {
  const { consultants } = usePortalData();
  const [status, setStatus] = useState("submitted");
  const items = buildKycItems(consultants);
  const waiting = waitingKyc(consultants);
  const shown = items.filter(k => k.doc.status === status);

  return (
    <>
      <PageHead title="KYC Review" sub={waiting.length ? `${plural(waiting.length, "document")} waiting. The oldest was submitted ${daysAgo(waiting[0].days)}.` : "No documents are waiting for review."} />
      <Panel>
        <div className="mb-2">
          <Tabs label="Filter by status" value={status} onChange={setStatus} options={STATUSES.map(s => ({
            value: s, label: kycBadge(s).label, count: items.filter(k => k.doc.status === s).length,
          }))} />
        </div>
        {shown.length ? (
          <ul className="divide-y divide-border/60">
            {shown.map(item => (
              <li key={item.doc.id} className="flex items-center gap-3 py-3 last:pb-0">
                <IconTile icon={FileText} tone="ink" />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold">{item.consultant.full_name} — {kycType(item.doc.type)}</div>
                  <div className="text-[11.5px] text-muted-foreground">Submitted {daysAgo(item.days)}{item.doc.status === "rejected" && item.doc.rejection_reason && ` · ${item.doc.rejection_reason}`}</div>
                </div>
                <Pill tone={kycBadge(item.doc.status).tone} className="max-sm:hidden">{kycBadge(item.doc.status).label}</Pill>
                <KycReviewDialog item={item} />
              </li>
            ))}
          </ul>
        ) : <Empty icon={ShieldCheck} title={status === "submitted" ? "The queue is empty" : "Nothing here"}>{status === "submitted" ? "New documents appear here when a consultant uploads them." : undefined}</Empty>}
      </Panel>
    </>
  );
}
