// The three kinds of round, and how their numbers are written. Shared by the server and the game.
export type Stat = "box" | "rating" | "date";

export const STATS: Record<Stat, { name: string; icon: string; ask: string; blurb: string }> = {
  box: { name: "Box office", icon: "💰", ask: "Which earned more?", blurb: "What a film earned at the box office, as Wikipedia states it." },
  rating: { name: "IMDb rating", icon: "⭐", ask: "Which is rated higher?", blurb: "The average score viewers gave it on IMDb, out of 10." },
  date: { name: "Release date", icon: "📅", ask: "Which came out later?", blurb: "The month and year the film was released in cinemas, as Wikipedia states it. Often just a few months apart." },
};

const trim = (n: number) => String(Number(n.toFixed(2)));

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A value as players see it: ₹331 crore, ₹40 lakh, 7.8/10, Dec 2025. A release date is stored as year * 12 + month - 1. */
export function show(stat: Stat, v: number): string {
  if (stat === "box") return v >= 1 ? `₹${trim(v)} crore` : `₹${trim(v * 100)} lakh`;
  if (stat === "rating") return `${v.toFixed(1)}/10`;
  const m = Math.round(v);
  return `${MONTH[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}`;
}

/** How far apart two values are, in words: "by ₹12 crore", "by 0.6", "by 5 years". */
export function gap(stat: Stat, a: number, b: number): string {
  const d = Math.abs(a - b);
  if (stat === "box") return `by ${d >= 1 ? `₹${trim(d)} crore` : `₹${trim(d * 100)} lakh`}`;
  if (stat === "rating") return `by ${d.toFixed(1)}`;
  const m = Math.round(d);
  const y = Math.floor(m / 12);
  const r = m % 12;
  const part = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return `by ${[y ? part(y, "year") : "", r ? part(r, "month") : ""].filter(Boolean).join(" ")}`;
}
