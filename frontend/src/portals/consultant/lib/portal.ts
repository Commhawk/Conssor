import type { ChatMessage, Engagement, Milestone, Payment, Profile, Quote } from "@/portals/consultant/lib/types";
import { daysUntil, dueLabel, formatDate } from "@/lib/format";

export type Tone = "brass" | "amber" | "steel" | "green" | "ink" | "rose" | "slate";

type Badge = { label: string; tone: Tone };

const lookup = (map: Record<string, Badge>) => (status: string): Badge =>
  map[status] ?? { label: status.replace(/_/g, " "), tone: "slate" };

export const engagementBadge = lookup({
  assigned:  { label: "Assigned",  tone: "steel" },
  active:    { label: "Active",    tone: "brass" },
  on_hold:   { label: "On hold",   tone: "amber" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "slate" },
});

export const paymentBadge = lookup({
  unpaid:         { label: "Client hasn't paid", tone: "slate" },
  partially_paid: { label: "Partly paid",        tone: "amber" },
  paid:           { label: "Paid in full",       tone: "green" },
});

export const quoteBadge = lookup({
  pending_admin:      { label: "Not sent",         tone: "slate" },
  ai_verifying:       { label: "Not sent",         tone: "slate" },
  ai_rejected:        { label: "Needs changes",    tone: "rose" },
  sent_to_client:     { label: "With client",      tone: "steel" },
  revision_requested: { label: "Client declined",  tone: "rose" },
  negotiating:        { label: "Change requested", tone: "amber" },
  accepted:           { label: "Accepted",         tone: "green" },
  archived:           { label: "Archived",         tone: "slate" },
});

export const milestoneBadge = lookup({
  not_started: { label: "Not started", tone: "slate" },
  in_progress: { label: "In progress", tone: "brass" },
  completed:   { label: "Completed",   tone: "green" },
  overdue:     { label: "Overdue",     tone: "rose" },
});

export const payoutBadge = lookup({
  pending:  { label: "Pending",  tone: "amber" },
  approved: { label: "Approved", tone: "steel" },
  paid:     { label: "Paid",     tone: "green" },
  failed:   { label: "Failed",   tone: "rose" },
  refunded: { label: "Refunded", tone: "slate" },
});

export const referralBadge = lookup({
  submitted:     { label: "Submitted",     tone: "slate" },
  under_review:  { label: "Under review",  tone: "amber" },
  contacted:     { label: "Contacted",     tone: "steel" },
  proposal_sent: { label: "Proposal sent", tone: "ink" },
  won:           { label: "Won",           tone: "green" },
  lost:          { label: "Lost",          tone: "rose" },
});

// Set by the backend on projects created before titles existed
const PLACEHOLDER_TITLE = "Project Engagement";

export function projectTitle(p: { title?: string | null; scope: string[] }) {
  return (p.title && p.title !== PLACEHOLDER_TITLE && p.title) || p.scope[0] || "Consulting engagement";
}

export const isClosed = (e: Engagement) => e.status === "completed" || e.status === "cancelled";

export function progress(e: Engagement) {
  const total = e.milestones.length;
  const done = e.milestones.filter(m => m.status === "completed").length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export const nextMilestone = (e: Engagement) => e.milestones.find(m => m.status !== "completed") ?? null;

/** The client asked for a change to the quote and is waiting for this consultant's answer. */
export const needsAmendmentReview = (e: Engagement) =>
  e.latest_quote?.status === "negotiating" && !!e.latest_quote.pending_amendment_text;

export const needsNocReview = (e: Engagement) => e.noc_status === "consultant_review";

/** No quote is in front of the client: it was never sent, or they turned it down. */
export const needsQuote = (e: Engagement) => !isClosed(e)
  && (!e.latest_quote || ["pending_admin", "ai_verifying", "ai_rejected", "revision_requested"].includes(e.latest_quote.status));

export type Due = "now" | "week" | "later";

export interface Assignment { milestone: Milestone; engagement: Engagement; days: number; due: Due }

/** Open milestones this consultant owns or shares, soonest first. */
export function buildAssignments(engagements: Engagement[]): Assignment[] {
  return engagements
    .filter(e => !isClosed(e))
    .flatMap(engagement => engagement.milestones
      .filter(m => m.status !== "completed" && m.owner !== "client")
      .map((milestone): Assignment => {
        const days = daysUntil(milestone.due_date);
        return { milestone, engagement, days, due: days <= 0 ? "now" : days <= 7 ? "week" : "later" };
      }))
    .sort((a, b) => a.days - b.days);
}

/** "Due in 3 days", or how late it is. */
export function dueText(date: string) {
  const days = daysUntil(date);
  return days < 0 ? `Overdue by ${-days} day${days === -1 ? "" : "s"}` : `Due ${dueLabel(date)}`;
}

/** Client messages newer than both the last visit to the thread and the consultant's last reply. */
export function unreadCount(messages: ChatMessage[], readAt?: string) {
  const lastReply = messages.findLast(m => m.sender_type === "consultant" && !m.is_ai_thread)?.created_at;
  const since = Math.max(readAt ? Date.parse(readAt) : 0, lastReply ? Date.parse(lastReply) : 0);
  return messages.filter(m => m.sender_type === "client" && !m.is_ai_thread && Date.parse(m.created_at) > since).length;
}

export const KYC_TYPES = [
  { type: "aadhaar", name: "Aadhaar card", detail: "National ID" },
  { type: "pan", name: "PAN card", detail: "Tax ID" },
  { type: "bank_account", name: "Bank account details", detail: "Where your payouts are sent" },
  { type: "agreement", name: "Professional agreement", detail: "Signed consultant agreement" },
  { type: "background_check", name: "Background check", detail: "Verification report" },
];

/** Required documents that still have to be uploaded, or uploaded again. */
export const missingKyc = (p: Profile) => p.kyc_status === "verified" ? [] : KYC_TYPES.filter(({ type }) => {
  const doc = p.kyc_documents.find(d => d.type === type);
  return !doc || doc.status === "rejected" || doc.status === "not_submitted";
});

export interface Notice { id: string; title: string; detail: string; href: string; tone: Tone }

/** Things only this consultant can move forward, most pressing first. */
export function buildNotices(engagements: Engagement[], profile: Profile): Notice[] {
  const notices: Notice[] = [];
  for (const e of engagements) {
    const detail = `${projectTitle(e)} · ${e.name}`;
    if (needsAmendmentReview(e)) notices.push({ id: `a-${e.id}`, tone: "amber", href: `/consultant/messages?e=${e.id}&t=ai`, title: "Quote change to review", detail });
    if (needsNocReview(e)) notices.push({ id: `n-${e.id}`, tone: "amber", href: `/consultant/messages?e=${e.id}&t=ai`, title: "NOC request to review", detail });
    if (needsQuote(e)) notices.push({ id: `q-${e.id}`, tone: "brass", href: `/consultant/quotes#${e.id}`, title: "Quote to send", detail });
  }
  for (const { milestone: m, engagement: e, days } of buildAssignments(engagements)) {
    if (days < 0) notices.push({ id: `m-${m.id}`, tone: "rose", href: `/consultant/engagements/${e.id}`, title: `Overdue: ${m.name}`, detail: `${dueText(m.due_date)} · ${e.name}` });
  }
  const missing = missingKyc(profile).length;
  if (missing) notices.push({ id: "kyc", tone: "amber", href: "/consultant/kyc", title: "Finish your verification", detail: `${missing} document${missing > 1 ? "s" : ""} to upload` });
  return notices;
}

export interface PortalDocument { id: string; title: string; meta: string; badge: Badge; path: string; engagement: Engagement }

/** The files signed or generated for each project. */
export function buildDocuments(engagements: Engagement[]): PortalDocument[] {
  return engagements.flatMap(e => {
    const quote: Quote | null = e.latest_quote;
    const docs: PortalDocument[] = [];
    if (quote && (quote.signed_pdf_url || quote.generated_pdf_url)) {
      docs.push({
        id: quote.id, engagement: e, title: quote.signed_pdf_url ? "Signed quote" : "Quote", path: (quote.signed_pdf_url || quote.generated_pdf_url)!,
        meta: `${projectTitle(e)} · ${formatDate(quote.created_at)}`,
        badge: quote.signed_pdf_url ? { label: "Signed", tone: "green" } : quoteBadge(quote.status),
      });
    }
    if (e.noc_document_url) {
      docs.push({
        id: `noc-${e.id}`, engagement: e, title: "Non-Objection Certificate", path: e.noc_document_url, meta: projectTitle(e),
        badge: e.noc_status === "signed" ? { label: "Signed", tone: "green" } : { label: "Being updated", tone: "amber" },
      });
    }
    return docs;
  });
}

/** This consultant's share per project, largest first. */
export function earningsByProject(payments: Payment[]) {
  const totals = new Map<string, { id: string; title: string; client: string; net: number }>();
  for (const p of payments) {
    if (p.status !== "paid") continue;
    const row = totals.get(p.engagement_id) ?? { id: p.engagement_id, title: projectTitle(p), client: p.client_name, net: 0 };
    row.net += p.net;
    totals.set(p.engagement_id, row);
  }
  return [...totals.values()].sort((a, b) => b.net - a.net);
}

export const sumNet = (payments: Payment[]) => payments.reduce((sum, p) => sum + (p.status === "paid" ? p.net : 0), 0);

export function isThisMonth(value: string | null) {
  if (!value) return false;
  const d = new Date(value), now = new Date();
  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
}
