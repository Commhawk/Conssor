import type { ChatMessage, Engagement, Quote } from "@/portals/client/lib/types";
import { dueLabel, formatDate, money } from "@/lib/format";

export type Tone = "brass" | "amber" | "steel" | "green" | "ink" | "rose" | "slate";

type Badge = { label: string; tone: Tone };

const ENGAGEMENT_STATUS: Record<string, Badge> = {
  assigned:  { label: "Assigned",  tone: "steel" },
  active:    { label: "Active",    tone: "brass" },
  on_hold:   { label: "On hold",   tone: "amber" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "slate" },
};

const PAYMENT_STATUS: Record<string, Badge> = {
  unpaid:         { label: "Unpaid",         tone: "slate" },
  partially_paid: { label: "Partially paid", tone: "amber" },
  paid:           { label: "Paid",           tone: "green" },
};

const QUOTE_STATUS: Record<string, Badge> = {
  pending_admin:      { label: "Under review",       tone: "slate" },
  sent_to_client:     { label: "Awaiting decision",  tone: "amber" },
  revision_requested: { label: "Revision requested", tone: "ink" },
  negotiating:        { label: "In negotiation",     tone: "steel" },
  accepted:           { label: "Accepted",           tone: "green" },
  ai_verifying:       { label: "Being checked",      tone: "slate" },
  ai_rejected:        { label: "Being revised",      tone: "slate" },
  archived:           { label: "Archived",           tone: "slate" },
};

const MILESTONE_STATUS: Record<string, Badge> = {
  not_started: { label: "Not started", tone: "slate" },
  in_progress: { label: "In progress", tone: "brass" },
  completed:   { label: "Completed",   tone: "green" },
  overdue:     { label: "Overdue",     tone: "rose" },
};

const lookup = (map: Record<string, Badge>) => (status: string): Badge =>
  map[status] ?? { label: status.replace(/_/g, " "), tone: "slate" };

export const paymentBadge = lookup(PAYMENT_STATUS);
export const quoteBadge = lookup(QUOTE_STATUS);
export const milestoneBadge = lookup(MILESTONE_STATUS);

/** Matching comes before payment: there is nothing to fund until an expert is found. */
export function lockState(e: Engagement): "matching" | "payment" | null {
  if (!e.consultant && e.status !== "assigned") return "matching";
  if (e.payment_status === "unpaid") return "payment";
  return null;
}

export function engagementBadge(e: Engagement): Badge {
  const lock = e.status === "active" ? lockState(e) : null;
  if (lock === "matching") return { label: "Matching expert", tone: "ink" };
  if (lock === "payment") return { label: "Activation required", tone: "amber" };
  return lookup(ENGAGEMENT_STATUS)(e.status);
}

// Set by the backend on projects created before titles existed
const PLACEHOLDER_TITLE = "Project Engagement";

export function projectTitle(p: { title?: string | null; scope: string[] }) {
  return (p.title && p.title !== PLACEHOLDER_TITLE && p.title) || p.scope[0] || "Consulting engagement";
}

/** The quote currently in force: the newest one that hasn't been archived. */
export function currentQuote(e: Engagement) {
  return e.quotes?.find(q => q.status !== "archived") ?? null;
}

export function progress(e: Engagement) {
  const total = e.milestones.length;
  const done = e.milestones.filter(m => m.status === "completed").length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function nextMilestone(e: Engagement) {
  return e.milestones.find(m => m.status !== "completed") ?? null;
}

/** timeline_weeks only holds a real value once the consultant has issued the quote; before that it's a default. */
export function quoteWeeks(q: Quote) {
  return (q.generated_pdf_url && q.timeline_weeks) || q.ai_estimated_weeks || null;
}

export function isOpenQuote(q: Quote) {
  return q.status !== "accepted" && q.status !== "archived";
}

export function installmentAmount(e: Engagement) {
  const f = e.financials;
  return Math.min(f.total_price / (f.total_parts || 1), f.remaining_amount);
}

/** What the client can pay now: a running instalment plan first, then an activation. */
export function nextPayment(engagements: Engagement[]) {
  const open = engagements.filter(e => e.status !== "cancelled" && e.financials.remaining_amount > 0);
  const partial = open.find(e => e.payment_status === "partially_paid");
  if (partial) {
    const f = partial.financials;
    return {
      engagement: partial,
      amount: installmentAmount(partial),
      note: `Installment ${f.paid_count + 1} of ${f.total_parts}`,
    };
  }
  const unpaid = open.find(e => lockState(e) === "payment");
  return unpaid
    ? { engagement: unpaid, amount: unpaid.financials.total_price, note: "To activate your project" }
    : null;
}

/** Consultant messages newer than both the last visit to the thread and the client's last reply. */
export function unreadCount(messages: ChatMessage[], readAt?: string) {
  const lastReply = messages.findLast(m => m.sender_type === "client" && !m.is_ai_thread)?.created_at;
  const since = Math.max(readAt ? Date.parse(readAt) : 0, lastReply ? Date.parse(lastReply) : 0);
  return messages.filter(m => m.sender_type === "consultant" && !m.is_ai_thread && Date.parse(m.created_at) > since).length;
}

export interface Notice { id: string; title: string; detail: string; href: string; tone: Tone }

export function buildNotices(engagements: Engagement[], quotes: Quote[]): Notice[] {
  const notices: Notice[] = [];
  for (const q of quotes) {
    if (q.status === "sent_to_client") {
      notices.push({ id: `q-${q.id}`, tone: "amber", href: `/client/quotes#${q.id}`, title: "Quote ready for review", detail: `${projectTitle(q)} · ${money(q.final_price)}` });
    }
  }
  for (const e of engagements) {
    if (e.status === "cancelled") continue;
    const lock = lockState(e);
    if (lock === "payment") {
      notices.push({ id: `p-${e.id}`, tone: "brass", href: `/client/engagements/${e.id}`, title: "Activate your project", detail: projectTitle(e) });
    }
    if (lock) continue;
    for (const m of e.milestones) {
      if (m.status === "overdue") {
        notices.push({ id: `m-${m.id}`, tone: "rose", href: `/client/engagements/${e.id}`, title: `Overdue: ${m.name}`, detail: `Due ${dueLabel(m.due_date)} · ${projectTitle(e)}` });
      }
    }
  }
  return notices;
}

export interface PortalFile { label: string; path: string }

export interface PortalDocument { id: string; title: string; meta: string; engagement: Engagement; quote: Quote | null; files: PortalFile[] }

/** One scope of work per project, with the files signed or generated for it. */
export function buildDocuments(engagements: Engagement[]): PortalDocument[] {
  return engagements.map(e => {
    const quote = currentQuote(e);
    const files: PortalFile[] = [];
    if (quote?.signed_pdf_url) files.push({ label: "Signed quote", path: quote.signed_pdf_url });
    else if (quote?.generated_pdf_url) files.push({ label: "Quote", path: quote.generated_pdf_url });
    if (e.noc_document_url) files.push({ label: "Non-Objection Certificate", path: e.noc_document_url });
    return {
      id: e.id,
      title: `${projectTitle(e)} Scope`,
      meta: quote ? `${formatDate(quote.created_at)} · ${quoteBadge(quote.status).label}` : "Quote in progress",
      engagement: e,
      quote,
      files,
    };
  });
}
