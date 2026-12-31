/* The demo's stand-in for a server. It answers the same paths the portals used to call,
   and keeps its data in this browser's localStorage so all three portals share it. */

import { assistantReply, mediatorReply, reviewAmendment, suggestTags, type Turn } from "./ai";
import { askLive, wantsQuote, type Live, type LivePrice } from "./live";
import {
  DEMO, PLATFORM_FEE, SEED_VERSION, createSeed, makeEngagement, makeMilestones, makeQuote, nocFile, quoteFile,
  type Db, type DbClient, type DbConsultant, type DbEngagement, type DbQuote, type Role,
} from "./seed";

const DB_KEY = "conssor_demo_db";
const SESSION_KEYS = ["conssor_admin", "conssor_client", "conssor_user"];
const MAX_AGE = 7 * 86_400_000;

let memory: Db | null = null;

/** Read on every request, so a change made in another tab shows up here. */
export function readDb(): Db {
  try {
    const saved = JSON.parse(localStorage.getItem(DB_KEY) || "null") as Db | null;
    // After a week the relative dates would look old, so the demo starts over
    if (saved?.version === SEED_VERSION && Date.now() - saved.createdAt < MAX_AGE) return saved;
  } catch { /* fall through to fresh data */ }
  if (memory && memory.version === SEED_VERSION && Date.now() - memory.createdAt < MAX_AGE) return memory;
  const db = createSeed();
  writeDb(db);
  return db;
}

function writeDb(db: Db) {
  memory = db;
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch { /* storage is full or blocked: keep going from memory */ }
}

export function resetDemo() {
  memory = null;
  for (const key of Object.keys(localStorage)) {
    if (key === DB_KEY || SESSION_KEYS.includes(key) || /^conssor_(client|consultant)_read_/.test(key)) localStorage.removeItem(key);
  }
}

/** An API error. `data` keeps the response, e.g. requires_signature. */
export class ApiError extends Error {
  constructor(message: string, readonly data: Record<string, unknown> = {}) {
    super(message);
  }
}

export interface MockRequest { role: Role; userId?: string; path: string; body?: unknown }

// Request bodies come from forms, so every field is read defensively
type Body = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const newest = <T,>(rows: T[], key: (row: T) => string) => [...rows].sort((a, b) => key(b).localeCompare(key(a)));

function find<T extends { id: string }>(rows: T[], id: unknown, what: string): T {
  const row = rows.find(r => r.id === id);
  if (!row) throw new ApiError(`${what} not found.`);
  return row;
}

const latestQuote = (e: DbEngagement): DbQuote | undefined => newest(e.quotes, q => q.created_at)[0];
const byDue = (e: DbEngagement) => [...e.milestones].sort((a, b) => a.due_date.localeCompare(b.due_date));

function aiMessage(db: Db, engagement_id: string, owner: string, text: string, sender_type = "system_ai") {
  const message = { id: uid(), engagement_id, sender_type, text, created_at: now(), is_ai_thread: true, owner };
  db.messages.push(message);
  return message;
}

function notify(db: Db, role: Role, recipient: string | null, notif_type: string, message: string, engagement_id: string | null) {
  db.notifications.push({ id: uid(), role, recipient, notif_type, message, engagement_id, is_read: false, created_at: now() });
}

function publicConsultant(c: DbConsultant | undefined) {
  return c ? {
    full_name: c.full_name, email: c.email, bio: c.bio, years_experience: c.years_experience, domain_expertise: c.domain_expertise, rating: c.rating, linkedin_url: c.linkedin_url,
  } : null;
}

/** Prices a project from its scope, the way the AI pricing step would. */
function priceEngagement(e: DbEngagement, projectName: string, live?: LivePrice) {
  if (live) {
    const quote = makeQuote({
      id: uid(), project_name: projectName, final_price: live.price, timeline_weeks: live.weeks, status: "pending_admin", created_at: now(), ai_price_range_low: live.low, ai_price_range_high: live.high,
      ai_rationale: live.rationale, ai_scope_of_work: live.scope, ai_confidence_score: live.confidence,
    });
    e.quotes.push(quote);
    return quote;
  }
  const weeks = 6 + e.scope.length * 2 + Math.min(4, Math.floor(e.description.length / 120));
  const quote = makeQuote({
    id: uid(), project_name: projectName, final_price: weeks * 3500, timeline_weeks: weeks, status: "pending_admin", created_at: now(),
    ai_rationale: `${e.scope.length || 1} service${e.scope.length > 1 ? "s" : ""} over about ${weeks} weeks, priced against similar ${e.domain || "consulting"} projects.`,
  });
  e.quotes.push(quote);
  return quote;
}

/** Gives the project to the consultant the AI picked, or else to the available one who shares the most tags with it. */
function matchConsultant(db: Db, e: DbEngagement, client: DbClient, live: Live) {
  if (live.match === null) return;
  const wanted = [e.domain, ...e.scope];
  const score = (c: DbConsultant) => c.domain_expertise.filter(t => wanted.includes(t)).length;
  const free = db.consultants.filter(c => c.availability_status === "available").sort((a, b) => score(b) - score(a));
  const best = free.find(c => c.id === live.match) ?? free[0];
  if (!best || (best.id !== live.match && !score(best))) return;
  e.consultant_id = best.id;
  client.assignment_status = "assigned";
  priceEngagement(e, e.title, live.price);
  notify(db, "consultant", best.id, "lead_assigned", `You have been matched with ${client.organization_name} for '${e.title}'.`, e.id);
}

const quoteView = (q: DbQuote, e: DbEngagement) => ({ ...q, title: e.title, scope: e.scope, stage: e.stage });

function handle({ role, userId = "", path, body: raw }: MockRequest, db: Db, live: Live): unknown {
  const body = (raw instanceof FormData ? Object.fromEntries(raw) : raw ?? {}) as Body;
  const isPost = raw !== undefined;
  const parts = path.split("/").filter(Boolean);
  const [a, b, c, d] = parts;

  const clientOf = (e: DbEngagement) => find(db.clients, e.client_id, "Client");
  const consultantOf = (e: DbEngagement) => db.consultants.find(x => x.id === e.consultant_id);
  const own = (e: DbEngagement) => role === "admin" || (role === "client" ? e.client_id === userId : e.consultant_id === userId);
  const engagementById = (id: unknown) => find(db.engagements.filter(own), id, "Engagement");
  const paymentsOf = (e: DbEngagement) => db.payments.filter(p => p.engagement_id === e.id && p.status === "paid");

  /* ── Public: landing page and login ── */

  switch (path) {
    case "/advisory/chat/":
      return { message: live.reply ?? assistantReply((body.messages ?? []) as Turn[]) };
    case "/auth/check-email/":
      return { exists: db.clients.some(x => x.email === str(body.email).toLowerCase()) };
    case "/onboarding/suggest-scope/": {
      if (live.tags) return live.tags;
      const text = `${str(body.project_summary)} ${str(body.task)}`;
      return { domain_tags: suggestTags(text, list(body.domain_candidates)), engagement_scope: suggestTags(text, list(body.scope_candidates)) };
    }
    case "/quotes/generate/": {
      const email = str(body.email).toLowerCase();
      if (db.clients.some(x => x.email === email)) throw new ApiError("This email is already registered. Please sign in instead.");
      const client: DbClient = {
        id: uid(), organization_name: str(body.organization_name) || "Individual Client", contact_name: str(body.full_name), email, phone: str(body.phone), country: str(body.country),
        domain_tags: list(body.domain_tags), engagement_scope: list(body.engagement_scope), project_stage: str(body.project_stage), project_name: str(body.project_name),
        project_summary: str(body.project_summary), assignment_status: "unassigned", onboarded_at: now(), signature_image: null,
      };
      const e = makeEngagement({
        id: uid(), client_id: client.id, title: client.project_name || "Initial Engagement", description: client.project_summary, task: str(body.task),
        scope: client.engagement_scope, domain: client.domain_tags[0] ?? "", stage: client.project_stage,
      });
      db.clients.push(client);
      db.engagements.push(e);
      matchConsultant(db, e, client, live);
      return { engagement_id: e.id };
    }
    case "/consultant/register/": {
      const email = str(body.email).toLowerCase();
      if (db.consultants.some(x => x.email === email)) throw new ApiError("Email already registered.");
      const id = uid();
      db.consultants.push({
        id, full_name: str(body.full_name), email, phone: null, domain_expertise: [], bio: null, years_experience: null, linkedin_url: str(body.linkedin), availability_status: "available",
        kyc_status: "pending", rating: 0, resume_url: null, signature_image: null, onboarded_at: now(), kyc_documents: [],
      });
      return { success: true, consultant_id: id };
    }
    // Any email and password work. A known email opens that account, anything else the demo account.
    case "/admin/login/":
      return { token: "demo", user: DEMO.admin };
    case "/auth/login/": {
      const x = db.clients.find(y => y.email === str(body.email).toLowerCase()) ?? find(db.clients, DEMO.client.id, "Client");
      return { token: "demo", user: { client_id: x.id, email: x.email, name: x.contact_name, organization: x.organization_name } };
    }
    case "/consultant/login/": {
      const x = db.consultants.find(y => y.email === str(body.email).toLowerCase()) ?? find(db.consultants, DEMO.consultant.id, "Consultant");
      return { token: "demo", user: { consultant_id: x.id, email: x.email, name: x.full_name } };
    }
  }

  /* ── Shared: notifications, messages, disputes ── */

  if (a === "notifications") {
    find(db.notifications, b, "Notification").is_read = true;
    return { success: true };
  }
  if (path.endsWith("/notifications/")) {
    return { notifications: newest(db.notifications.filter(n => n.role === role && (role === "admin" || n.recipient === userId)), n => n.created_at) };
  }

  if (a === "engagements" && c === "messages") {
    const e = engagementById(b);
    if (!d) {
      const rows = db.messages.filter(m => m.engagement_id === e.id && (!m.is_ai_thread || m.owner === userId));
      return { messages: rows.sort((x, y) => x.created_at.localeCompare(y.created_at)) };
    }
    const text = str(body.text);
    if (d === "send") {
      if (!e.direct_chat_unlocked) throw new ApiError("Direct chat opens once the quote is signed.");
      db.messages.push({ id: uid(), engagement_id: e.id, sender_type: role, text, created_at: now(), is_ai_thread: false, owner: null });
      return { success: true };
    }
    aiMessage(db, e.id, userId, text, role);
    const q = latestQuote(e);
    let reply: string;
    if (!q || q.status === "archived") {
      reply = "I don't see any active quotes on this engagement yet. Once your consultant sends one, I can go through it with you here.";
    } else if (live.update) {
      const { price, weeks, pointers, explanation } = live.update;
      reply = explanation || "I couldn't find a change to make. Tell me the new price, timeline or deliverables.";
      if (price || weeks || pointers) {
        Object.assign(q, { final_price: price ?? q.final_price, timeline_weeks: weeks ?? q.timeline_weeks, pointers: pointers ?? q.pointers, status: "sent_to_client", generated_pdf_url: quoteFile(q.id) });
        const news = `Your consultant updated the quote for '${q.project_name}': ${usd(q.final_price)} over ${q.timeline_weeks} weeks.`;
        aiMessage(db, e.id, e.client_id, `${news} Document: ${q.generated_pdf_url}`);
        notify(db, "client", e.client_id, "quote_updated", news, e.id);
      }
    } else if (live.reply) {
      reply = live.reply;
    } else if (wantsQuote(text) || /price|quote|pdf|cost|status/i.test(text)) {
      const file = q.signed_pdf_url || q.generated_pdf_url;
      reply = [
        `Here is the current quote for '${q.project_name}':`, `- Price: ${usd(q.final_price)}`, `- Timeline: ${q.timeline_weeks} weeks`, `- Status: ${q.status.replace(/_/g, " ")}`,
        ...(q.pointers ? [`- Deliverables: ${q.pointers}`] : []), ...(file ? [`- Document: ${file}`] : []),
      ].join("\n");
    } else {
      reply = `I'm the AI Mediator for this project. ${role === "client" ? "To change the quote, use 'Request a change' and I'll suggest a fair answer to your consultant." : "I'll show you here when your client asks for a change or a certificate."} You can also ask me to show the current quote.`;
    }
    return { success: true, ai_message: aiMessage(db, e.id, userId, reply) };
  }

  if (path === "/ai_mediator/get_or_create/") {
    const e = engagementById(body.engagement_id);
    let ticket = db.tickets.find(t => t.engagement_id === e.id);
    if (!ticket) {
      if (role !== "client" && role !== "consultant") throw new ApiError("There is no dispute for this engagement.");
      ticket = {
        id: uid(), engagement_id: e.id, created_by_type: role, status: "open", created_at: now(), updated_at: now(),
        messages: [{ id: uid(), sender_type: "system", text: `Hello! I'm CONSSOR's AI Mediator. I understand you're facing an issue with '${e.scope[0] ?? "this project"}'. How can I help resolve this?`, created_at: now() }],
      };
      db.tickets.push(ticket);
    }
    const { messages, ...rest } = ticket;
    return { ticket: rest, messages };
  }
  if (path === "/ai_mediator/send_message/" || path === "/ai_mediator/escalate/" || path === "/admin/disputes/reply/") {
    const ticket = find(db.tickets, body.ticket_id, "Ticket");
    const e = engagementById(ticket.engagement_id);
    const add = (sender_type: "client" | "consultant" | "system" | "admin", text: string) => ticket.messages.push({ id: uid(), sender_type, text, created_at: now() });
    ticket.updated_at = now();
    if (b === "escalate") {
      ticket.status = "escalated";
      add("system", "Your ticket has been escalated to our Admin team. A person will review your case and reply here shortly.");
      notify(db, "admin", null, "dispute_escalated", `${role === "client" ? clientOf(e).organization_name : consultantOf(e)?.full_name} escalated a dispute about '${e.title}'.`, e.id);
    } else if (role === "admin") {
      add("admin", str(body.text));
      if (body.action === "resolve") {
        ticket.status = "resolved";
        add("system", "This dispute has been marked as resolved by the Admin.");
      }
    } else if (role === "client" || role === "consultant") {
      if (ticket.status === "resolved") throw new ApiError("This dispute is already resolved.");
      add(role, str(body.text));
      if (ticket.status === "open") add("system", live.reply ?? mediatorReply(ticket.messages.filter(m => m.sender_type === role).length, e.milestones.find(m => m.status === "overdue")));
    }
    return { success: true };
  }

  if (a === "engagement") {
    const e = engagementById(b);
    const client = clientOf(e);
    return {
      engagement: {
        ...e, consultant: publicConsultant(consultantOf(e)), milestones: byDue(e), quotes: newest(e.quotes, q => q.created_at),
        client: { id: client.id, organization_name: client.organization_name, project_summary: client.project_summary, domain_tags: client.domain_tags, signature_image: client.signature_image },
      },
    };
  }

  /* ── Quotes ── */

  if (path === "/quotes/ai_price/") {
    const e = engagementById(body.engagement_id);
    // With live AI the draft is priced again each time, so only the newest draft is kept
    if (live.price) e.quotes = e.quotes.filter(x => x.status !== "pending_admin");
    const q = e.quotes.find(x => x.status === "pending_admin") ?? priceEngagement(e, e.title, live.price);
    return { ...q, quote_id: q.id };
  }
  if (a === "quotes") {
    const e = db.engagements.find(x => own(x) && x.quotes.some(q => q.id === b));
    const q = e?.quotes.find(x => x.id === b);
    if (!e || !q) throw new ApiError("Quote not found.");
    const client = clientOf(e);
    const clearPending = () => Object.assign(q, {
      pending_amendment_text: null, pending_suggested_price: null, pending_suggested_timeline_weeks: null, pending_suggested_pointers: null, pending_amendment_explanation: null,
    });
    const tellClient = (type: string, text: string, file = false) => {
      aiMessage(db, e.id, client.id, file ? `${text} Document: ${q.generated_pdf_url}` : text);
      notify(db, "client", client.id, type, text, e.id);
    };
    const tellConsultant = (type: string, text: string) => {
      if (!e.consultant_id) return;
      aiMessage(db, e.id, e.consultant_id, text);
      notify(db, "consultant", e.consultant_id, type, text, e.id);
    };

    if (c === "finalize") {
      Object.assign(q, {
        mvp_description: str(body.mvp), timeline_weeks: Number(body.timeline) || 1, pointers: str(body.pointers), terms_and_conditions: str(body.tncs),
        status: "sent_to_client", generated_pdf_url: quoteFile(q.id),
      });
      tellClient("quote_sent", `Your quote for '${q.project_name}' is ready: ${usd(q.final_price)} over ${q.timeline_weeks} weeks.`, true);
    } else if (c === "accept") {
      if (!client.signature_image) throw new ApiError("Please upload your signature in your Profile before signing this quote.", { requires_signature: true });
      Object.assign(q, { status: "accepted", signed_pdf_url: quoteFile(q.id, true) });
      Object.assign(e, { status: "active", direct_chat_unlocked: true });
      client.assignment_status = "active";
      if (!e.milestones.length) {
        const days = q.timeline_weeks * 7;
        e.milestones = makeMilestones(e.id, [
          ["Kick-off", 5, "in_progress", "both"], ["First findings", Math.round(days * 0.35), "not_started", "consultant"],
          ["Draft recommendations", Math.round(days * 0.7), "not_started", "consultant"], ["Final report and handover", days, "not_started", "consultant"],
        ]);
      }
      aiMessage(db, e.id, client.id, `The quote for '${q.project_name}' has been signed. You can now message your consultant directly. Signed document: ${q.signed_pdf_url}`);
      tellConsultant("quote_accepted", `${client.organization_name} accepted the quote for '${q.project_name}'.`);
    } else if (c === "reject") {
      const reason = str(body.reason);
      Object.assign(q, { status: "revision_requested", client_amendments: reason || q.client_amendments });
      aiMessage(db, e.id, client.id, reason || "I'd like to request changes to this quote.", "client");
      aiMessage(db, e.id, client.id, "Got it. I've told your consultant that this quote needs a revision.");
      tellConsultant("quote_rejected", `${client.organization_name} declined the quote for '${q.project_name}'.${reason ? ` Reason: ${reason}` : ""}`);
    } else if (c === "request_amendment") {
      const text = str(body.amendment_text);
      if (!text) throw new ApiError("Please describe the change you'd like to request.");
      const review = live.amendment ?? reviewAmendment(text, q.final_price, q.timeline_weeks);
      Object.assign(q, {
        status: "negotiating", client_amendments: text, pending_amendment_text: text, pending_suggested_price: review.price, pending_suggested_timeline_weeks: review.weeks,
        pending_suggested_pointers: live.amendment?.pointers ?? q.pointers, pending_amendment_explanation: review.explanation,
      });
      aiMessage(db, e.id, client.id, text, "client");
      aiMessage(db, e.id, client.id, "Thanks. I've reviewed your request and passed a suggestion to your consultant for their sign-off.");
      tellConsultant("quote_amendment_requested", `${client.organization_name} asked for a change to the quote for '${q.project_name}': "${text}"`);
    } else if (c === "resolve_amendment") {
      if (body.approved) {
        Object.assign(q, {
          final_price: Number(body.final_price) || q.final_price, timeline_weeks: Number(body.timeline_weeks) || q.timeline_weeks, pointers: str(body.pointers),
          terms_and_conditions: str(body.terms_and_conditions), ai_review_notes: q.pending_amendment_explanation,
        });
        tellClient("quote_updated", `Your consultant updated the quote for '${q.project_name}': ${usd(q.final_price)} over ${q.timeline_weeks} weeks.`, true);
      } else {
        tellClient("quote_amendment_rejected", `Your consultant reviewed your request and decided to keep the quote for '${q.project_name}' as it is.`);
      }
      clearPending();
      q.status = "sent_to_client";
    }
    return { success: true };
  }

  /* ── Client ── */

  if (path === "/engagements/create/") {
    const client = find(db.clients, userId, "Client");
    const description = str(body.description);
    if (!description) throw new ApiError("Description is required.");
    const e = makeEngagement({
      id: uid(), client_id: client.id, title: str(body.title) || "New Engagement", description, task: str(body.task), scope: list(body.services), domain: str(body.domain), stage: str(body.stage),
    });
    db.engagements.push(e);
    matchConsultant(db, e, client, live);
    return { success: true, engagement_id: e.id };
  }

  if (path === "/payments/process/") {
    const e = engagementById(body.engagement_id);
    const q = latestQuote(e);
    if (!q) throw new ApiError("Engagement or active quote not found.");
    const done = paymentsOf(e);
    const total = done[0]?.total ?? Math.max(1, Number(body.installments) || 1);
    const remaining = q.final_price - done.reduce((sum, p) => sum + p.amount, 0);
    const settles = body.action === "settle" || done.length + 1 >= total;
    const amount = settles ? remaining : q.final_price / total;
    if (amount <= 0) throw new ApiError("This engagement is already paid in full.");
    db.payments.push({
      id: uid(), engagement_id: e.id, amount, fee: amount * PLATFORM_FEE, net: amount * (1 - PLATFORM_FEE), currency: "USD", number: settles ? total : done.length + 1, total,
      status: "paid", paid_at: now(), gateway_payment_id: `DEMO_${uid().slice(0, 8)}`,
    });
    e.payment_status = settles ? "paid" : "partially_paid";
    if (e.consultant_id) {
      const d = new Date();
      let payout = db.payouts.find(p => p.consultant_id === e.consultant_id && p.month === d.getMonth() + 1 && p.year === d.getFullYear() && p.status !== "paid");
      if (!payout) {
        payout = { id: uid(), consultant_id: e.consultant_id, month: d.getMonth() + 1, year: d.getFullYear(), gross: 0, fee: 0, referral_bonus: 0, total_due: 0, status: "pending", paid_at: null };
        db.payouts.push(payout);
      }
      payout.gross += amount;
      payout.fee += amount * PLATFORM_FEE;
      payout.total_due = payout.gross - payout.fee + payout.referral_bonus;
      notify(db, "consultant", e.consultant_id, "payment_received", `${clientOf(e).organization_name} paid ${usd(amount)} for '${e.title}'.`, e.id);
    }
    return { success: true, payment_status: e.payment_status };
  }

  if (a === "engagements" && c === "request_reassignment") {
    const e = engagementById(b);
    const client = clientOf(e);
    const reason = str(body.reason);
    Object.assign(e, { consultant_id: null, acceptance: "pending", reassign_requested: true, reassign_reason: reason, direct_chat_unlocked: false });
    for (const q of e.quotes) if (["pending_admin", "sent_to_client", "negotiating"].includes(q.status)) q.status = "archived";
    client.assignment_status = "unassigned";
    notify(db, "admin", null, "reassignment_requested", `${client.organization_name} requested a different consultant. Reason: ${reason || "Not specified"}`, e.id);
    return { success: true };
  }

  if (a === "engagements" && c === "noc") {
    const e = engagementById(b);
    const client = clientOf(e);
    if (d === "generate") {
      if (!client.signature_image) throw new ApiError("Please upload your signature in your Profile before generating the NOC.", { requires_signature: true });
      const clauses = str(body.clauses);
      if (!clauses) throw new ApiError("Please provide the clause(s) for the NOC.");
      Object.assign(e, { noc_requested: true, noc_status: "consultant_review", noc_pending_clauses: clauses, noc_ai_suggestion: live.noc?.clauses ?? `${clauses.replace(/\.?$/, ".")} This applies only to the work agreed in the signed quote.` });
      aiMessage(db, e.id, client.id, clauses, "client");
      aiMessage(db, e.id, client.id, "Your requested NOC clauses have been sent to your consultant for review.");
      if (e.consultant_id) {
        aiMessage(db, e.id, e.consultant_id, `Your client has requested a Non-Objection Certificate: "${clauses}"${live.noc?.explanation ? `\n\nAI Mediator: ${live.noc.explanation}` : ""}\n\nReview it here to accept or ask for changes.`);
        notify(db, "consultant", e.consultant_id, "noc_submitted", `${client.organization_name} submitted a Non-Objection Certificate for your review.`, e.id);
      }
      return { success: true };
    }
    const notes = str(body.notes);
    let reply: string;
    if (body.approved) {
      if (!consultantOf(e)?.signature_image) throw new ApiError("Please upload your signature in your Profile before approving the NOC.", { requires_signature: true });
      Object.assign(e, { noc_clauses: str(body.final_clauses) || e.noc_ai_suggestion || e.noc_pending_clauses, noc_status: "signed", noc_document_url: nocFile(e.id) });
      reply = "The consultant has approved the Non-Objection Certificate.";
    } else {
      e.noc_status = "pending";
      reply = `The consultant asked for changes to the NOC clauses: ${notes || "Please revise and resubmit."}`;
    }
    Object.assign(e, { noc_pending_clauses: null, noc_ai_suggestion: null });
    const text = body.approved ? `${reply} Final document: ${e.noc_document_url}` : reply;
    aiMessage(db, e.id, userId, text);
    aiMessage(db, e.id, client.id, text);
    notify(db, "client", client.id, "noc_reviewed", reply, e.id);
    return { success: true };
  }

  if (a === "client") {
    const client = find(db.clients, userId, "Client");
    const engagements = db.engagements.filter(e => e.client_id === client.id);
    const quotes = engagements.flatMap(e => e.quotes.map(q => quoteView(q, e)));
    if (c === "signature") {
      client.signature_image = str(body.data_url);
      return { success: true, signature_image: client.signature_image };
    }
    if (c === "quotes") return { client, quotes: newest(quotes, q => q.created_at) };
    if (c === "payments") {
      return {
        payments: newest(db.payments.filter(p => engagements.some(e => e.id === p.engagement_id)), p => p.paid_at).map(p => {
          const e = find(engagements, p.engagement_id, "Engagement");
          return { ...p, engagement_title: e.title, engagement_scope: e.scope, installment: `${p.number}/${p.total}` };
        }),
      };
    }
    if (c === "engagements") {
      return {
        engagements: newest(engagements, e => e.start_date).map(e => {
          const total_price = latestQuote(e)?.final_price ?? 0;
          const done = paymentsOf(e);
          const paid_amount = done.reduce((sum, p) => sum + p.amount, 0);
          return {
            ...e, consultant: publicConsultant(consultantOf(e)), milestones: byDue(e), quotes: newest(e.quotes, q => q.created_at),
            financials: { total_price, paid_amount, remaining_amount: total_price - paid_amount, paid_count: done.length, total_parts: done[0]?.total ?? 1 },
          };
        }),
      };
    }
    const committed = engagements.reduce((sum, e) => sum + (latestQuote(e)?.final_price ?? 0), 0);
    return {
      client,
      stats: {
        active_engagements: engagements.filter(e => e.status === "active").length, total_engagements: engagements.length,
        pending_quotes: quotes.filter(q => q.status === "pending_admin" || q.status === "sent_to_client").length,
        total_spend_usd: engagements.flatMap(paymentsOf).reduce((sum, p) => sum + p.amount, 0), total_commitment_usd: committed, total_budget: committed,
      },
    };
  }

  /* ── Consultant ── */

  if (path === "/consultant/leads/respond/") {
    const e = engagementById(body.engagement_id);
    if (body.action === "accept") {
      e.acceptance = "accepted";
    } else {
      Object.assign(e, { consultant_id: null, acceptance: "declined" });
      clientOf(e).assignment_status = "unassigned";
      notify(db, "admin", null, "lead_declined", `The matched consultant declined '${e.title}'. It needs a new consultant.`, e.id);
    }
    return { success: true };
  }
  if (path === "/consultant/leads/negotiate/") {
    const e = engagementById(body.engagement_id);
    const q = latestQuote(e);
    if (!q) throw new ApiError("Engagement or quote not found.");
    const counter = Number(body.counter_price);
    if (!(counter > 0)) throw new ApiError("Enter an amount above zero.");
    const note = live.settled?.note || "This is halfway between the suggested fee and your request, based on the extra work you described.";
    Object.assign(q, {
      counter_price: counter, final_price: live.settled?.price ?? Math.round((counter + q.final_price) / 200) * 100, negotiation_reason: str(body.reason),
      status: "sent_to_client", generated_pdf_url: quoteFile(q.id),
    });
    e.acceptance = "accepted";
    const text = `Your quote for '${q.project_name}' is ready: ${usd(q.final_price)} over ${q.timeline_weeks} weeks.`;
    aiMessage(db, e.id, e.client_id, `${text} Document: ${q.generated_pdf_url}`);
    notify(db, "client", e.client_id, "quote_sent", text, e.id);
    return { success: true, settled_price: q.final_price, note };
  }

  if (a === "consultant") {
    const me = find(db.consultants, userId, "Consultant");
    const mine = db.engagements.filter(e => e.consultant_id === me.id);
    if (b === "profile") {
      if (!isPost) return { profile: { ...me } };
      for (const key of ["full_name", "phone", "bio", "linkedin_url", "availability_status"] as const) if (typeof body[key] === "string") me[key] = body[key];
      if ("years_experience" in body) me.years_experience = typeof body.years_experience === "number" ? body.years_experience : null;
      if (Array.isArray(body.domain_expertise)) me.domain_expertise = list(body.domain_expertise);
      if (typeof body.resume_url === "string") me.resume_url = body.resume_url || null;
      return { success: true };
    }
    if (c === "signature") {
      me.signature_image = str(body.data_url);
      return { success: true, signature_image: me.signature_image };
    }
    if (c === "upload_resume") {
      me.resume_url = `/media/resumes/${me.id}.pdf`;
      if (!live.resume) throw new ApiError(str(body.resume_text) ? "The AI couldn't read your resume right now, so your profile is unchanged. Please try again." : "We couldn't find any text in that file. Please upload a PDF with selectable text.");
      me.years_experience = live.resume.years_experience ?? me.years_experience;
      if (live.resume.domain_expertise.length) me.domain_expertise = live.resume.domain_expertise;
      me.bio = live.resume.bio || me.bio;
      return { success: true, resume_url: me.resume_url, parsed_data: { years_experience: me.years_experience, domain_expertise: me.domain_expertise, bio: me.bio } };
    }
    if (c === "upload_kyc") {
      const type = str(body.document_type);
      const doc = { id: `k-${me.id}-${type}`, type, status: "submitted" as const, submitted_at: now(), reason: null };
      me.kyc_documents = [...me.kyc_documents.filter(k => k.type !== type), doc];
      me.kyc_status = me.kyc_documents.some(k => k.status === "rejected") ? "flagged" : "partial";
      return { success: true, document_id: doc.id, status: doc.status };
    }
    if (c === "clients") {
      return {
        clients: newest(mine.filter(e => e.acceptance === "accepted"), e => e.start_date).map(e => {
          const client = clientOf(e);
          return {
            ...e, id: client.id, engagement_id: e.id, name: client.organization_name, contact: client.contact_name, domain: client.domain_tags[0] ?? "General", start: e.start_date, end: e.end_date,
            project_name: client.project_name, project_summary: client.project_summary, milestones: byDue(e), latest_quote: latestQuote(e) ?? null,
          };
        }),
      };
    }
    if (c === "assigned-leads") {
      return {
        leads: newest(mine.filter(e => e.acceptance !== "accepted"), e => e.created_at).map(e => {
          const client = clientOf(e);
          const q = latestQuote(e);
          return {
            id: e.id, title: e.title, client_name: client.organization_name, project_name: client.project_name, project_summary: e.description, domain_tags: [e.domain].filter(Boolean),
            scope: e.scope, stage: e.stage, created_at: e.created_at,
            price_info: q ? { ai_price: q.ai_recommended_price, final_price: q.final_price, counter_price: q.counter_price, status: q.status } : null,
          };
        }),
      };
    }
    if (c === "referrals") {
      if (isPost) {
        const value = Number(body.estimated_value);
        if (!(value > 0)) throw new ApiError("Estimated value: Enter an amount above zero.");
        db.leads.push({
          id: uid(), consultant_id: me.id, organization_name: str(body.organization_name), contact_email: str(body.contact_email), contact_phone: null, domain: str(body.domain),
          engagement_type: str(body.engagement_type), source: str(body.source), description: str(body.description), estimated_value: value, pipeline_stage: "submitted",
          referral_bonus_amount: null, referral_bonus_status: "not_applicable", submitted_at: now(),
        });
      }
      return { referrals: newest(db.leads.filter(l => l.consultant_id === me.id), l => l.submitted_at) };
    }
    if (c === "earnings") {
      return {
        payments: newest(db.payments.filter(p => mine.some(e => e.id === p.engagement_id)), p => p.paid_at).map(p => {
          const e = find(mine, p.engagement_id, "Engagement");
          return { ...p, client_name: clientOf(e).organization_name, title: e.title, scope: e.scope, gross: p.amount, installment: `${p.number}/${p.total}` };
        }),
        payouts: db.payouts.filter(p => p.consultant_id === me.id).sort((x, y) => y.year - x.year || y.month - x.month),
      };
    }
  }

  /* ── Admin ── */

  if (a === "admin" && role === "admin") {
    const nameOf = (id: string) => find(db.consultants, id, "Consultant").full_name;
    switch (path) {
      case "/admin/leads/":
        return { leads: newest(db.leads, l => l.submitted_at).map(l => ({ ...l, submitted_by: nameOf(l.consultant_id) })) };
      case "/admin/leads/update/":
        find(db.leads, body.lead_id, "Lead").pipeline_stage = str(body.pipeline_stage);
        return { success: true };
      case "/admin/clients/":
        return {
          clients: newest(db.clients, x => x.onboarded_at).map(x => ({
            id: x.id, organization: x.organization_name, contact: x.contact_name, email: x.email, country: x.country, status: x.assignment_status, joined_at: x.onboarded_at,
          })),
        };
      case "/admin/consultants/":
        return {
          consultants: newest(db.consultants, x => x.onboarded_at).map(x => ({
            id: x.id, full_name: x.full_name, email: x.email, phone: x.phone, years_experience: x.years_experience, expertise: x.domain_expertise, status: x.availability_status, kyc: x.kyc_status, rating: x.rating,
            kyc_documents: x.kyc_documents.map(k => ({ id: k.id, type: k.type, url: `/media/kyc_docs/${k.id}.pdf`, status: k.status, submitted_at: k.submitted_at, rejection_reason: k.reason })),
          })),
        };
      case "/admin/review_kyc/": {
        const who = db.consultants.find(x => x.kyc_documents.some(k => k.id === body.document_id));
        const doc = who?.kyc_documents.find(k => k.id === body.document_id);
        if (!who || !doc) throw new ApiError("Document not found.");
        doc.status = body.action === "approve" ? "verified" : "rejected";
        doc.reason = body.action === "approve" ? null : str(body.reason);
        who.kyc_status = who.kyc_documents.some(k => k.status === "rejected") ? "flagged"
          : who.kyc_documents.length >= 3 && who.kyc_documents.every(k => k.status === "verified") ? "verified" : "partial";
        notify(db, "consultant", who.id, "kyc_reviewed", `Your document was ${doc.status === "verified" ? "approved" : "rejected"}.`, null);
        return { success: true };
      }
      case "/admin/projects/all/":
        return {
          engagements: newest(db.engagements, e => e.created_at).map(e => ({
            ...e, client_name: clientOf(e).organization_name, consultant_name: consultantOf(e)?.full_name ?? "Unassigned",
            milestones_total: e.milestones.length, milestones_done: e.milestones.filter(m => m.status === "completed").length,
          })),
        };
      case "/admin/projects/assign/": {
        const e = find(db.engagements, body.engagement_id, "Engagement");
        const who = find(db.consultants, body.consultant_id, "Consultant");
        Object.assign(e, { consultant_id: who.id, acceptance: "pending", reassign_requested: false, reassign_reason: null });
        clientOf(e).assignment_status = "assigned";
        if (!e.quotes.some(q => q.status !== "archived")) priceEngagement(e, e.title, live.price);
        notify(db, "consultant", who.id, "lead_assigned", `You have been matched with ${clientOf(e).organization_name} for '${e.title}'.`, e.id);
        return { success: true };
      }
      case "/admin/payments/":
        return {
          payments: newest(db.payments, p => p.paid_at).map(p => {
            const e = find(db.engagements, p.engagement_id, "Engagement");
            return { ...p, title: e.title, scope: e.scope, client_name: clientOf(e).organization_name, consultant_name: consultantOf(e)?.full_name ?? null, installment: `${p.number}/${p.total}` };
          }),
          payouts: [...db.payouts].sort((x, y) => y.year - x.year || y.month - x.month).map(p => ({ ...p, consultant_name: nameOf(p.consultant_id) })),
        };
      case "/admin/disputes/":
        return {
          tickets: newest(db.tickets, t => t.updated_at).map(({ messages, ...t }) => {
            const e = find(db.engagements, t.engagement_id, "Engagement");
            return {
              ...t, client_name: clientOf(e).organization_name, consultant_name: consultantOf(e)?.full_name ?? null,
              last_message: messages.findLast(m => m.sender_type === "client" || m.sender_type === "consultant")?.text ?? null,
            };
          }),
        };
    }
  }

  throw new ApiError(`The demo has no data for ${path}`);
}

export async function mockRequest<T>(request: MockRequest): Promise<T> {
  await new Promise(resolve => setTimeout(resolve, request.body === undefined ? 60 : 200));
  const live = request.body === undefined ? {} : await askLive(request, readDb());
  // Read after the AI has answered: another tab may have saved something meanwhile
  const db = readDb();
  const before = request.body === undefined ? "" : JSON.stringify(db);
  const result = handle(request, db, live);
  // Copied so pages can never change the stored data by accident
  const copy = JSON.parse(JSON.stringify(result)) as T;
  if (before && JSON.stringify(db) !== before) writeDb(db);
  return copy;
}

/** Shrinks an uploaded image so it fits in browser storage. */
export async function imageToDataUrl(file: File) {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new ApiError("That image couldn't be read. Please use a PNG or JPG.");
  }
  const scale = Math.min(1, 600 / image.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

/** The text of a PDF, read in the browser. Empty when there is none, e.g. for a scan. */
export async function pdfText(file: File) {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(await file.arrayBuffer())), { mergePages: true });
    return text.slice(0, 10_000);
  } catch {
    return "";
  }
}

/** Stored files don't exist in the demo: their paths open a page that draws the document. */
export const fileUrl = (path: string) => (path.startsWith("/media/") ? `/document?f=${encodeURIComponent(path)}` : path);

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}
