/* Asks the real AI for whatever a request needs, before the mock server handles it.
   Anything missing from the result falls back to the prepared answers in ai.ts. */

import type { AiInput, AiTask, ChatTurn } from "@/lib/ai/prompts";
import { dayFromNow, type Db, type DbEngagement, type DbQuote, type Role } from "./seed";

export interface LivePrice { price: number; low: number; high: number; weeks: number; rationale: string; scope: string; confidence: number }

export interface Live {
  reply?: string;
  tags?: { domain_tags: string[]; engagement_scope: string[] };
  /** null means the AI found nobody suitable. */
  match?: string | null;
  price?: LivePrice;
  amendment?: { price: number; weeks: number; pointers: string | null; explanation: string };
  update?: { price: number | null; weeks: number | null; pointers: string | null; explanation: string };
  noc?: { clauses: string; explanation: string };
  settled?: { price: number; note: string };
  resume?: { years_experience: number | null; domain_expertise: string[]; bio: string };
}

type Json = Record<string, unknown>;

async function ask<T>(task: AiTask, input: AiInput): Promise<T | undefined> {
  try {
    const res = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task, input }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data.result as T;
  } catch (err) {
    console.warn(`AI "${task}" is using a prepared answer:`, err instanceof Error ? err.message : err);
  }
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const positive = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
const weeksOf = (v: unknown) => { const n = positive(v); return n && Math.min(104, Math.max(1, Math.round(n))); };
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

const latest = (e?: DbEngagement) => e && [...e.quotes].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

const quoteRecord = (q: DbQuote) => [
  `Project: ${q.project_name}`, `Price: ${usd(q.final_price)}`, `Timeline: ${q.timeline_weeks} weeks`, `Status: ${q.status.replace(/_/g, " ")}`,
  `First delivery: ${q.mvp_description || "not given"}`, `Deliverables: ${q.pointers || "not given"}`, `Terms: ${q.terms_and_conditions || "not given"}`,
].join("\n");

/** Both sides read a dispute, so this leaves out platform fees, contact details and unsent quotes. */
function projectRecord(db: Db, e: DbEngagement) {
  const q = [...e.quotes].reverse().find(x => x.status === "accepted" || x.status === "sent_to_client");
  const payments = db.payments.filter(p => p.engagement_id === e.id);
  return [
    `Today's date: ${dayFromNow(0)}`, `Client: ${db.clients.find(c => c.id === e.client_id)?.organization_name}`,
    `Consultant: ${db.consultants.find(c => c.id === e.consultant_id)?.full_name ?? "Not assigned yet"}`, `Project: ${e.title}`, `Services: ${e.scope.join(", ")}`, `Status: ${e.status}`,
    `Start date: ${e.start_date}`, `Description: ${e.description}`, q ? `Quote: ${usd(q.final_price)}, ${q.status.replace(/_/g, " ")}. Deliverables: ${q.pointers}` : "Quote: none shared with the client yet",
    `Payment status: ${e.payment_status.replace(/_/g, " ")}`, ...payments.map(p => `- Paid ${usd(p.amount)} on ${p.paid_at.slice(0, 10)}`), "Milestones:",
    ...(e.milestones.length ? e.milestones.map(m => `- ${m.name}: due ${m.due_date}, ${m.status.replace(/_/g, " ")}, responsible: ${m.owner === "both" ? "client and consultant jointly" : `${m.owner} only`}`) : ["- None recorded"]),
  ].join("\n");
}

interface Project { title: string; description: string; task: string; domain: string; scope: string[]; stage: string; country: string }

const describe = (p: Project) => [
  `Title: ${p.title}`, `Industry: ${p.domain || "not given"}`, `Services: ${p.scope.join(", ") || "not given"}`, `Stage: ${p.stage || "not given"}`, `Country: ${p.country || "not given"}`,
  `Description: ${p.description}`, `Objective: ${p.task || "not given"}`,
].join("\n");

async function price(p: Project): Promise<LivePrice | undefined> {
  const r = await ask<Json>("price", { record: describe(p) });
  const amount = positive(r?.recommended_price_usd);
  if (!r || !amount) return;
  const round = (n: number) => Math.max(100, Math.round(n / 100) * 100);
  return {
    price: round(amount), low: Math.min(round(amount), round(positive(r.price_range_low) ?? amount * 0.88)), high: Math.max(round(amount), round(positive(r.price_range_high) ?? amount * 1.15)),
    weeks: weeksOf(r.estimated_duration_weeks) ?? 8, rationale: str(r.pricing_rationale), scope: str(r.ai_scope_of_work), confidence: Math.min(1, positive(r.confidence_score) ?? 0.5),
  };
}

async function match(db: Db, p: Project): Promise<string | null | undefined> {
  const free = db.consultants.filter(c => c.availability_status === "available");
  if (!free.length) return null;
  const r = await ask<Json>("match", {
    record: describe(p), options: free.map(c => `id: ${c.id} | expertise: ${c.domain_expertise.join(", ") || "not given"} | experience: ${c.years_experience ?? "unknown"} years | bio: ${c.bio || "not given"}`),
  });
  if (!r) return;
  if (r.consultant_id === null) return null;
  return free.find(c => c.id === r.consultant_id)?.id;
}

// A request to see the quote is answered from the stored figures, so they are always exact
const SHOW_QUOTE = /\b(send|resend|show|view|see|open)\b.*\b(quote|pdf|document)\b|\b(current|my) (quote|price)\b|\bquote status\b|\bstatus of (my|the) quote\b/i;
const CHANGE_QUOTE = /chang|updat|increas|decreas|lower|reduc|discount|rais|bump|exten|short|revis|amend|adjust|\bset\b/i;

export const wantsQuote = (text: string) => SHOW_QUOTE.test(text) && !CHANGE_QUOTE.test(text);

export async function askLive({ role, userId, path, body: raw }: { role: Role; userId?: string; path: string; body?: unknown }, db: Db): Promise<Live> {
  const body = (raw ?? {}) as Json;
  const text = str(body.text);
  const [a, b, c, d] = path.split("/").filter(Boolean);
  const own = (e?: DbEngagement) => (e && (role === "admin" || e.client_id === userId || e.consultant_id === userId) ? e : undefined);
  const engagement = (id: unknown) => own(db.engagements.find(e => e.id === id));
  const countryOf = (e: DbEngagement) => db.clients.find(x => x.id === e.client_id)?.country ?? "";

  if (path === "/advisory/chat/") {
    const messages = (Array.isArray(body.messages) ? body.messages : []) as { role: string; content: string }[];
    return {
      reply: await ask<string>("chat", {
        record: messages.find(m => m.role === "system")?.content,
        turns: messages.filter((m): m is ChatTurn => m.role === "user" || m.role === "assistant").slice(-8),
      }),
    };
  }

  if (path === "/onboarding/suggest-scope/") {
    const options = list(body.domain_candidates), moreOptions = list(body.scope_candidates);
    const r = await ask<Json>("tags", { text: `${str(body.project_summary)}\nObjective: ${str(body.task) || "not given"}`, options, moreOptions });
    return r ? { tags: { domain_tags: options.filter(t => list(r.domain_tags).includes(t)), engagement_scope: moreOptions.filter(t => list(r.engagement_scope).includes(t)) } } : {};
  }

  if (path === "/quotes/generate/" || path === "/engagements/create/") {
    const signup = path === "/quotes/generate/";
    if (signup && db.clients.some(x => x.email === str(body.email).toLowerCase())) return {};
    const project: Project = {
      title: str(signup ? body.project_name : body.title), description: str(signup ? body.project_summary : body.description), task: str(body.task),
      domain: signup ? list(body.domain_tags).join(", ") : str(body.domain), scope: list(signup ? body.engagement_scope : body.services), stage: str(signup ? body.project_stage : body.stage),
      country: signup ? str(body.country) : db.clients.find(x => x.id === userId)?.country ?? "",
    };
    if (!project.description) return {};
    const [matched, priced] = await Promise.all([match(db, project), price(project)]);
    return { match: matched, price: priced };
  }

  if (path === "/quotes/ai_price/" || path === "/admin/projects/assign/") {
    const e = engagement(body.engagement_id);
    if (!e || (a === "admin" && e.quotes.some(q => q.status !== "archived"))) return {};
    return { price: await price({ ...e, country: countryOf(e) }) };
  }

  if (a === "engagements" && c === "messages" && d === "ai_chat") {
    const e = engagement(b);
    const q = latest(e);
    if (!e || !q || q.status === "archived" || wantsQuote(text)) return {};
    if (role === "consultant" && CHANGE_QUOTE.test(text) && (q.status === "sent_to_client" || q.status === "negotiating")) {
      const r = await ask<Json>("quote_update", { record: quoteRecord(q), text });
      return r ? { update: { price: positive(r.new_price), weeks: weeksOf(r.new_timeline_weeks), pointers: str(r.new_pointers) || null, explanation: str(r.explanation) } } : {};
    }
    const history = db.messages.filter(m => m.engagement_id === e.id && m.is_ai_thread && m.owner === userId).sort((x, y) => x.created_at.localeCompare(y.created_at)).slice(-7);
    return {
      reply: await ask<string>("quote_chat", {
        record: quoteRecord(q), role, turns: [...history.map((m): ChatTurn => ({ role: m.sender_type === "system_ai" ? "assistant" : "user", content: m.text })), { role: "user", content: text }],
      }),
    };
  }

  if (path === "/ai_mediator/send_message/") {
    const ticket = db.tickets.find(t => t.id === body.ticket_id);
    const e = engagement(ticket?.engagement_id);
    if (!ticket || !e || ticket.status !== "open") return {};
    return {
      reply: await ask<string>("mediator", {
        record: projectRecord(db, e), role,
        turns: [...ticket.messages.map((m): ChatTurn => ({ role: m.sender_type === "system" ? "assistant" : "user", content: m.text })), { role: "user", content: text }],
      }),
    };
  }

  if (a === "quotes" && c === "request_amendment") {
    const q = db.engagements.filter(own).flatMap(e => e.quotes).find(x => x.id === b);
    const request = str(body.amendment_text);
    if (!q || !request) return {};
    const r = await ask<Json>("amendment", { record: quoteRecord(q), text: request });
    if (!r || !str(r.explanation)) return {};
    const kept = r.decision === "rejected";
    return {
      amendment: {
        price: (!kept && positive(r.updated_price)) || q.final_price, weeks: (!kept && weeksOf(r.updated_timeline_weeks)) || q.timeline_weeks,
        pointers: (!kept && str(r.updated_pointers)) || q.pointers, explanation: str(r.explanation),
      },
    };
  }

  if (a === "engagements" && c === "noc" && d === "generate") {
    const e = engagement(b);
    const clauses = str(body.clauses);
    if (!e || !clauses || !db.clients.find(x => x.id === e.client_id)?.signature_image) return {};
    const r = await ask<Json>("noc", { record: `${e.title} (${e.domain})`, text: clauses });
    return r ? { noc: { clauses: str(r.suggested_clauses) || clauses, explanation: str(r.explanation) } } : {};
  }

  if (path === "/consultant/leads/negotiate/") {
    const e = engagement(body.engagement_id);
    const q = latest(e);
    const counter = positive(body.counter_price);
    if (!e || !q || !counter) return {};
    const r = await ask<Json>("settle", {
      record: `${describe({ ...e, country: countryOf(e) })}\nSuggested price: ${usd(q.final_price)}\nWhy: ${q.ai_rationale}`, text: `${usd(counter)}. Reason: "${str(body.reason)}"`,
    });
    const settled = positive(r?.settled_price);
    // A settlement always lands between the two offers
    return r && settled ? { settled: { price: Math.round(Math.min(Math.max(settled, Math.min(counter, q.final_price)), Math.max(counter, q.final_price))), note: str(r.mediation_note) } } : {};
  }

  if (a === "consultant" && c === "upload_resume" && str(body.resume_text)) {
    const r = await ask<Json>("resume", { text: str(body.resume_text) });
    return r ? { resume: { years_experience: positive(r.years_experience), domain_expertise: list(r.domain_expertise).slice(0, 8), bio: str(r.bio) } } : {};
  }

  return {};
}
