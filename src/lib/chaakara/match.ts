// Checks a typed answer for Chaakara. Players type film and character names in English letters ("Manglish"), and
// the same title is spelt many ways (Sandesham / Sandhesam, Yodha / Yoddha), so names are compared after folding
// away the usual differences. Anything else close (a typo) is offered back as "Did you mean?". Suggestions ("Did you mean?") come from every film or
// character we know, not only the right answers, so a suggestion never gives the answer away.

export function fold(text: string): string {
  let s = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]/g, "");
  for (const [a, b] of [
    ["zh", "l"], ["th", "t"], ["dh", "d"], ["bh", "b"], ["kh", "k"], ["gh", "g"], ["ph", "f"], ["sh", "s"],
    ["ee", "i"], ["oo", "u"], ["w", "v"], ["y", "i"], ["aa", "a"],
  ] as const) s = s.split(a).join(b);
  return s.replace(/(.)\1+/g, "$1");
}

// Edit distance with swapped neighbours counted as one edit; gives up early once it passes `max`.
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) rows.push([i]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2][j - 2] + 1);
      rows[i][j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
  }
  return rows[a.length][b.length];
}

export type Answer = { label: string; keys: string[]; level: string; points: number; note?: string };
export type Known = { label: string; keys: string[] }; // every film (or character) we know, for suggestions

export type Verdict =
  | { kind: "correct"; answer: Answer }
  | { kind: "didYouMean"; options: string[] } // closest names; the player confirms one
  | { kind: "notThisOne"; label: string } // a real film, but not an answer to this prompt
  | { kind: "wrong"; reason: "tooShort" | "unknown" };

type Indexed<T> = { item: T; key: string }[];
const cache = new WeakMap<object, Indexed<Answer | Known>>();
function index<T extends Answer | Known>(list: T[]): Indexed<T> {
  const hit = cache.get(list);
  if (hit) return hit as Indexed<T>;
  const out: Indexed<T> = [];
  for (const item of list) {
    const keys = new Set<string>();
    for (const k of item.keys) {
      keys.add(fold(k));
      // "L2: Empuraan" can be typed as "Empuraan"; "Aadujeevitham: The Goat Life" as either half
      for (const part of k.split(/:| - /)) if (fold(part).length >= 5) keys.add(fold(part));
    }
    for (const key of keys) if (key) out.push({ item, key });
  }
  cache.set(list, out);
  return out;
}

export function check(typed: string, answers: Answer[], known: Known[]): Verdict {
  const t = fold(typed);
  if (t.length < 2) return { kind: "wrong", reason: "tooShort" };
  const A = index(answers);
  const exact = A.find((x) => x.key === t);
  if (exact) return { kind: "correct", answer: exact.item };

  const K = index(known);
  const knownExact = K.find((x) => x.key === t);
  if (knownExact) return { kind: "notThisOne", label: knownExact.item.label };

  // A typo or a near miss is never accepted on its own: the closest names come back as "Did you mean?" and the
  // player confirms one. They come from every film we know, right or not, so the list gives nothing away.
  const reach = Math.max(1, Math.min(4, Math.floor(t.length / 3)));
  const near = new Map<string, number>();
  for (const x of [...A, ...K]) {
    const d = distance(t, x.key, reach);
    // a typed word that starts a longer title also counts as close ("aadujeevi" for "Aadujeevitham")
    const prefix = t.length >= 5 && x.key.startsWith(t) ? 1 : reach + 1;
    const best = Math.min(d, prefix);
    if (best <= reach && best < (near.get(x.item.label) ?? Infinity)) near.set(x.item.label, best);
  }
  if (!near.size) return { kind: "wrong", reason: "unknown" };
  const ranked = [...near].sort((a, b) => a[1] - b[1] || a[0].length - b[0].length);
  // one clear winner is offered alone; otherwise up to three
  const top = ranked.filter(([, d]) => d === ranked[0][1]);
  return { kind: "didYouMean", options: (top.length === 1 ? top : ranked).slice(0, 3).map(([label]) => label) };
}

// A tapped suggestion is checked against its exact name.
export function checkPicked(label: string, answers: Answer[], known: Known[]): Verdict {
  const a = answers.find((x) => x.label === label);
  if (a) return { kind: "correct", answer: a };
  const k = known.find((x) => x.label === label);
  return k ? { kind: "notThisOne", label: k.label } : { kind: "wrong", reason: "unknown" };
}
