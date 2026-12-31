import { buildPrompt, isTask } from "@/lib/ai/prompts";

/* The demo's only server code. It exists so the Groq key never reaches the browser. */

export const maxDuration = 60;

// Groq retires models over time: https://console.groq.com/docs/deprecations
const LARGE = "openai/gpt-oss-120b";
const SMALL = "openai/gpt-oss-20b";

const MAX_BODY = 40_000;
const PER_MINUTE = 30;
const hits = new Map<string, { count: number; since: number }>();

/** A simple limit per visitor, so a public demo can't use up the key. Each server instance counts on its own. */
function limited(ip: string) {
  const now = Date.now();
  if (hits.size > 5_000) hits.clear();
  const row = hits.get(ip);
  if (!row || now - row.since > 60_000) { hits.set(ip, { count: 1, since: now }); return false; }
  row.count += 1;
  return row.count > PER_MINUTE;
}

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return fail("GROQ_API_KEY is not set.", 503);

  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return fail("Not allowed.", 403);
  if (limited(request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local")) return fail("Too many requests. Please wait a minute.", 429);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail("That request is too long.", 413);
  let body: { task?: unknown; input?: unknown } | null;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("Invalid request.", 400);
  }
  if (!isTask(body?.task)) return fail("Unknown task.", 400);

  const input = body.input && typeof body.input === "object" ? (body.input as Record<string, unknown>) : {};
  const { system, turns = [], json, large } = buildPrompt(body.task, input);

  for (const model of large ? [LARGE, SMALL] : [SMALL, LARGE]) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: json ? [{ role: "user", content: system }] : [{ role: "system", content: system }, ...turns],
          temperature: json ? 0.2 : 0.6,
          // Reasoning counts toward this limit, so it is well above the length of an answer
          max_completion_tokens: 3_000,
          reasoning_effort: "low",
          ...(json && { response_format: { type: "json_object" } }),
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
      const content: unknown = (await res.json()).choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) throw new Error("empty answer");
      return Response.json({ result: json ? JSON.parse(content) : content.trim() });
    } catch (err) {
      console.error(`Groq ${model} failed:`, err instanceof Error ? err.message : err);
    }
  }
  return fail("The AI service is unavailable.", 502);
}
