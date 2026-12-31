/* Prepared answers, used only when the real AI (see live.ts) has no key or is unavailable. */

export interface Turn { role: string; content: string }

const has = (text: string, ...words: string[]) => words.some(w => text.includes(w));

function publicReply(q: string) {
  if (has(q, "pric", "cost", "fee", "much")) return "AI suggests a fair price for your project and the consultant confirms it in a written quote. You get one price for the whole project and pay nothing before you sign.";
  if (has(q, "industr", "cover", "sector", "vertical")) return "We cover 16+ industries, including Energy & Utilities, Healthcare, Financial Services, Retail, Telecommunications, Logistics and Private Equity.";
  if (has(q, "hire", "start", "begin", "find", "sign up")) return "Choose Start Journey on this page and describe your project. We match you with a consultant whose expertise fits, and they send you a written quote.";
  if (has(q, "consultant", "expert", "vetted")) return "Our consultants are domain experts whose identity and documents are checked. We match them to your project by industry and the services you need.";
  if (has(q, "problem", "dispute", "mediator", "unhappy")) return "An AI mediator helps first. If that isn't enough, you can escalate to our team or ask for a different consultant.";
  if (has(q, "what is", "conssor", "who are", "hello", "hi")) return "Conssor is a consulting marketplace. We connect organisations with vetted experts and keep quotes, milestones, payments and messages in one place.";
  return "I can help with questions about Conssor: how it works, pricing, industries and hiring a consultant. The live AI isn't available right now.";
}

/** Answers from the account summary the portals send as a system message, one fact per line. */
export function assistantReply(messages: Turn[]) {
  const q = (messages.findLast(m => m.role === "user")?.content ?? "").toLowerCase();
  const context = messages.find(m => m.role === "system")?.content;
  if (!context) return publicReply(q);

  const lines = context.split("\n").slice(1);
  const starting = (...starts: string[]) => lines.filter(l => starts.some(s => l.startsWith(s)));
  const bullets = (rows: string[], none: string) => rows.length ? rows.map(r => `- ${r}`).join("\n") : none;
  const cut = (row: string) => row.replace(/^(Engagement|Quote|New lead awaiting an answer): /, "").replace(/ Client requirements:.*$/, "");

  if (has(q, "draft") && has(q, "dispute")) return "Here is a draft you can edit:\n\nThank you for explaining the situation. I have read the full case and spoken to both sides. I will confirm a new delivery date by tomorrow and check in on that day to make sure it is met.";
  if (has(q, "draft")) return "Here is a draft you can edit:\n\nHello, I wanted to share a short update. The current milestone is on track. Could we find 20 minutes this week to agree the next steps? Thank you.";
  if (has(q, "kyc", "document")) return bullets(starting("KYC"), "There are no documents waiting for review.");
  if (has(q, "revenue", "payment", "payout", "earning")) return bullets(starting("Client payments", "Consultant payouts"), "I don't have payment figures in this view. Please open the payments page.");
  if (has(q, "requirement")) return bullets(starting("Engagement").map(r => `**${r.match(/^Engagement: (.*?) for (.*?), contact/)?.slice(1).join(", ") ?? "Project"}**: ${r.split("Client requirements: ")[1] ?? "not given"}`), "You have no active clients yet.");
  if (has(q, "quote")) {
    const quotes = starting("Quote").filter(r => !q.includes("open") || !r.endsWith("Accepted."));
    if (!quotes.length && starting("Quote").length) return "You have no open quotes. Everything has been accepted.";
    return bullets((quotes.length ? quotes : starting("Engagement").filter(r => /With client|Change requested|no quote|Not sent|declined/i.test(r))).map(cut), "No quotes need your attention.");
  }
  if (has(q, "lead")) return bullets(starting("Leads", "New lead").map(cut), "There are no new leads.");
  if (has(q, "dispute")) return bullets(starting("Escalated"), "There are no escalated disputes.");
  if (has(q, "milestone", "next", "work on", "engagement", "project", "status")) {
    const rows = starting("Engagement").filter(r => r.includes("next milestone"));
    return bullets((rows.length ? rows : starting("Engagement")).map(cut), "There is nothing scheduled next.");
  }
  return "The live AI isn't available right now. Try asking about quotes, milestones, payments or disputes.";
}

/** Fits the given tag lists to a project description by shared words. */
export function suggestTags(text: string, candidates: string[]) {
  const words = new Set(text.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const related: Record<string, string[]> = {
    "Energy & Utilities": ["power", "grid", "solar", "wind", "electricity"], "Healthcare & Life Sciences": ["health", "patient", "clinic", "hospital", "medical"],
    "Financial Services": ["bank", "finance", "payments", "insurance", "lending"], "Consumer & Retail": ["store", "stores", "shop", "retail", "ecommerce", "customers"],
    "Digital Economy & ICT": ["software", "platform", "website", "mobile", "data"], "Transportation & Logistics": ["fleet", "delivery", "shipping", "warehouse", "vehicles"],
    "Agriculture & FoodTech": ["food", "farm", "crop", "protein", "restaurant"], "Automotive & Mobility": ["cars", "vehicle", "electric"],
    "Digital Transformation": ["platform", "software", "digital", "automate", "online"], "Technical Architecture": ["platform", "system", "systems", "architecture", "data"],
    "Market Research & Analysis": ["market", "customers", "pricing", "competitors"], "Product Development": ["product", "launch", "prototype", "build"],
    "Operations Consulting": ["operations", "process", "cost", "costs", "efficiency"], "Financial Advisory": ["funding", "investors", "finance", "budget"],
    "Strategy & Advisory": ["strategy", "growth", "plan", "expand"],
  };
  return candidates.filter(c => [...(c.toLowerCase().match(/[a-z]{4,}/g) ?? []), ...(related[c] ?? [])].some(w => words.has(w)));
}

/** A suggested middle ground for a change the client asked for. */
export function reviewAmendment(text: string, price: number, weeks: number) {
  const asked = Number(text.match(/\$\s?([\d,]+(?:\.\d+)?)/)?.[1].replace(/,/g, "") ?? text.match(/\b(\d{4,7})\b/)?.[1] ?? 0);
  const askedWeeks = Number(text.match(/(\d+)[\s-]*weeks?/i)?.[1] ?? 0);
  const newPrice = asked ? Math.round((asked + price) / 200) * 100 : /price|cheaper|discount|lower|budget|cost/i.test(text) ? Math.round((price * 0.95) / 100) * 100 : price;
  const newWeeks = askedWeeks ? Math.max(1, Math.round((askedWeeks + weeks) / 2)) : weeks;
  const changed = newPrice !== price || newWeeks !== weeks;
  return {
    price: newPrice, weeks: newWeeks,
    explanation: changed
      ? `A fair middle ground is $${newPrice.toLocaleString("en-US")} over ${newWeeks} week${newWeeks === 1 ? "" : "s"}, which moves toward the request without cutting the agreed scope.`
      : "The request doesn't change the price or timeline. Please review the deliverables and adjust the wording if you agree.",
  };
}

export function mediatorReply(turn: number, overdue: { name: string; owner: string } | undefined) {
  if (turn === 1) {
    return overdue
      ? `Thank you for telling me. The project record shows that "${overdue.name}" is overdue, and ${overdue.owner === "both" ? "both sides share" : `the ${overdue.owner} has`} responsibility for it. Is that what this is about, and what would a good outcome look like for you?`
      : "Thank you for telling me. I can't see an overdue milestone in the project record. Could you say what happened and what a good outcome would look like for you?";
  }
  if (turn === 2) return "That helps. I suggest:\n- Agree a new date for the open work in writing\n- Share progress halfway to that date\n- Keep the rest of the scope as signed\n\nWould that work for you?";
  return "I've noted that on the case. If you'd like a person to decide, choose 'Escalate to Admin' and our team will take over.";
}
