"use client";

import { useState } from "react";
import { FileText, LogOut, Plus, Save, Star, Upload, X } from "lucide-react";
import { usePortal, usePortalData } from "@/portals/consultant/components/PortalProvider";
import { Avatar, ErrorNote, FormField, PageHead, Panel, SuccessNote, areaClass, fieldClass } from "@/portals/consultant/components/portal-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage, fileUrl, postJSON, signOut, uploadFile } from "@/portals/consultant/lib/api";
import type { Profile } from "@/portals/consultant/lib/types";
import { cn } from "@/lib/utils";

function toForm(p: Profile) {
  return {
    full_name: p.full_name,
    phone: p.phone ?? "",
    linkedin_url: p.linkedin_url ?? "",
    years_experience: p.years_experience === null ? "" : String(p.years_experience),
    availability_status: p.availability_status,
    bio: p.bio ?? "",
    domain_expertise: p.domain_expertise,
  };
}

function UploadButton({ label, busy, accept, outline, onFile }: { label: string; busy: boolean; accept: string; outline: boolean; onFile: (file: File) => void }) {
  return (
    <label className={buttonVariants({ variant: outline ? "outline" : "default", className: "has-focus-visible:ring-3 has-focus-visible:ring-ring/50" })}>
      <Upload />{busy ? "Uploading…" : label}
      <input type="file" accept={accept} className="sr-only" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) onFile(file); e.target.value = ""; }} />
    </label>
  );
}

export default function ProfilePage() {
  const { user, refresh } = usePortal();
  const { profile: p } = usePortalData();
  const [form, setForm] = useState(() => toForm(p));
  const [tag, setTag] = useState("");
  const [busy, setBusy] = useState<"save" | "resume" | "signature" | "">("");
  const [error, setError] = useState({ where: "", message: "" });
  const [saved, setSaved] = useState("");

  const base = `/consultant/${user?.consultant_id}`;
  const set = (name: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setSaved("");
    setForm(prev => ({ ...prev, [name]: e.target.value }));
  };

  const run = async (where: "save" | "resume" | "signature", action: () => Promise<string>) => {
    setBusy(where);
    setError({ where: "", message: "" });
    setSaved("");
    try {
      setSaved(await action());
    } catch (err) {
      setError({ where, message: errorMessage(err) });
    }
    await refresh();
    setBusy("");
  };

  const save = () => run("save", async () => {
    await postJSON(`/consultant/profile/${user?.consultant_id}/`, { ...form, years_experience: form.years_experience === "" ? null : Number(form.years_experience) });
    return "Your profile has been saved.";
  });

  const uploadResume = (file: File) => run("resume", async () => {
    const { parsed_data: d } = await uploadFile<{ parsed_data: Partial<Pick<Profile, "years_experience" | "domain_expertise" | "bio">> }>(`${base}/upload_resume/`, file);
    setForm(prev => ({
      ...prev,
      years_experience: d.years_experience != null ? String(d.years_experience) : prev.years_experience,
      domain_expertise: d.domain_expertise ?? prev.domain_expertise,
      bio: d.bio ?? prev.bio,
    }));
    return "Resume uploaded. We updated your experience, expertise and bio from it.";
  });

  const uploadSignature = (file: File) => run("signature", async () => {
    await uploadFile(`${base}/signature/upload/`, file);
    return "Your signature has been saved.";
  });

  const addTag = () => {
    const value = tag.trim();
    if (value && !form.domain_expertise.includes(value)) setForm(prev => ({ ...prev, domain_expertise: [...prev.domain_expertise, value] }));
    setTag("");
    setSaved("");
  };

  return (
    <form className="contents" onSubmit={e => { e.preventDefault(); save(); }}>
      <PageHead title="Profile" sub="What we use to match you with projects.">
        <Button variant="outline" onClick={signOut}><LogOut />Log out</Button>
        <Button type="submit" disabled={!!busy}><Save />{busy === "save" ? "Saving…" : "Save changes"}</Button>
      </PageHead>
      {saved && <SuccessNote>{saved}</SuccessNote>}
      {error.where === "save" && <ErrorNote>{error.message}</ErrorNote>}

      <div className="grid grid-cols-1 gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[22px]">
          <Panel>
            <div className="mb-5 flex items-center gap-3">
              <Avatar name={p.full_name} tone="ink" />
              <div className="min-w-0">
                <h2 className="truncate text-[15.5px]">{p.full_name}</h2>
                <p className="flex items-center gap-1 truncate text-[12.5px] text-muted-foreground">{p.email}{p.rating > 0 && <> · <Star className="size-3 fill-amber-400 text-amber-400" aria-label="Rating" />{p.rating.toFixed(1)}</>}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Full name"><input required value={form.full_name} onChange={set("full_name")} className={fieldClass} /></FormField>
              <FormField label="Phone"><input type="tel" value={form.phone} onChange={set("phone")} className={fieldClass} /></FormField>
              <FormField label="LinkedIn"><input type="url" value={form.linkedin_url} onChange={set("linkedin_url")} placeholder="https://linkedin.com/in/…" className={fieldClass} /></FormField>
              <FormField label="Years of experience"><input type="number" min={0} max={80} step={1} value={form.years_experience} onChange={set("years_experience")} className={fieldClass} /></FormField>
              <FormField label="Availability">
                <select value={form.availability_status} onChange={set("availability_status")} className={fieldClass}>
                  <option value="available">Available</option><option value="busy">Busy</option><option value="on_leave">On leave</option>
                </select>
              </FormField>
            </div>
          </Panel>
          <Panel title="Bio" className="flex flex-1 flex-col">
            <textarea aria-label="Bio" value={form.bio} onChange={set("bio")} placeholder="Tell clients about your expertise…" className={cn(areaClass, "min-h-40 flex-1")} />
          </Panel>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-[22px] md:grid-cols-2 xl:flex xl:flex-col">
          <Panel title="Areas of Expertise" className="md:col-span-2">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {form.domain_expertise.map(t => (
                <span key={t} className="flex items-center gap-1 rounded-md border bg-background py-1 pr-1 pl-2 text-[11px] font-semibold text-muted-foreground">
                  {t}
                  <button type="button" aria-label={`Remove ${t}`} onClick={() => { setSaved(""); setForm(prev => ({ ...prev, domain_expertise: prev.domain_expertise.filter(x => x !== t) })); }} className="cursor-pointer rounded p-0.5 hover:bg-border"><X className="size-3" /></button>
                </span>
              ))}
              {form.domain_expertise.length === 0 && <span className="text-[12.5px] text-muted-foreground">Add the industries you know best.</span>}
            </div>
            <div className="flex gap-2">
              <input value={tag} onChange={e => setTag(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} aria-label="Add an area of expertise" placeholder="Add expertise…" className={fieldClass} />
              <Button variant="outline" className="size-10 p-0" aria-label="Add" onClick={addTag} disabled={!tag.trim()}><Plus /></Button>
            </div>
          </Panel>

          <Panel title="Resume">
            <p className="mb-3 text-[12.5px] text-muted-foreground">Upload a PDF and our AI fills in your experience, expertise and bio.</p>
            <div className="flex flex-wrap gap-2">
              <UploadButton label={p.resume_url ? "Replace resume" : "Upload resume"} busy={busy === "resume"} accept=".pdf" outline={!!p.resume_url} onFile={uploadResume} />
              {p.resume_url && <a href={fileUrl(p.resume_url)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><FileText />View</a>}
            </div>
            {error.where === "resume" && <div className="mt-3"><ErrorNote>{error.message}</ErrorNote></div>}
          </Panel>

          <Panel title="Signature" className="flex-1">
            <div id="signature" className="scroll-mt-32">
              <p className="mb-3 text-[12.5px] text-muted-foreground">Used to sign Non-Objection Certificates.</p>
              {p.signature_image && (
                // eslint-disable-next-line @next/next/no-img-element -- user upload served by the API host
                <img src={fileUrl(p.signature_image)} alt="Your signature" className="mb-3 h-20 max-w-full rounded-[10px] border bg-white object-contain p-2" />
              )}
              <UploadButton label={p.signature_image ? "Replace signature" : "Upload signature"} busy={busy === "signature"} accept="image/*" outline={!!p.signature_image} onFile={uploadSignature} />
              {error.where === "signature" && <div className="mt-3"><ErrorNote>{error.message}</ErrorNote></div>}
            </div>
          </Panel>
        </div>
      </div>
    </form>
  );
}
