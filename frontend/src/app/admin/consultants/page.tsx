"use client";

import { useState } from "react";
import { Star, UserRoundCheck } from "lucide-react";
import KycReviewDialog from "@/portals/admin/components/KycReviewDialog";
import { usePortalData } from "@/portals/admin/components/PortalProvider";
import { Avatar, Empty, Field, PageHead, Panel, Pill, SearchBox, Tabs, Tag, targetClass } from "@/portals/admin/components/portal-ui";
import { plural } from "@/lib/format";
import { availabilityBadge, buildKycItems, isClosed, kycBadge, kycType, verificationBadge } from "@/portals/admin/lib/portal";
import { cn } from "@/lib/utils";

const VERIFICATION = ["pending", "partial", "verified", "flagged"];

export default function ConsultantsPage() {
  const { consultants, engagements } = usePortalData();
  const [kyc, setKyc] = useState("all");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = consultants
    .filter(c => kyc === "all" || c.kyc === kyc)
    .filter(c => [c.full_name, c.email, ...c.expertise].join(" ").toLowerCase().includes(q));
  const available = consultants.filter(c => c.status === "available").length;

  return (
    <>
      <PageHead title="Consultants" sub={`${plural(consultants.length, "consultant")}, ${available} available for new projects.`}>
        <SearchBox value={query} onChange={setQuery} label="Search consultants" />
      </PageHead>
      <Tabs label="Filter by verification" value={kyc} onChange={setKyc} options={[
        { value: "all", label: "All", count: consultants.length },
        ...VERIFICATION.map(s => ({ value: s, label: verificationBadge(s).label, count: consultants.filter(c => c.kyc === s).length })),
      ]} />
      {shown.length ? (
        <div className="grid grid-cols-1 gap-[22px] lg:grid-cols-2">
          {shown.map(c => {
            const docs = buildKycItems([c]);
            return (
              <article key={c.id} id={c.id} className={cn("flex min-w-0 flex-col rounded-2xl border bg-card p-5", targetClass)}>
                <div className="flex items-start gap-3">
                  <Avatar name={c.full_name} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[14.5px]">{c.full_name}</h2>
                    <a href={`mailto:${c.email}`} className="block break-words text-[12px] text-muted-foreground hover:text-primary-hover hover:underline">{c.email}</a>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <Pill tone={availabilityBadge(c.status).tone}>{availabilityBadge(c.status).label}</Pill>
                    <Pill tone={verificationBadge(c.kyc).tone}>{verificationBadge(c.kyc).label}</Pill>
                  </div>
                </div>
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {c.expertise.length ? c.expertise.map(x => <Tag key={x}>{x}</Tag>) : <span className="text-[12px] text-muted-foreground">No expertise listed</span>}
                </div>
                <div className="my-4 grid grid-cols-3 gap-3">
                  <Field label="Open projects">{String(engagements.filter(e => e.consultant_id === c.id && !isClosed(e)).length)}</Field>
                  <Field label="Rating">{c.rating > 0 && <span className="flex items-center gap-1">{c.rating.toFixed(1)}<Star className="size-3.5 fill-amber-400 text-amber-400" /></span>}</Field>
                  <Field label="Experience">{c.years_experience !== null && plural(c.years_experience, "year")}</Field>
                </div>
                <div className="border-t pt-3">
                  <h3 className="mb-1 text-[12.5px]">KYC documents</h3>
                  {docs.length ? (
                    <ul className="divide-y divide-border/60">
                      {docs.map(item => (
                        <li key={item.doc.id} className="flex items-center gap-2.5 py-2 last:pb-0">
                          <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-muted-foreground">{kycType(item.doc.type)}</span>
                          <Pill tone={kycBadge(item.doc.status).tone}>{kycBadge(item.doc.status).label}</Pill>
                          <KycReviewDialog item={item} />
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-[12.5px] text-muted-foreground">Nothing uploaded yet.</p>}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Panel><Empty icon={UserRoundCheck} title={consultants.length ? "No consultants match" : "No consultants yet"}>{consultants.length ? "Try another filter or search." : "Consultants appear here once they apply."}</Empty></Panel>
      )}
    </>
  );
}
