/* Dummy data for the demo. Every person, company and figure here is made up.
   Dates are relative to the day the data is created, so the demo never looks stale. */

export type Role = "public" | "admin" | "client" | "consultant";

export interface DbClient {
  id: string; organization_name: string; contact_name: string; email: string; phone: string; country: string;
  domain_tags: string[]; engagement_scope: string[]; project_stage: string; project_name: string; project_summary: string;
  assignment_status: string; onboarded_at: string; signature_image: string | null;
}

export interface DbKyc { id: string; type: string; status: "submitted" | "verified" | "rejected"; submitted_at: string; reason: string | null }

export interface DbConsultant {
  id: string; full_name: string; email: string; phone: string | null; domain_expertise: string[]; bio: string | null;
  years_experience: number | null; linkedin_url: string | null; availability_status: string; kyc_status: string; rating: number;
  resume_url: string | null; signature_image: string | null; onboarded_at: string; kyc_documents: DbKyc[];
}

export interface DbMilestone { id: string; name: string; due_date: string; status: string; owner: string; notes: string }

export interface DbQuote {
  id: string; project_name: string; mvp_description: string | null; timeline_weeks: number; pointers: string | null; terms_and_conditions: string | null;
  generated_pdf_url: string | null; signed_pdf_url: string | null;
  ai_recommended_price: number; ai_price_range_low: number; ai_price_range_high: number; ai_rationale: string; ai_scope_of_work: string;
  ai_confidence_score: number; ai_estimated_weeks: number; final_price: number; counter_price: number | null; negotiation_reason: string | null;
  client_amendments: string | null; ai_review_notes: string | null; pending_amendment_text: string | null; pending_suggested_price: number | null;
  pending_suggested_timeline_weeks: number | null; pending_suggested_pointers: string | null; pending_amendment_explanation: string | null;
  status: string; created_at: string;
}

export interface DbEngagement {
  id: string; client_id: string; consultant_id: string | null; title: string; description: string; task: string; scope: string[]; domain: string; stage: string;
  noc_requested: boolean; noc_clauses: string | null; noc_document_url: string | null; noc_status: string; noc_pending_clauses: string | null; noc_ai_suggestion: string | null;
  reassign_requested: boolean; reassign_reason: string | null; direct_chat_unlocked: boolean; status: string; payment_status: string; acceptance: string;
  start_date: string; end_date: string | null; created_at: string; milestones: DbMilestone[]; quotes: DbQuote[];
}

export interface DbPayment {
  id: string; engagement_id: string; amount: number; fee: number; net: number; currency: string; number: number; total: number;
  status: string; paid_at: string; gateway_payment_id: string;
}

export interface DbPayout {
  id: string; consultant_id: string; month: number; year: number; gross: number; fee: number; referral_bonus: number; total_due: number; status: string; paid_at: string | null;
}

export interface DbLead {
  id: string; consultant_id: string; organization_name: string; contact_email: string; contact_phone: string | null; domain: string; engagement_type: string;
  source: string; description: string; estimated_value: number; pipeline_stage: string; referral_bonus_amount: number | null; referral_bonus_status: string; submitted_at: string;
}

/** `owner` is set on AI messages: the client or consultant whose private AI thread this is. */
export interface DbMessage { id: string; engagement_id: string; sender_type: string; text: string; created_at: string; is_ai_thread: boolean; owner: string | null }

export interface DbTicketMessage { id: string; sender_type: "client" | "consultant" | "system" | "admin"; text: string; created_at: string }

export interface DbTicket {
  id: string; engagement_id: string; created_by_type: "client" | "consultant"; status: "open" | "escalated" | "resolved"; created_at: string; updated_at: string;
  messages: DbTicketMessage[];
}

export interface DbNotification {
  id: string; role: Role; recipient: string | null; notif_type: string; message: string; engagement_id: string | null; is_read: boolean; created_at: string;
}

export interface Db {
  version: number; createdAt: number;
  clients: DbClient[]; consultants: DbConsultant[]; engagements: DbEngagement[]; payments: DbPayment[]; payouts: DbPayout[];
  leads: DbLead[]; messages: DbMessage[]; tickets: DbTicket[]; notifications: DbNotification[];
}

/** Raise this when the seed data changes, so browsers with an older copy get the new one. */
export const SEED_VERSION = 1;

/** The accounts the login pages sign in to by default. */
export const DEMO = {
  admin: { name: "Demo Admin", email: "admin@conssor.example" },
  client: { id: "cl-halden", email: "sofia@halden.example" },
  consultant: { id: "co-ananya", email: "ananya@experts.example" },
};

export const PLATFORM_FEE = 0.12;

const pad = (n: number) => String(n).padStart(2, "0");

/** A local calendar day, `offset` days from today. */
export function dayFromNow(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const daysAgo = (days: number) => hoursAgo(days * 24 + 2);

/** The given day of an earlier month. For this month (0) it is never later than now. */
function monthsAgo(months: number, day: number) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - months, day, 11, 20);
  return new Date(Math.min(d.getTime(), now.getTime() - 60_000)).toISOString();
}

export const quoteFile = (id: string, signed = false) => `/media/quotes/${signed ? "signed_" : ""}quote_${id}.pdf`;
export const nocFile = (engagementId: string) => `/media/noc/noc_${engagementId}.html`;

const signature = (name: string) => `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="90"><text x="16" y="58" font-family="Snell Roundhand,Segoe Script,cursive" font-size="38" font-style="italic" fill="#111820">${name}</text></svg>`,
)}`;

export function makeQuote(q: Partial<DbQuote> & Pick<DbQuote, "id" | "project_name" | "final_price" | "timeline_weeks" | "status" | "created_at">): DbQuote {
  const ai = q.ai_recommended_price ?? q.final_price;
  return {
    mvp_description: null, pointers: null, terms_and_conditions: null,
    generated_pdf_url: q.status === "pending_admin" ? null : quoteFile(q.id),
    signed_pdf_url: q.status === "accepted" ? quoteFile(q.id, true) : null,
    ai_recommended_price: ai, ai_price_range_low: Math.round(ai * 0.88), ai_price_range_high: Math.round(ai * 1.15),
    ai_rationale: "Based on the scope, the seniority needed and the expected number of weeks, compared with similar projects.",
    ai_scope_of_work: "Discovery and stakeholder interviews, analysis of the current state, a prioritised recommendation, and a handover with an implementation plan.",
    ai_confidence_score: 0.86, ai_estimated_weeks: q.timeline_weeks,
    counter_price: null, negotiation_reason: null, client_amendments: null, ai_review_notes: null, pending_amendment_text: null, pending_suggested_price: null,
    pending_suggested_timeline_weeks: null, pending_suggested_pointers: null, pending_amendment_explanation: null,
    ...q,
  };
}

export function makeEngagement(e: Partial<DbEngagement> & Pick<DbEngagement, "id" | "client_id" | "title" | "description" | "scope" | "domain" | "stage">): DbEngagement {
  return {
    consultant_id: null, task: "", noc_requested: false, noc_clauses: null, noc_document_url: null, noc_status: "not_requested", noc_pending_clauses: null,
    noc_ai_suggestion: null, reassign_requested: false, reassign_reason: null, direct_chat_unlocked: false, status: "active", payment_status: "unpaid",
    acceptance: "pending", start_date: dayFromNow(0), end_date: null, created_at: new Date().toISOString(), milestones: [], quotes: [],
    ...e,
  };
}

export const makeMilestones = (id: string, rows: [name: string, due: number, status: string, owner: string, notes?: string][]): DbMilestone[] =>
  rows.map(([name, due, status, owner, notes = ""], i) => ({ id: `${id}-m${i + 1}`, name, due_date: dayFromNow(due), status, owner, notes }));

const TERMS = "Payment in USD. Work starts when the quote is signed. Either side may end the engagement with 14 days' written notice.";

export function createSeed(): Db {
  const clients: DbClient[] = [
    {
      id: "cl-halden", organization_name: "Halden Energy", contact_name: "Sofia Lindqvist", email: DEMO.client.email, phone: "+46 555 0101", country: "Sweden",
      domain_tags: ["Energy & Utilities"], engagement_scope: ["Strategy & Advisory", "M&A Due Diligence"], project_stage: "Scale Stage", project_name: "Grid Modernisation Roadmap",
      project_summary: "We run a regional electricity network and need a five-year plan to modernise substations, connect more renewables and keep outages down while staying inside our regulated budget.",
      assignment_status: "active", onboarded_at: daysAgo(210), signature_image: signature("Sofia Lindqvist"),
    },
    {
      id: "cl-bluepeak", organization_name: "BluePeak Health", contact_name: "Omar Haddad", email: "omar@bluepeak.example", phone: "+971 555 0102", country: "United Arab Emirates",
      domain_tags: ["Healthcare & Life Sciences"], engagement_scope: ["Technical Architecture", "Digital Transformation"], project_stage: "Growth Stage", project_name: "Patient Data Platform",
      project_summary: "Our eleven clinics keep patient records in separate systems. We want one secure platform that doctors can search, with clear consent rules and a migration that does not interrupt care.",
      assignment_status: "active", onboarded_at: daysAgo(46), signature_image: signature("Omar Haddad"),
    },
    {
      id: "cl-verano", organization_name: "Verano Retail Group", contact_name: "Lucia Moretti", email: "lucia@verano.example", phone: "+39 555 0103", country: "Italy",
      domain_tags: ["Consumer & Retail"], engagement_scope: ["Strategy & Advisory", "Operations Consulting"], project_stage: "Scale Stage", project_name: "Store Network Strategy",
      project_summary: "We operate 64 stores and online sales are growing fast. We need to decide which stores to keep, resize or close, and how stores should support online orders.",
      assignment_status: "assigned", onboarded_at: daysAgo(3), signature_image: null,
    },
    {
      id: "cl-kestrel", organization_name: "Kestrel Logistics", contact_name: "James Okafor", email: "james@kestrel.example", phone: "+44 555 0104", country: "United Kingdom",
      domain_tags: ["Transportation & Logistics"], engagement_scope: ["Digital Transformation"], project_stage: "Growth Stage", project_name: "Fleet Telematics Rollout",
      project_summary: "We have 380 vehicles and no live view of routes, fuel or maintenance. We want to choose a telematics supplier and roll it out depot by depot.",
      assignment_status: "active", onboarded_at: daysAgo(120), signature_image: signature("James Okafor"),
    },
    {
      id: "cl-arden", organization_name: "Arden Capital", contact_name: "Claire Dubois", email: "claire@arden.example", phone: "+33 555 0105", country: "France",
      domain_tags: ["Private Equity", "Financial Services"], engagement_scope: ["Financial Advisory", "Organizational Design"], project_stage: "M&A / Transaction", project_name: "Portfolio Operating Model",
      project_summary: "We own nine mid-sized companies and each reports differently. We need one operating model, shared reporting and a small central team that helps them improve margins.",
      assignment_status: "active", onboarded_at: daysAgo(165), signature_image: signature("Claire Dubois"),
    },
    {
      id: "cl-meridian", organization_name: "Meridian Telecom", contact_name: "Daniel Reyes", email: "daniel@meridian.example", phone: "+1 555 0106", country: "United States",
      domain_tags: ["Telecommunications"], engagement_scope: ["Market Research & Analysis"], project_stage: "Growth Stage", project_name: "5G Business Pricing",
      project_summary: "We are launching private 5G for factories and ports. We need to know what customers will pay, which bundles make sense and how competitors price today.",
      assignment_status: "unassigned", onboarded_at: daysAgo(32), signature_image: null,
    },
    {
      id: "cl-lumen", organization_name: "Lumen Foods", contact_name: "Hana Kimura", email: "hana@lumen.example", phone: "+81 555 0107", country: "Japan",
      domain_tags: ["Agriculture & FoodTech"], engagement_scope: ["Product Development", "Market Research & Analysis"], project_stage: "Prototype / MVP", project_name: "Plant Protein Launch",
      project_summary: "We have a plant protein that works in the lab and three interested distributors. We need a launch plan covering pricing, packaging and the first two markets.",
      assignment_status: "completed", onboarded_at: daysAgo(190), signature_image: signature("Hana Kimura"),
    },
  ];

  const kyc = (id: string, rows: [type: string, status: DbKyc["status"], days: number, reason?: string][]): DbKyc[] =>
    rows.map(([type, status, days, reason]) => ({ id: `${id}-${type}`, type, status, submitted_at: daysAgo(days), reason: reason ?? null }));
  const linkedin_url = "https://www.linkedin.com/";

  const consultants: DbConsultant[] = [
    {
      id: "co-ananya", full_name: "Ananya Rao", email: DEMO.consultant.email, phone: "+91 555 0201", years_experience: 14, rating: 4.9,
      domain_expertise: ["Energy & Utilities", "Healthcare & Life Sciences", "Consumer & Retail", "Strategy & Advisory", "Digital Transformation"],
      bio: "Strategy and transformation adviser with 14 years in energy, health and retail. Helps leadership teams turn a broad ambition into a funded plan with clear owners.",
      linkedin_url, availability_status: "available", kyc_status: "partial", resume_url: "/media/resumes/co-ananya.pdf", signature_image: signature("Ananya Rao"), onboarded_at: daysAgo(320),
      kyc_documents: kyc("k-ananya", [["aadhaar", "verified", 300], ["pan", "verified", 300], ["bank_account", "verified", 298], ["agreement", "submitted", 4]]),
    },
    {
      id: "co-david", full_name: "David Mensah", email: "david@experts.example", phone: "+233 555 0202", years_experience: 18, rating: 4.7,
      domain_expertise: ["Industrial & Manufacturing", "Transportation & Logistics", "Operations Consulting"],
      bio: "Operations specialist who has run cost and productivity programmes in factories, ports and depots across three continents.",
      linkedin_url, availability_status: "available", kyc_status: "verified", resume_url: null, signature_image: signature("David Mensah"), onboarded_at: daysAgo(290),
      kyc_documents: kyc("k-david", [["aadhaar", "verified", 280], ["pan", "verified", 280], ["bank_account", "verified", 279], ["agreement", "verified", 278], ["background_check", "verified", 270]]),
    },
    {
      id: "co-priya", full_name: "Priya Nair", email: "priya@experts.example", phone: "+91 555 0203", years_experience: 11, rating: 4.8,
      domain_expertise: ["Digital Economy & ICT", "Transportation & Logistics", "Technical Architecture", "Digital Transformation"],
      bio: "Technology architect focused on connected vehicles, data platforms and large system migrations.",
      linkedin_url, availability_status: "busy", kyc_status: "verified", resume_url: null, signature_image: signature("Priya Nair"), onboarded_at: daysAgo(240),
      kyc_documents: kyc("k-priya", [["aadhaar", "verified", 230], ["pan", "verified", 230], ["bank_account", "verified", 229], ["agreement", "verified", 229]]),
    },
    {
      id: "co-tomas", full_name: "Tomas Novak", email: "tomas@experts.example", phone: "+420 555 0204", years_experience: 20, rating: 4.4,
      domain_expertise: ["Private Equity", "Financial Services", "Financial Advisory", "M&A Due Diligence"],
      bio: "Former investment director. Advises funds on due diligence, reporting and value creation after a deal closes.",
      linkedin_url, availability_status: "available", kyc_status: "verified", resume_url: null, signature_image: signature("Tomas Novak"), onboarded_at: daysAgo(260),
      kyc_documents: kyc("k-tomas", [["aadhaar", "verified", 250], ["pan", "verified", 250], ["bank_account", "verified", 249]]),
    },
    {
      id: "co-grace", full_name: "Grace Whitfield", email: "grace@experts.example", phone: "+1 555 0205", years_experience: 9, rating: 4.6,
      domain_expertise: ["Telecommunications", "Media & Entertainment", "Market Research & Analysis"],
      bio: "Pricing and market research lead for telecom and media companies launching new products.",
      linkedin_url, availability_status: "available", kyc_status: "partial", resume_url: null, signature_image: null, onboarded_at: daysAgo(28),
      kyc_documents: kyc("k-grace", [["aadhaar", "submitted", 9], ["pan", "submitted", 9], ["bank_account", "submitted", 6]]),
    },
    {
      id: "co-yusuf", full_name: "Yusuf Demir", email: "yusuf@experts.example", phone: null, years_experience: 7, rating: 0,
      domain_expertise: ["Agriculture & FoodTech", "Chemicals & Materials", "Product Development"],
      bio: "Food scientist turned product adviser. Takes products from the lab to the first retail listing.",
      linkedin_url, availability_status: "on_leave", kyc_status: "flagged", resume_url: null, signature_image: null, onboarded_at: daysAgo(17),
      kyc_documents: kyc("k-yusuf", [["aadhaar", "verified", 14], ["pan", "rejected", 14, "The scan is cut off on the right. Please upload the full page."]]),
    },
  ];

  const engagements: DbEngagement[] = [
    makeEngagement({
      id: "e-grid", client_id: "cl-halden", consultant_id: "co-ananya", acceptance: "accepted", title: "Grid Modernisation Roadmap", domain: "Energy & Utilities", stage: "Scale Stage",
      description: "A five-year plan to modernise substations, connect more renewables and keep outages down inside a regulated budget.", task: "Rank the first 20 substations by risk and return.",
      scope: ["Strategy & Advisory", "Technical Architecture"], direct_chat_unlocked: true, payment_status: "partially_paid", start_date: dayFromNow(-72), created_at: daysAgo(80),
      noc_requested: true, noc_status: "consultant_review", noc_pending_clauses: "The consultant has no objection to Halden Energy sharing the roadmap with its regulator and lenders.",
      noc_ai_suggestion: "The consultant has no objection to Halden Energy sharing the final roadmap with its regulator and its lenders, provided the document is shared in full and the consultant is credited as author.",
      milestones: makeMilestones("e-grid", [
        ["Kick-off and data request", -65, "completed", "both"],
        ["Substation condition review", -38, "completed", "consultant", "Covers 112 substations."],
        ["Outage cost data", -3, "overdue", "client", "Finance to confirm last year's figures."],
        ["Investment options paper", 5, "in_progress", "consultant", "Three options with cost and risk."],
        ["Board presentation", 24, "not_started", "both"],
        ["Final roadmap and handover", 45, "not_started", "consultant"],
      ]),
      quotes: [makeQuote({
        id: "q-grid", project_name: "Grid Modernisation Roadmap", final_price: 48000, timeline_weeks: 16, status: "accepted", created_at: daysAgo(76),
        mvp_description: "A ranked list of the first 20 substations.", pointers: "Condition review, investment options paper, board presentation, final roadmap.", terms_and_conditions: TERMS,
      })],
    }),
    makeEngagement({
      id: "e-diligence", client_id: "cl-halden", consultant_id: "co-ananya", acceptance: "accepted", title: "Wind Farm Due Diligence", domain: "Energy & Utilities", stage: "M&A / Transaction",
      description: "An independent view of a 90 MW onshore wind farm we may buy: technical condition, contracts and realistic output.", scope: ["M&A Due Diligence"],
      start_date: dayFromNow(-8), created_at: daysAgo(9),
      quotes: [makeQuote({
        id: "q-diligence", project_name: "Wind Farm Due Diligence", final_price: 62000, timeline_weeks: 8, status: "sent_to_client", created_at: daysAgo(2),
        mvp_description: "A red-flag report in the first two weeks.", pointers: "Red-flag report, site visit notes, contract review, valuation inputs.", terms_and_conditions: TERMS,
        ai_rationale: "Due diligence on a single operating asset with a site visit. The short timeline and the senior time needed set the price.",
      })],
    }),
    makeEngagement({
      id: "e-carbon", client_id: "cl-halden", title: "Carbon Reporting Setup", domain: "Energy & Utilities", stage: "Ideation",
      description: "We need to report emissions for the whole group from next year and have no single process or owner today.", scope: ["Organizational Design"], start_date: dayFromNow(-1), created_at: daysAgo(1),
    }),
    makeEngagement({
      id: "e-costs", client_id: "cl-halden", consultant_id: "co-david", acceptance: "accepted", title: "Field Operations Cost Review", domain: "Energy & Utilities", stage: "Scale Stage",
      description: "A review of field crew planning, vehicles and contractors to find savings without affecting safety.", scope: ["Operations Consulting"], direct_chat_unlocked: true,
      status: "completed", payment_status: "paid", start_date: dayFromNow(-190), end_date: dayFromNow(-100), created_at: daysAgo(200),
      noc_requested: true, noc_status: "signed", noc_document_url: nocFile("e-costs"), noc_clauses: "The consultant has no objection to Halden Energy using the findings in internal and investor documents.",
      milestones: makeMilestones("e-costs", [["Baseline of current costs", -170, "completed", "consultant"], ["Depot visits", -145, "completed", "both"], ["Savings plan", -102, "completed", "consultant"]]),
      quotes: [makeQuote({ id: "q-costs", project_name: "Field Operations Cost Review", final_price: 27500, timeline_weeks: 12, status: "accepted", created_at: daysAgo(195), pointers: "Cost baseline, depot visits, savings plan.", terms_and_conditions: TERMS })],
    }),
    makeEngagement({
      id: "e-patient", client_id: "cl-bluepeak", consultant_id: "co-ananya", acceptance: "accepted", title: "Patient Data Platform", domain: "Healthcare & Life Sciences", stage: "Growth Stage",
      description: clients[1].project_summary, scope: ["Technical Architecture", "Digital Transformation"], start_date: dayFromNow(-20), created_at: daysAgo(22),
      quotes: [makeQuote({
        id: "q-patient", project_name: "Patient Data Platform", final_price: 54000, timeline_weeks: 14, status: "negotiating", created_at: daysAgo(6),
        mvp_description: "One clinic live on the new platform.", pointers: "Architecture, consent model, supplier shortlist, migration plan, staff training.", terms_and_conditions: TERMS,
        client_amendments: "Could we bring this down to $48,000 if our own team runs the staff training?", pending_amendment_text: "Could we bring this down to $48,000 if our own team runs the staff training?",
        pending_suggested_price: 50500, pending_suggested_timeline_weeks: 13, pending_suggested_pointers: "Architecture, consent model, supplier shortlist, migration plan. Staff training is run by BluePeak Health.",
        pending_amendment_explanation: "Moving training to the client removes about a week of work. A price of $50,500 over 13 weeks reflects that; $48,000 would also cut into the migration plan.",
      })],
    }),
    makeEngagement({
      id: "e-stores", client_id: "cl-verano", consultant_id: "co-ananya", title: "Store Network Strategy", domain: "Consumer & Retail", stage: "Scale Stage",
      description: clients[2].project_summary, scope: ["Strategy & Advisory", "Operations Consulting"], start_date: dayFromNow(-3), created_at: daysAgo(3),
      quotes: [makeQuote({ id: "q-stores", project_name: "Store Network Strategy", final_price: 39000, timeline_weeks: 10, status: "pending_admin", created_at: daysAgo(3) })],
    }),
    makeEngagement({
      id: "e-returns", client_id: "cl-kestrel", consultant_id: "co-ananya", title: "Returns Service Design", domain: "Consumer & Retail", stage: "Ideation",
      description: "Design a paid returns service we can sell to online shops, using our spare depot space.", scope: ["Strategy & Advisory"], start_date: dayFromNow(0), created_at: hoursAgo(7),
      quotes: [makeQuote({ id: "q-returns", project_name: "Returns Service Design", final_price: 21000, timeline_weeks: 6, status: "pending_admin", created_at: hoursAgo(7) })],
    }),
    makeEngagement({
      id: "e-fleet", client_id: "cl-kestrel", consultant_id: "co-priya", acceptance: "accepted", title: "Fleet Telematics Rollout", domain: "Transportation & Logistics", stage: "Growth Stage",
      description: clients[3].project_summary, scope: ["Digital Transformation"], direct_chat_unlocked: true, payment_status: "paid", start_date: dayFromNow(-105), created_at: daysAgo(112),
      milestones: makeMilestones("e-fleet", [["Supplier shortlist", -80, "completed", "consultant"], ["Pilot at two depots", -30, "completed", "both"], ["National rollout plan", 12, "in_progress", "consultant"], ["Driver training", 33, "not_started", "client"]]),
      quotes: [makeQuote({ id: "q-fleet", project_name: "Fleet Telematics Rollout", final_price: 36000, timeline_weeks: 20, status: "accepted", created_at: daysAgo(108), pointers: "Shortlist, pilot, rollout plan.", terms_and_conditions: TERMS })],
    }),
    makeEngagement({
      id: "e-reporting", client_id: "cl-arden", consultant_id: "co-tomas", acceptance: "accepted", title: "Shared Portfolio Reporting", domain: "Private Equity", stage: "Scale Stage",
      description: "One monthly report across nine companies, with the same measures and definitions.", scope: ["Financial Advisory"], direct_chat_unlocked: true, payment_status: "partially_paid", start_date: dayFromNow(-85), created_at: daysAgo(92),
      milestones: makeMilestones("e-reporting", [["Agree the measures", -60, "completed", "both"], ["First combined report", -12, "overdue", "consultant"], ["Automated data feed", 20, "not_started", "consultant"]]),
      quotes: [makeQuote({ id: "q-reporting", project_name: "Shared Portfolio Reporting", final_price: 44000, timeline_weeks: 16, status: "accepted", created_at: daysAgo(88), pointers: "Measures, combined report, data feed.", terms_and_conditions: TERMS })],
    }),
    makeEngagement({
      id: "e-model", client_id: "cl-arden", consultant_id: "co-ananya", acceptance: "accepted", title: "Portfolio Operating Model", domain: "Private Equity", stage: "Scale Stage",
      description: clients[4].project_summary, scope: ["Organizational Design", "Strategy & Advisory"], direct_chat_unlocked: true, payment_status: "paid", start_date: dayFromNow(-50), created_at: daysAgo(58),
      milestones: makeMilestones("e-model", [["Interviews with nine CEOs", -28, "completed", "consultant"], ["Draft operating model", 0, "in_progress", "consultant"], ["Central team job profiles", 16, "not_started", "both"], ["Launch plan", 38, "not_started", "consultant"]]),
      quotes: [makeQuote({ id: "q-model", project_name: "Portfolio Operating Model", final_price: 33000, timeline_weeks: 13, status: "accepted", created_at: daysAgo(54), pointers: "Interviews, operating model, job profiles, launch plan.", terms_and_conditions: TERMS })],
    }),
    makeEngagement({
      id: "e-5g", client_id: "cl-meridian", title: "5G Business Pricing", domain: "Telecommunications", stage: "Growth Stage", description: clients[5].project_summary, scope: ["Market Research & Analysis"],
      reassign_requested: true, reassign_reason: "We need someone who has priced telecom products before.", start_date: dayFromNow(-30), created_at: daysAgo(32),
      quotes: [makeQuote({ id: "q-5g", project_name: "5G Business Pricing", final_price: 24000, timeline_weeks: 7, status: "archived", created_at: daysAgo(25) })],
    }),
    makeEngagement({
      id: "e-protein", client_id: "cl-lumen", consultant_id: "co-ananya", acceptance: "accepted", title: "Plant Protein Launch", domain: "Agriculture & FoodTech", stage: "Prototype / MVP", description: clients[6].project_summary,
      scope: ["Product Development", "Market Research & Analysis"], direct_chat_unlocked: true, status: "completed", payment_status: "paid", start_date: dayFromNow(-175), end_date: dayFromNow(-75), created_at: daysAgo(182),
      noc_requested: true, noc_status: "signed", noc_document_url: nocFile("e-protein"), noc_clauses: "The consultant has no objection to Lumen Foods sharing the launch plan with its distributors.",
      milestones: makeMilestones("e-protein", [["Buyer interviews", -150, "completed", "consultant"], ["Pricing and packaging", -115, "completed", "both"], ["Launch plan", -77, "completed", "consultant"]]),
      quotes: [makeQuote({ id: "q-protein", project_name: "Plant Protein Launch", final_price: 29000, timeline_weeks: 14, status: "accepted", created_at: daysAgo(178), pointers: "Buyer interviews, pricing, launch plan.", terms_and_conditions: TERMS })],
    }),
  ];

  const paid: [engagementId: string, amount: number, number: number, total: number, paidAt: string][] = [
    ["e-costs", 13750, 1, 2, monthsAgo(5, 8)], ["e-protein", 14500, 1, 2, monthsAgo(5, 14)],
    ["e-costs", 13750, 2, 2, monthsAgo(4, 11)],
    ["e-protein", 14500, 2, 2, monthsAgo(3, 6)], ["e-fleet", 18000, 1, 2, monthsAgo(3, 19)],
    ["e-reporting", 22000, 1, 2, monthsAgo(2, 9)], ["e-grid", 16000, 1, 3, monthsAgo(2, 21)],
    ["e-model", 16500, 1, 2, monthsAgo(1, 12)], ["e-fleet", 18000, 2, 2, monthsAgo(1, 17)],
    ["e-grid", 16000, 2, 3, monthsAgo(0, 5)], ["e-model", 16500, 2, 2, monthsAgo(0, 10)],
  ];
  const payments = paid.map(([engagement_id, amount, number, total, paid_at], i): DbPayment => ({
    id: `p-${i + 1}`, engagement_id, amount, fee: amount * PLATFORM_FEE, net: amount * (1 - PLATFORM_FEE), currency: "USD", number, total, status: "paid", paid_at,
    gateway_payment_id: `DEMO_${1001 + i}`,
  }));

  // Consultants are paid once a month from what their clients paid in it
  const now = new Date();
  const payouts = new Map<string, DbPayout>();
  for (const p of payments) {
    const consultant_id = engagements.find(e => e.id === p.engagement_id)!.consultant_id!;
    const d = new Date(p.paid_at);
    const age = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth();
    const id = `po-${consultant_id}-${d.getFullYear()}-${d.getMonth() + 1}`;
    const row = payouts.get(id) ?? {
      id, consultant_id, month: d.getMonth() + 1, year: d.getFullYear(), gross: 0, fee: 0, referral_bonus: consultant_id === "co-ananya" && age === 3 ? 1200 : 0, total_due: 0,
      status: age === 0 ? "pending" : age === 1 ? "approved" : "paid", paid_at: age > 1 ? monthsAgo(age - 1, 3) : null,
    };
    row.gross += p.amount;
    row.fee += p.fee;
    row.total_due = row.gross - row.fee + row.referral_bonus;
    payouts.set(id, row);
  }

  const lead = (id: string, consultant_id: string, organization_name: string, domain: string, engagement_type: string, estimated_value: number, pipeline_stage: string, days: number, description: string, bonus: number | null = null): DbLead => ({
    id, consultant_id, organization_name, contact_email: `contact@${organization_name.split(" ")[0].toLowerCase()}.example`, contact_phone: "+1 555 0300", domain, engagement_type, source: "Personal network",
    description, estimated_value, pipeline_stage, referral_bonus_amount: bonus, referral_bonus_status: bonus ? "paid" : "not_applicable", submitted_at: daysAgo(days),
  });
  const leads = [
    lead("l-solace", "co-ananya", "Solace Hospitals", "Healthcare & Life Sciences", "Strategy & Advisory", 58000, "submitted", 1, "Wants a plan to add outpatient centres in three cities."),
    lead("l-orbit", "co-priya", "Orbit Freight", "Transportation & Logistics", "Digital Transformation", 41000, "submitted", 2, "Looking to replace paper delivery notes across the fleet."),
    lead("l-cobalt", "co-david", "Cobalt Works", "Industrial & Manufacturing", "Operations Consulting", 35000, "under_review", 8, "Two plants with very different output per shift."),
    lead("l-tidal", "co-ananya", "Tidal Power Partners", "Energy & Utilities", "M&A Due Diligence", 72000, "proposal_sent", 15, "Considering a stake in a tidal energy project."),
    lead("l-northgate", "co-tomas", "Northgate Bank", "Financial Services", "Financial Advisory", 90000, "contacted", 19, "Reviewing its small business lending process."),
    lead("l-willow", "co-grace", "Willow Media", "Media & Entertainment", "Market Research & Analysis", 18000, "lost", 24, "Audience study for a new streaming channel. Went with an in-house team."),
    lead("l-kestrel", "co-david", "Kestrel Logistics", "Transportation & Logistics", "Digital Transformation", 36000, "won", 125, "Needs a live view of its vehicles.", 1400),
    lead("l-lumen", "co-ananya", "Lumen Foods", "Agriculture & FoodTech", "Product Development", 29000, "won", 195, "Plant protein ready for a first launch.", 1200),
  ];

  const direct = (engagement_id: string, rows: [from: "client" | "consultant", hours: number, text: string][]): DbMessage[] =>
    rows.map(([sender_type, hours, text], i) => ({ id: `${engagement_id}-d${i}`, engagement_id, sender_type, text, created_at: hoursAgo(hours), is_ai_thread: false, owner: null }));
  const ai = (engagement_id: string, owner: string, hours: number, text: string): DbMessage =>
    ({ id: `${engagement_id}-a-${owner}`, engagement_id, sender_type: "system_ai", text, created_at: hoursAgo(hours), is_ai_thread: true, owner });

  const messages: DbMessage[] = [
    ...direct("e-grid", [
      ["consultant", 122, "Hi Sofia, the condition review is done. 18 of the 112 substations need work in the next two years."],
      ["client", 119, "Thanks, that's fewer than I feared. Can we see them on a map?"],
      ["consultant", 98, "Yes, I'll add one to the options paper."],
      ["client", 74, "Finance is still checking the outage figures. I'm chasing them."],
      ["consultant", 5, "No problem. I'm drafting the options with estimates and will update them when yours arrive."],
      ["consultant", 4, "Could you also confirm who will present to the board with me?"],
    ]),
    ...direct("e-model", [
      ["consultant", 60, "All nine interviews are finished. There is strong support for shared purchasing."],
      ["client", 6, "Great news. Could I see the draft model before our partner meeting?"],
    ]),
    ...direct("e-costs", [["client", 2450, "The savings plan was approved this morning. Thank you for the careful work."], ["client", 2446, "I'll be in touch about the next phase."]]),
    ...direct("e-fleet", [["consultant", 50, "Both pilot depots now report live locations. Fuel use is down 6% so far."]]),
    ...direct("e-reporting", [["client", 80, "We still don't have the first combined report. When will it arrive?"], ["consultant", 70, "Two companies sent their numbers late. I need a few more days."]]),
    ai("e-grid", "cl-halden", 30, "Your requested NOC clauses have been sent to your consultant for review."),
    ai("e-grid", "co-ananya", 30, "Your client has requested a Non-Objection Certificate. Review it here to accept or ask for changes."),
    ai("e-diligence", "cl-halden", 50, `Hello! Your quote for 'Wind Farm Due Diligence' is ready: $62,000 over 8 weeks. You can read it here: ${quoteFile("q-diligence")}`),
    ai("e-patient", "cl-bluepeak", 20, "Thanks. I've reviewed your request and passed a suggestion to your consultant for their sign-off."),
    ai("e-patient", "co-ananya", 20, "Your client asked for a change to the quote for 'Patient Data Platform': \"Could we bring this down to $48,000 if our own team runs the staff training?\"\n\nReview it here to accept, adjust or reject."),
  ];

  const tickets: DbTicket[] = [
    {
      id: "t-reporting", engagement_id: "e-reporting", created_by_type: "client", status: "escalated", created_at: hoursAgo(50), updated_at: hoursAgo(20),
      messages: [
        { id: "t1-1", sender_type: "system", text: "Hello! I'm CONSSOR's AI Mediator. How can I help with 'Financial Advisory'?", created_at: hoursAgo(50) },
        { id: "t1-2", sender_type: "client", text: "The first combined report is almost two weeks late and we have an investor meeting coming up.", created_at: hoursAgo(49) },
        { id: "t1-3", sender_type: "system", text: "I'm sorry about the delay. The record shows 'First combined report' is overdue and the consultant is responsible for it. Would a partial report covering seven companies help for the meeting?", created_at: hoursAgo(48.9) },
        { id: "t1-4", sender_type: "client", text: "No, we need all nine. Please get someone to step in.", created_at: hoursAgo(21) },
        { id: "t1-5", sender_type: "system", text: "Your ticket has been escalated to our Admin team. A person will review your case and reply here shortly.", created_at: hoursAgo(20) },
      ],
    },
    {
      id: "t-protein", engagement_id: "e-protein", created_by_type: "consultant", status: "resolved", created_at: daysAgo(120), updated_at: daysAgo(116),
      messages: [
        { id: "t2-1", sender_type: "consultant", text: "The packaging samples are late, so I can't finish the pricing work on time.", created_at: daysAgo(120) },
        { id: "t2-2", sender_type: "admin", text: "Lumen Foods has agreed to move the pricing milestone by one week. The samples arrive on Monday.", created_at: daysAgo(117) },
        { id: "t2-3", sender_type: "system", text: "This dispute has been marked as resolved by the Admin.", created_at: daysAgo(116) },
      ],
    },
  ];

  const note = (id: string, role: Role, recipient: string | null, notif_type: string, message: string, engagement_id: string | null, hours: number, is_read = false): DbNotification =>
    ({ id, role, recipient, notif_type, message, engagement_id, is_read, created_at: hoursAgo(hours) });

  return {
    version: SEED_VERSION, createdAt: Date.now(), clients, consultants, engagements, payments, payouts: [...payouts.values()], leads, messages, tickets,
    notifications: [
      note("n-1", "client", "cl-halden", "quote_sent", "Your quote for 'Wind Farm Due Diligence' is ready: $62,000 over 8 weeks.", "e-diligence", 50),
      note("n-2", "client", "cl-halden", "noc_reviewed", "Your certificate for 'Field Operations Cost Review' has been signed.", "e-costs", 2300, true),
      note("n-3", "consultant", "co-ananya", "lead_assigned", "You have been matched with Kestrel Logistics for 'Returns Service Design'.", "e-returns", 7),
      note("n-4", "consultant", "co-ananya", "quote_amendment_requested", "BluePeak Health asked for a change to the quote for 'Patient Data Platform'.", "e-patient", 20),
      note("n-5", "consultant", "co-ananya", "noc_submitted", "Halden Energy submitted a Non-Objection Certificate for your review.", "e-grid", 30, true),
      note("n-6", "admin", null, "dispute_escalated", "Arden Capital escalated a dispute about 'Shared Portfolio Reporting'.", "e-reporting", 20),
      note("n-7", "admin", null, "reassignment_requested", "Meridian Telecom requested a different consultant. Reason: We need someone who has priced telecom products before.", "e-5g", 26),
    ],
  };
}
