"use client";

import { useState } from "react";
import { LogOut, Upload } from "lucide-react";
import { usePortal, usePortalData } from "@/portals/client/components/PortalProvider";
import { Avatar, ErrorNote, Field, PageHead, Panel, Tag } from "@/portals/client/components/portal-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage, fileUrl, uploadFile } from "@/portals/client/lib/api";
import { formatDate } from "@/lib/format";

function SignaturePanel() {
  const { client, refresh } = usePortal();
  const { profile } = usePortalData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const upload = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      await uploadFile(`/client/${client?.client_id}/signature/upload/`, file);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Signature">
      <div id="signature" className="flex scroll-mt-32 flex-wrap items-center gap-5">
        {profile.signature_image && (
          // eslint-disable-next-line @next/next/no-img-element -- user upload served by the API host
          <img src={fileUrl(profile.signature_image)} alt="Your signature" className="h-20 max-w-60 rounded-[10px] border bg-white object-contain p-2" />
        )}
        <div className="min-w-0 flex-1 basis-64">
          <p className="mb-3 max-w-[70ch] text-[13px] text-muted-foreground">Used to sign the quotes you accept and Non-Objection Certificates. Upload it once and it&apos;s applied wherever you sign.</p>
          <label className={buttonVariants({ variant: profile.signature_image ? "outline" : "default", className: "has-focus-visible:ring-3 has-focus-visible:ring-ring/50" })}>
            <Upload />{busy ? "Uploading…" : profile.signature_image ? "Replace signature" : "Upload signature"}
            <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) upload(file); e.target.value = ""; }} />
          </label>
          {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
        </div>
      </div>
    </Panel>
  );
}

export default function ProfilePage() {
  const { logout } = usePortal();
  const { profile: p } = usePortalData();

  return (
    <>
      <PageHead title="Profile" sub="Your account details and the project you submitted.">
        <Button variant="outline" onClick={logout}><LogOut />Log out</Button>
      </PageHead>

      <Panel>
        <div className="mb-5 flex items-center gap-3">
          <Avatar name={p.contact_name || p.organization_name} tone="ink" />
          <div className="min-w-0">
            <h2 className="text-[15.5px]">{p.contact_name}</h2>
            <p className="text-[12.5px] text-muted-foreground">{p.organization_name}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Email">{p.email}</Field>
          <Field label="Phone">{p.phone}</Field>
          <Field label="Country">{p.country}</Field>
          <Field label="Client since">{p.onboarded_at && formatDate(p.onboarded_at)}</Field>
        </div>
      </Panel>

      <SignaturePanel />

      <Panel title="Project Submission">
        <p className="mb-5 max-w-[80ch] text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{p.project_summary || "No description provided."}</p>
        <div className="mb-5"><Field label="Project stage">{p.project_stage}</Field></div>
        <div className="grid gap-5 md:grid-cols-2">
          {([["Industry verticals", p.domain_tags], ["Services requested", p.engagement_scope]] as const).map(([label, items]) => items?.length > 0 && (
            <div key={label}>
              <div className="mb-2 text-[11.5px] font-semibold text-muted-foreground">{label}</div>
              <div className="flex flex-wrap gap-1.5">{items.map(t => <Tag key={t}>{t}</Tag>)}</div>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
