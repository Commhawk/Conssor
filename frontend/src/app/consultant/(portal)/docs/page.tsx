"use client";

import { FileText } from "lucide-react";
import { usePortalData } from "@/portals/consultant/components/PortalProvider";
import { Empty, IconTile, PageHead, Panel, Pill } from "@/portals/consultant/components/portal-ui";
import { buttonVariants } from "@/components/ui/button";
import { fileUrl } from "@/portals/consultant/lib/api";
import { buildDocuments } from "@/portals/consultant/lib/portal";

export default function DocsPage() {
  const { engagements } = usePortalData();
  const groups = engagements.map(e => ({ engagement: e, docs: buildDocuments([e]) })).filter(g => g.docs.length);

  return (
    <>
      <PageHead title="Documents" sub="Quotes and certificates for each client." />
      {groups.length === 0 && <Panel><Empty icon={FileText} title="No documents yet">Quotes and Non-Objection Certificates appear here once they&apos;re created.</Empty></Panel>}
      {groups.map(({ engagement: e, docs }) => (
        <Panel key={e.id} title={e.name} link={{ href: `/consultant/engagements/${e.id}`, label: "View project" }}>
          <div className="divide-y divide-border/60">
            {docs.map(d => (
              <div key={d.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <IconTile icon={FileText} tone="steel" size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold">{d.title}</div>
                  <div className="truncate text-[11.5px] text-muted-foreground">{d.meta}</div>
                </div>
                <Pill tone={d.badge.tone}>{d.badge.label}</Pill>
                <a href={fileUrl(d.path)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${d.title} for ${e.name}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Open</a>
              </div>
            ))}
          </div>
        </Panel>
      ))}
    </>
  );
}
