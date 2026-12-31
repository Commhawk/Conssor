import type { Client, Consultant, Engagement, KycDocument, Lead, Payment, Payout, Ticket } from "@/portals/admin/lib/types";
import { daysUntil, plural } from "@/lib/format";

export type Tone = "brass" | "amber" | "steel" | "green" | "ink" | "rose" | "slate";

type Badge = { label: string; tone: Tone };

const lookup = (map: Record<string, Badge>) => (status: string): Badge =>
  map[status] ?? { label: status.replace(/_/g, " "), tone: "slate" };

export const LEAD_STAGES = ["submitted", "under_review", "contacted", "proposal_sent", "won", "lost"];

export const leadBadge = lookup({
  submitted:     { label: "New",           tone: "steel" },
  under_review:  { label: "Under review",  tone: "amber" },
  contacted:     { label: "Contacted",     tone: "ink" },
  proposal_sent: { label: "Proposal sent", tone: "brass" },
  won:           { label: "Won",           tone: "green" },
  lost:          { label: "Lost",          tone: "rose" },
});

export const engagementBadge = lookup({
  assigned:  { label: "Assigned",  tone: "steel" },
  active:    { label: "Active",    tone: "brass" },
  on_hold:   { label: "On hold",   tone: "amber" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "slate" },
});

export const paymentBadge = lookup({
  unpaid:         { label: "Not paid",     tone: "slate" },
  partially_paid: { label: "Partly paid",  tone: "amber" },
  paid:           { label: "Paid in full", tone: "green" },
});

/** Client payments and consultant payouts. */
export const moneyBadge = lookup({
  pending:  { label: "Pending",  tone: "amber" },
  approved: { label: "Approved", tone: "steel" },
  paid:     { label: "Paid",     tone: "green" },
  failed:   { label: "Failed",   tone: "rose" },
  refunded: { label: "Refunded", tone: "slate" },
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

export const availabilityBadge = lookup({
  available: { label: "Available", tone: "green" },
  busy:      { label: "Busy",      tone: "amber" },
  on_leave:  { label: "On leave",  tone: "slate" },
});

export const verificationBadge = lookup({
  pending:  { label: "KYC pending", tone: "slate" },
  partial:  { label: "KYC in progress", tone: "amber" },
  verified: { label: "KYC verified",    tone: "green" },
  flagged:  { label: "KYC flagged",     tone: "rose" },
});

export const kycBadge = lookup({
  not_submitted: { label: "Not submitted", tone: "slate" },
  submitted:     { label: "To review",     tone: "amber" },
  verified:      { label: "Approved",      tone: "green" },
  rejected:      { label: "Rejected",      tone: "rose" },
});

export const clientBadge = lookup({
  unassigned: { label: "No consultant", tone: "amber" },
  assigned:   { label: "Assigned",      tone: "steel" },
  active:     { label: "Active",        tone: "brass" },
  completed:  { label: "Completed",     tone: "green" },
});

export const ticketBadge = lookup({
  escalated: { label: "Needs you",       tone: "rose" },
  open:      { label: "With AI",         tone: "steel" },
  resolved:  { label: "Resolved",        tone: "green" },
});

const KYC_TYPES: Record<string, string> = {
  aadhaar: "Aadhaar card",
  pan: "PAN card",
  bank_account: "Bank account details",
  background_check: "Background check",
  photo: "Photo",
  agreement: "Professional agreement",
};

export const kycType = (type: string) => KYC_TYPES[type] ?? type.replace(/_/g, " ");

// Set by the backend on projects created before titles existed
const PLACEHOLDER_TITLE = "Project Engagement";

export function projectTitle(p: { title?: string | null; scope: string[] }) {
  return (p.title && p.title !== PLACEHOLDER_TITLE && p.title) || p.scope[0] || "Consulting engagement";
}

export const clientName = (c: Client) => c.organization || c.contact;

export const isClosed = (e: Engagement) => e.status === "completed" || e.status === "cancelled";

export const needsConsultant = (e: Engagement) => !e.consultant_id && !isClosed(e);

export interface KycItem { doc: KycDocument; consultant: Consultant; days: number }

/** Every uploaded document, the longest waiting first. */
export function buildKycItems(consultants: Consultant[]): KycItem[] {
  return consultants
    .flatMap(consultant => consultant.kyc_documents
      .filter(d => d.status !== "not_submitted")
      .map(doc => ({ doc, consultant, days: Math.max(0, -daysUntil(doc.submitted_at)) })))
    .sort((a, b) => b.days - a.days);
}

export const waitingKyc = (consultants: Consultant[]) => buildKycItems(consultants).filter(k => k.doc.status === "submitted");

export const daysAgo = (days: number) => (days <= 0 ? "today" : `${plural(days, "day")} ago`);

export interface Task { id: string; title: string; sub: string; href: string; tone: Tone; priority: "High" | "Medium" | "Low" }

/** Everything waiting on an admin, most pressing first. */
export function buildTasks({ tickets, engagements, consultants, leads, payouts }: {
  tickets: Ticket[]; engagements: Engagement[]; consultants: Consultant[]; leads: Lead[]; payouts: Payout[];
}): Task[] {
  const kyc = Map.groupBy(waitingKyc(consultants), k => k.consultant);
  const due = payouts.filter(p => p.status !== "paid");
  const fresh = leads.filter(l => l.pipeline_stage === "submitted");
  return [
    ...tickets.filter(t => t.status === "escalated").map((t): Task => ({
      id: t.id, title: `Answer dispute from ${t.created_by_type === "client" ? t.client_name : t.consultant_name ?? "consultant"}`,
      sub: `Escalated case · ${t.client_name}`, href: `/admin/disputes?t=${t.id}`, tone: "rose", priority: "High",
    })),
    ...engagements.filter(needsConsultant).map((e): Task => ({
      id: e.id, title: e.reassign_requested ? `Reassign ${e.client_name}` : `Assign a consultant to ${e.client_name}`,
      sub: projectTitle(e), href: `/admin/engagements/${e.id}`, tone: "rose", priority: "High",
    })),
    ...[...kyc].map(([c, items]): Task => ({
      id: c.id, title: `Review ${c.full_name}'s documents`, sub: `${plural(items.length, "document")} · oldest ${daysAgo(items[0].days)}`,
      href: "/admin/kyc", tone: "amber", priority: "Medium",
    })),
    ...(due.length ? [{
      id: "payouts", title: "Consultant payouts outstanding", sub: `${plural(due.length, "payout")} not paid yet`,
      href: "/admin/payments#payouts", tone: "amber", priority: "Medium",
    } satisfies Task] : []),
    ...(fresh.length ? [{
      id: "leads", title: "Look at new leads", sub: `${plural(fresh.length, "lead")} not reviewed yet`, href: "/admin/leads", tone: "slate", priority: "Low",
    } satisfies Task] : []),
  ];
}

export interface MonthTotal { key: string; label: string; amount: number; fee: number; count: number }

/** Paid client payments per calendar month, oldest first, ending with this month. Months without payments are zero. */
export function monthlyTotals(payments: Payment[], months: number): MonthTotal[] {
  const now = new Date();
  const list = Array.from({ length: months }, (_, i): MonthTotal => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
    return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString("en-US", { month: "short", year: "numeric" }), amount: 0, fee: 0, count: 0 };
  });
  const byKey = new Map(list.map(m => [m.key, m]));
  for (const p of payments) {
    if (p.status !== "paid" || !p.paid_at) continue;
    const d = new Date(p.paid_at);
    const month = byKey.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (month) { month.amount += p.amount; month.fee += p.fee; month.count += 1; }
  }
  return list;
}

export const sumPaid = (payments: Payment[], field: "amount" | "fee" | "net") =>
  payments.reduce((sum, p) => sum + (p.status === "paid" ? p[field] : 0), 0);
