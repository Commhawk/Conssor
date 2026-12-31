"use client";

import { useState } from "react";
import { UserRoundPlus } from "lucide-react";
import Modal from "@/components/Modal";
import { usePortal, usePortalData } from "@/portals/admin/components/PortalProvider";
import { Avatar, ErrorNote, Pill } from "@/portals/admin/components/portal-ui";
import { Button } from "@/components/ui/button";
import { errorMessage, postJSON } from "@/portals/admin/lib/api";
import { plural } from "@/lib/format";
import { availabilityBadge, isClosed, projectTitle, verificationBadge } from "@/portals/admin/lib/portal";
import type { Consultant, Engagement } from "@/portals/admin/lib/types";

/** Shared words between the project and a consultant's expertise, to list likely matches first. */
function overlap(e: Engagement, c: Consultant) {
  const wanted = new Set([e.domain ?? "", ...e.scope].join(" ").toLowerCase().match(/[a-z]{4,}/g));
  return new Set(c.expertise.join(" ").toLowerCase().match(/[a-z]{4,}/g)?.filter(w => wanted.has(w))).size;
}

export default function AssignDialog({ engagement, size }: { engagement: Engagement; size?: "sm" }) {
  const { refresh } = usePortal();
  const { consultants, engagements } = usePortalData();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = (c: Consultant) => engagements.filter(e => e.consultant_id === c.id && !isClosed(e)).length;
  const options = consultants
    .map(c => ({ c, match: overlap(engagement, c), load: load(c) }))
    .sort((a, b) => Number(b.c.status === "available") - Number(a.c.status === "available") || b.match - a.match || a.load - b.load);

  const assign = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await postJSON("/admin/projects/assign/", { engagement_id: engagement.id, consultant_id: selected });
      await refresh();
      setOpen(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={o => { setOpen(o); setSelected(""); setError(""); }} wide
      trigger={<Button size={size}><UserRoundPlus />Assign consultant</Button>}
      title="Assign a consultant" description={`${projectTitle(engagement)} · ${engagement.client_name}`}>
      <form onSubmit={assign} className="flex flex-col gap-4">
        {engagement.reassign_requested && (
          <p className="rounded-lg bg-amber-100 px-3 py-2 text-[12.5px] text-amber-700"><strong>The client asked for someone else.</strong> {engagement.reassign_reason || "No reason given."}</p>
        )}
        <fieldset className="-m-1 flex max-h-[46dvh] flex-col gap-2 overflow-y-auto p-1">
          <legend className="sr-only">Consultant</legend>
          {options.map(({ c, match, load }) => (
            <label key={c.id} className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 rounded-[13px] border px-3.5 py-2.5 hover:border-primary/40 has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
              <input type="radio" name="consultant" className="sr-only" checked={selected === c.id} onChange={() => setSelected(c.id)} />
              <Avatar name={c.full_name} className="size-9 text-xs" />
              <span className="min-w-0 flex-1 basis-44">
                <span className="block text-[13px] font-extrabold">{c.full_name}{match > 0 && <span className="ml-2 text-[11px] font-bold text-primary-hover">Expertise match</span>}</span>
                <span className="block text-[11.5px] text-muted-foreground">{c.expertise.join(", ") || "No expertise listed"} · {plural(load, "open project")}</span>
              </span>
              <span className="flex flex-wrap gap-1.5">
                <Pill tone={availabilityBadge(c.status).tone}>{availabilityBadge(c.status).label}</Pill>
                <Pill tone={verificationBadge(c.kyc).tone}>{verificationBadge(c.kyc).label}</Pill>
              </span>
            </label>
          ))}
        </fieldset>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={!selected || busy}>{busy ? "Assigning…" : "Assign"}</Button>
        </div>
      </form>
    </Modal>
  );
}
