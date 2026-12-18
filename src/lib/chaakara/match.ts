// Checks a typed answer for Chaakara. Players type film and character names in English letters ("Manglish"), and
// the same title is spelt many ways (Sandesham / Sandhesam, Kombathu / Kombath, Mrugaya / Mrigaya), so names are
// compared in three passes, each looser than the last: as typed, with the common differences folded away, then by
// how Manglish sounds. A looser pass only runs when nothing closer matched, and if it lands on two different films
// the player is asked which one they meant. A real typo is offered back as "Did you mean?". Suggestions come from
// every film or character we know, not only the right answers, so a suggestion never gives the answer away.

const plain = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^the\s+/, "");
const strict = (text: string) => plain(text).replace(/[^a-z0-9]/g, "");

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

// Words people swap freely: numbers in English or Malayalam, and a few short forms.
const SAME_WORD: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  twenty: "20", hundred: "100", onnu: "1", randu: "2", moonnu: "3", moonu: "3", naalu: "4", nalu: "4", anju: "5",
  anchu: "5", aaru: "6", ezhu: "7", ettu: "8", ombathu: "9", ii: "2", iii: "3",
  number: "no", mister: "mr", doctor: "dr", saint: "st", and: "",
};

// How a name sounds in Manglish. Two versions come back: a final "u" is often left off a word (Kombathu / Kombath,
// Nadu / Nad), but where one word ends depends on the spacing, so one version drops it from every word and the other
// only from the end.
export function sounds(text: string): string[] {
  const dropU = (w: string) => (w.length > 2 ? w.replace(/([^aeiou0-9])u$/, "$1") : w);
  const words = plain(text)
    .split(/[^a-z0-9]+/)
    .map((w) => (Object.hasOwn(SAME_WORD, w) ? SAME_WORD[w] : w))
    .filter(Boolean)
    .map((w) => w.replace(/om$/, "am")); // Kilukkom / Kilukkam
  const spelt = [...new Set([words.map(dropU).join(""), dropU(words.join(""))])];
  // "zh" is typed as it is, as "l" (Alappuzha / Alappula) or as "z" (Mazha / Maza)
  const heard = spelt.flatMap((s) => (s.includes("zh") ? [s.replace(/zh/g, "l"), s.replace(/zh/g, "s")] : [s]));
  return heard.map((s) =>
    s
      .replace(/x/g, "ks")
      .replace(/(c+h)+h*/g, "C") // ch, cch, chh
      .replace(/ck|c|q/g, "k")
      .replace(/ph|f/g, "p") // Sphadikam / Spadikam
      .replace(/([bdgjkt])h/g, "$1")
      .replace(/sh|z/g, "s")
      .replace(/w/g, "v")
      .replace(/ee/g, "i")
      .replace(/oo/g, "u")
      .replace(/y/g, "i")
      .replace(/ei/g, "ai") // theivam / daivam
      .replace(/ou|ov(?![aeiou])/g, "au") // sowgandhikam / saugandhikam
      .replace(/([^aeiou0-9])ru/g, "$1ri") // Mrugaya / Mrigaya
      .replace(/^hr/, "r")
      .replace(/mh|hm/g, "m") // Simhasanam / Simmasanam
      // inside a word g/k, d/t, b/p and j/ch are heard alike: Thinkal / Thingal, Ambalam / Ampalam
      .replace(/(.)\1+/g, "$1")
      .replace(/(?<=.)g/g, "k")
      .replace(/(?<=.)d/g, "t")
      .replace(/(?<=.)b/g, "p")
      .replace(/(?<=.)j/g, "C")
      .replace(/m(?=[^aeiou0-9m])/g, "n") // Perumthachan / Perunthachan
      .replace(/ki(?=[aou])/g, "k") // Manikyam / Manikkam
      .replace(/(.)\1+/g, "$1"),
  );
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

export type Answer = { id?: string; label: string; keys: string[]; level: string; points: number; note?: string };
export type Known = { label: string; keys: string[] }; // every film (or character) we know, for suggestions

export type Verdict =
  | { kind: "correct"; answer: Answer }
  | { kind: "didYouMean"; options: string[] } // closest names; the player confirms one
  | { kind: "notThisOne"; label: string } // a real film, but not an answer to this prompt
  | { kind: "wrong"; reason: "tooShort" | "unknown" };

type Index<T> = {
  entries: { item: T; key: string }[]; // folded keys, searched for near misses
  strict: Map<string, T[]>;
  fold: Map<string, T[]>;
  sounds: Map<string, T[]>;
};
const cache = new WeakMap<object, Index<Answer | Known>>();
function add<T>(map: Map<string, T[]>, key: string, item: T) {
  if (!key) return;
  const list = map.get(key);
  if (!list) map.set(key, [item]);
  else if (!list.includes(item)) list.push(item);
}
function index<T extends Answer | Known>(list: T[]): Index<T> {
  const hit = cache.get(list);
  if (hit) return hit as Index<T>;
  const out: Index<T> = { entries: [], strict: new Map(), fold: new Map(), sounds: new Map() };
  for (const item of list) {
    const names = new Set<string>();
    for (const k of item.keys) {
      names.add(k);
      // "L2: Empuraan" can be typed as "Empuraan"; "Aadujeevitham: The Goat Life" as either half
      for (const part of k.split(/:| - | \/ /)) if (fold(part).length >= 5) names.add(part);
    }
    const folded = new Set<string>();
    for (const name of names) {
      add(out.strict, strict(name), item);
      folded.add(fold(name));
      for (const s of sounds(name)) add(out.sounds, s, item);
    }
    for (const key of folded) {
      add(out.fold, key, item);
      if (key) out.entries.push({ item, key });
    }
  }
  cache.set(list, out);
  return out;
}

/** Builds the search indexes ahead of the first guess. On a freshly started server this takes a few seconds for the long lists. */
export function warm(answers: Answer[], known: Known[]) {
  index(answers);
  index(known);
}

const yearOf = (label: string) => label.match(/\((\d{4})\)$/)?.[1];

// The list of every film we know can spell an answer differently from the answer sheet. Same title and year = the
// same film, so it must not be turned down as "not this one".
function asAnswer(known: Known, A: Index<Answer>): Answer | undefined {
  const year = yearOf(known.label);
  for (const k of known.keys) {
    const found = A.fold.get(fold(k))?.find((a) => !year || !yearOf(a.label) || yearOf(a.label) === year);
    if (found) return found;
  }
}

// Offered names are sorted by name, so their order says nothing about which one is right.
const ask = (labels: string[]): Verdict => ({ kind: "didYouMean", options: [...labels].sort((a, b) => a.localeCompare(b)) });

// A character is often typed with a family word on the end ("Dasan chettan", "Gafoorikka").
const HONORIFIC = /(\s+(ikka|ka|chettan|ettan|chechi|annan|mash|sir)|(?<=[bcdfghjklmnpqrstvz])(ikka|chettan))\s*$/i;

export function check(typed: string, answers: Answer[], known: Known[], character = false): Verdict {
  const verdict = match(typed, answers, known);
  if (!character || verdict.kind === "correct" || verdict.kind === "notThisOne" || !HONORIFIC.test(typed)) return verdict;
  const bare = match(typed.replace(HONORIFIC, ""), answers, known);
  return bare.kind === "correct" ? bare : verdict;
}

function match(typed: string, answers: Answer[], known: Known[]): Verdict {
  const t = fold(typed);
  if (t.length < 2) return { kind: "wrong", reason: "tooShort" };
  const A = index(answers);
  // spelt exactly like an answer: done, without touching the long list of every film (slow to prepare on a fresh server)
  const exact = A.strict.get(strict(typed))?.[0];
  if (exact) return { kind: "correct", answer: exact };
  const K = index(known);

  // answers and other names that sound like what was typed
  const right = new Set<Answer>();
  const others = new Set<string>();
  for (const s of sounds(typed)) {
    if (s.length < 3) continue;
    for (const a of A.sounds.get(s) ?? []) right.add(a);
    for (const k of K.sounds.get(s) ?? []) {
      const same = asAnswer(k, A);
      if (same) right.add(same);
      else others.add(k.label);
    }
  }
  const [first] = right;

  // as typed, then with the usual spelling differences folded away
  for (const [by, key] of [["strict", strict(typed)], ["fold", t]] as const) {
    const answer = A[by].get(key)?.[0];
    if (answer) return { kind: "correct", answer };
    const hits = K[by].get(key);
    if (!hits) continue;
    for (const k of hits) {
      const same = asAnswer(k, A);
      if (same) return { kind: "correct", answer: same };
    }
    // it names something else, but an answer sounds just like it (Thangappan / Thankappan): ask, don't turn it down
    return first ? ask([first.label, hits[0].label]) : { kind: "notThisOne", label: hits[0].label };
  }

  // by sound
  if (first && !others.size) return { kind: "correct", answer: first };
  if (first) return ask([first.label, ...[...others].slice(0, 2)]);
  if (others.size === 1) return { kind: "notThisOne", label: [...others][0] };
  if (others.size) return ask([...others].slice(0, 3));

  // A typo or a near miss is never accepted on its own: the closest names come back as "Did you mean?" and the
  // player confirms one. They come from every film we know, right or not, so the list gives nothing away.
  const reach = Math.max(1, Math.min(4, Math.floor(t.length / 3)));
  const near = new Map<string, number>();
  const look = (label: () => string, key: string) => {
    // two letters are too few to guess from, unless they begin a three-letter name ("Aad" for Aadu)
    if (t.length === 2 && !(key.length === 3 && key.startsWith(t))) return;
    const d = distance(t, key, reach);
    // a typed word that starts a longer title also counts as close ("aadujeevi" for "Aadujeevitham")
    const prefix = t.length >= 5 && key.startsWith(t) ? 1 : reach + 1;
    const best = Math.min(d, prefix);
    if (best > reach) return;
    const name = label();
    if (best < (near.get(name) ?? Infinity)) near.set(name, best);
  };
  for (const x of A.entries) look(() => x.item.label, x.key);
  for (const x of K.entries) look(() => asAnswer(x.item, A)?.label ?? x.item.label, x.key);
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
  if (!k) return { kind: "wrong", reason: "unknown" };
  const same = asAnswer(k, index(answers));
  return same ? { kind: "correct", answer: same } : { kind: "notThisOne", label: k.label };
}
