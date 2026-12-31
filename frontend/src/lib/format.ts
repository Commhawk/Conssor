export function money(n: number) {
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

/** $12,400 -> $12.4K, for stat tiles. */
export function moneyShort(n: number) {
  if (n < 10_000) return money(n);
  return `$${n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 })}`;
}

export function initials(name: string) {
  return name.split(" ").filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase();
}

/** Date-only strings are parsed as local days so they never shift by timezone. */
function parse(value: string) {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
}

export function formatDate(value: string) {
  return parse(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function daysUntil(value: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parse(value).getTime() - today.getTime()) / 86_400_000);
}

export function dueLabel(value: string) {
  const d = daysUntil(value);
  if (d === 0) return "today";
  if (d < 0) return `${-d} day${d === -1 ? "" : "s"} ago`;
  return `in ${d} day${d === 1 ? "" : "s"}`;
}

/** Time for today, date otherwise. */
export function messageTime(value: string) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const weeks = (n: number) => `${n} week${n === 1 ? "" : "s"}`;
