"use client";

import { useState } from "react";
import { CircleCheck, CircleDashed, CircleX, Clock, Upload } from "lucide-react";
import { usePortal, usePortalData } from "@/portals/consultant/components/PortalProvider";
import { ErrorNote, IconTile, PageHead, Panel, Pill, Ring } from "@/portals/consultant/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { errorMessage, uploadFile } from "@/portals/consultant/lib/api";
import { KYC_TYPES, missingKyc, type Tone } from "@/portals/consultant/lib/portal";

const DOC_STATUS = {
  missing:   { label: "Not uploaded", tone: "slate" as Tone, icon: CircleDashed },
  submitted: { label: "Under review", tone: "amber" as Tone, icon: Clock },
  verified:  { label: "Verified",     tone: "green" as Tone, icon: CircleCheck },
  rejected:  { label: "Rejected",     tone: "rose" as Tone,  icon: CircleX },
};

const OVERALL: Record<string, { label: string; tone: Tone; text: string }> = {
  pending:  { label: "Not started", tone: "slate", text: "Upload your documents to get verified and receive payouts." },
  partial:  { label: "In progress", tone: "amber", text: "We're reviewing what you've sent. Upload anything that's still missing." },
  verified: { label: "Verified",    tone: "green", text: "You're verified. There's nothing else to do." },
  flagged:  { label: "Needs attention", tone: "rose", text: "Something needs fixing. Check the rejected documents and upload them again." },
};

export default function KycPage() {
  const { user, refresh } = usePortal();
  const { profile } = usePortalData();
  const [uploading, setUploading] = useState("");
  const [failed, setFailed] = useState({ type: "", message: "" });

  const docs = KYC_TYPES.map(t => {
    const doc = profile.kyc_documents.find(d => d.type === t.type);
    const status = doc && doc.status in DOC_STATUS ? doc.status as keyof typeof DOC_STATUS : "missing";
    return { ...t, status, reason: status === "rejected" ? doc?.reason : null };
  });
  const verified = docs.filter(d => d.status === "verified").length;
  const pct = profile.kyc_status === "verified" ? 100 : Math.round((verified / docs.length) * 100);
  const overall = OVERALL[profile.kyc_status] ?? OVERALL.pending;
  const missing = missingKyc(profile);

  const upload = async (type: string, file: File) => {
    setUploading(type);
    setFailed({ type: "", message: "" });
    try {
      await uploadFile(`/consultant/${user?.consultant_id}/upload_kyc/`, file, { document_type: type });
      await refresh();
    } catch (err) {
      setFailed({ type, message: errorMessage(err) });
    } finally {
      setUploading("");
    }
  };

  return (
    <>
      <PageHead title="KYC & Compliance" sub="Verify your identity and bank details to receive payouts." />
      <div className="grid grid-cols-1 gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Your Documents" className="max-xl:order-2">
          <div className="divide-y divide-border/60">
            {docs.map(d => {
              const s = DOC_STATUS[d.status];
              // Once the account is verified, documents that were never needed don't have to be sent
              const canUpload = d.status === "missing" || d.status === "rejected";
              const optional = canUpload && profile.kyc_status === "verified";
              return (
                <div key={d.type} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <IconTile icon={s.icon} tone={s.tone} />
                    <div className="min-w-0 flex-1 basis-40">
                      <div className="text-[13.5px] font-bold">{d.name}</div>
                      <div className="text-[11.5px] text-muted-foreground">{d.detail}</div>
                    </div>
                    <Pill tone={s.tone}>{optional ? "Not required" : s.label}</Pill>
                    {canUpload && (
                      <label className={buttonVariants({ variant: optional ? "outline" : "default", className: "has-focus-visible:ring-3 has-focus-visible:ring-ring/50" })}>
                        <Upload />{uploading === d.type ? "Uploading…" : "Upload"}
                        <input type="file" accept="image/*,.pdf" aria-label={`Upload ${d.name}`} className="sr-only" disabled={!!uploading} onChange={e => { const file = e.target.files?.[0]; if (file) upload(d.type, file); e.target.value = ""; }} />
                      </label>
                    )}
                  </div>
                  {d.status === "rejected" && <p className="mt-2 text-[12.5px] font-semibold text-rose-700">{d.reason || "This document couldn't be accepted."}</p>}
                  {failed.type === d.type && <div className="mt-2"><ErrorNote>{failed.message}</ErrorNote></div>}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Verification">
          <div className="flex items-center gap-4 xl:flex-col xl:py-3 xl:text-center">
            <Ring value={pct} className="size-20 p-2.5 xl:size-32 xl:p-3.5 [&>span]:text-base xl:[&>span]:text-2xl" />
            <div>
              <Pill tone={overall.tone}>{overall.label}</Pill>
              <p className="mt-2 text-[12.5px] text-muted-foreground">{overall.text}</p>
              {missing.length > 0 && <p className="mt-1 text-[12.5px] font-bold">{missing.length} document{missing.length > 1 ? "s" : ""} to upload</p>}
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
