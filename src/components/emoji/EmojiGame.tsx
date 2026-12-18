"use client";

import Link from "next/link";
import BrandFooter from "@/components/GameBrand";
import { useCallback, useEffect, useRef, useState } from "react";

type Today = { no: number; days: number; prompts: { id: string; emoji: string }[] };
type Result = { tries: number; solved: boolean; label: string; note?: string | null };
type Saved = { results: Result[]; tries: number; hints: string[]; warned?: number };
type Reply =
  | { kind: "correct"; label: string; points: number; note?: string | null }
  | { kind: "didYouMean"; options: string[] }
  | { kind: "notThisOne"; label: string; hint?: string; over?: boolean }
  | { kind: "wrong"; reason: "tooShort" | "unknown"; hint?: string; over?: boolean; label?: string; note?: string | null }
  | { kind: "warning"; used: number; of: number }
  | { error: string };

const SQUARE = ["⬛", "🟧", "🟨", "🟩"]; // points 0..3
const MAX_TRIES = 3;

// The start screen's spinning reels and its "try one" card. These films are not in any day's puzzles.
const REEL = ["🎬", "🍿", "🐘", "🌴", "⛵", "🌧️", "⭐", "🐟", "🥭", "🔔", "🌶️", "👑", "🪔", "🐒", "🚢", "🌸", "🏝️", "🍯", "🌙", "🎶"];
const TRY_ONE = [
  { emoji: "🦐", word: "chemmeen", means: "prawn", film: "Chemmeen" },
  { emoji: "👑", word: "kireedam", means: "crown", film: "Kireedam" },
  { emoji: "🐐", word: "aadu", means: "goat", film: "Aadu" },
];
// [emoji, left %, top %] — kept clear of the title and the buttons
const FLOATERS: [string, number, number][] = [["🎬", 84, 14], ["🍿", 3, 56], ["🥭", 88, 52], ["🌴", 6, 76], ["🐘", 80, 74], ["⭐", 46, 90], ["🪔", 90, 34], ["🐟", 14, 92]];

function untilMidnightIndia() {
  const ms = 24 * 3600e3 - ((Date.now() + 5.5 * 3600e3) % (24 * 3600e3));
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

export default function EmojiGame({ day }: { day?: number }) {
  const q = day ? `?day=${day}` : "";
  const [today, setToday] = useState<Today | null>(null);
  const [failed, setFailed] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [tries, setTries] = useState(0); // wrong films so far on this puzzle
  const [hints, setHints] = useState<string[]>([]);
  const [warned, setWarned] = useState(0); // free warnings used on this puzzle for names that are not films
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const [options, setOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Result | null>(null); // the answer, once a puzzle is finished
  const [copied, setCopied] = useState(false);
  const [clock, setClock] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [started, setStarted] = useState(false);
  const [reels, setReels] = useState([0, 5, 9, 13, 17]);
  const [spun, setSpun] = useState<number[]>([0, 0, 0, 0, 0]); // bumps when a reel changes, to replay its drop
  const [sample, setSample] = useState(0);
  const [decoded, setDecoded] = useState(false);

  useEffect(() => {
    fetch(`/api/emoji/today${q}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((t: Today) => {
        setToday(t);
        try {
          const saved = JSON.parse(localStorage.getItem(`emoji2:${q || t.no}`) ?? "null") as Saved | null;
          if (saved) {
            setResults(saved.results);
            setTries(saved.tries);
            setHints(saved.hints);
            setWarned(saved.warned ?? 0);
          }
        } catch {}
      })
      .catch(() => setFailed(true));
  }, [q]);

  useEffect(() => {
    if (!today) return;
    try {
      localStorage.setItem(`emoji2:${q || today.no}`, JSON.stringify({ results, tries, hints, warned } satisfies Saved));
    } catch {}
  }, [today, q, results, tries, hints, warned]);

  const done = !!today && results.length >= today.prompts.length;
  useEffect(() => {
    if (!done) return;
    const tick = () => setClock(untilMidnightIndia());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [done]);

  const spin = useCallback((i: number) => {
    setReels((r) => r.map((v, j) => (j === i ? (v + 1 + Math.floor(Math.random() * (REEL.length - 2))) % REEL.length : v)));
    setSpun((n) => n.map((v, j) => (j === i ? v + 1 : v)));
  }, []);
  useEffect(() => {
    if (started || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let n = 0;
    const id = setInterval(() => spin(n++ % 5), 1300);
    return () => clearInterval(id);
  }, [started, spin]);

  const cur = results.length;
  const puzzle = today?.prompts[cur];
  const score = results.reduce((n, r) => n + (r.solved ? Math.max(0, 4 - r.tries) : 0), 0);
  const points = (r: Result) => (r.solved ? Math.max(0, 4 - r.tries) : 0);

  function finish(r: Result) {
    setShown(r);
    setNote("");
    setOptions([]);
  }
  function next() {
    if (!shown) return;
    setResults((all) => [...all, shown]);
    setShown(null);
    setTries(0);
    setHints([]);
    setWarned(0);
    setTyped("");
    setTimeout(() => input.current?.focus(), 50);
  }

  async function guess(payload: { text?: string; picked?: string }) {
    if (!puzzle || busy) return;
    setBusy(true);
    setNote("");
    setOptions([]);
    try {
      const res = await fetch("/api/emoji/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptId: puzzle.id, day, attempt: tries + 1, warned, ...payload }),
      });
      const v = (await res.json()) as Reply;
      if ("error" in v) return setNote(v.error);
      if (v.kind === "correct") return finish({ tries: tries + 1, solved: true, label: v.label, note: v.note });
      if (v.kind === "didYouMean") return setOptions(v.options);
      if (v.kind === "wrong" && v.reason === "tooShort") return setNote("Type a little more.");
      if (v.kind === "warning") {
        setWarned(v.used);
        setNote(
          `That isn't a film we know. Warning ${v.used} of ${v.of}, and you haven't lost a try.${v.used >= v.of ? " After this, a name that isn't a film costs a try." : ""}`
        );
        setTyped("");
        input.current?.focus();
        return;
      }
      const over = "over" in v && v.over;
      if (over) return finish({ tries: MAX_TRIES, solved: false, label: (v as { label: string }).label, note: (v as { note?: string | null }).note });
      setTries(tries + 1);
      setTyped("");
      if (v.hint) setHints((h) => [...h, v.hint as string]);
      setNote(v.kind === "notThisOne" ? `${v.label} is a real film, but not this one.` : "That isn't a film we know, so it cost a try.");
      input.current?.focus();
    } catch {
      setNote("Couldn't reach the game. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!today) return;
    const msg = `Emoji Pictionary #${today.no} · ${score}/${today.prompts.length * 3}\n${results.map((r) => SQUARE[points(r)]).join("")}\nitsolamco.in/daily/emoji`;
    try {
      if (navigator.share) await navigator.share({ text: msg });
      else {
        await navigator.clipboard.writeText(msg);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {}
  }

  return (
    <div className="em">
      <style>{CSS}</style>
      {!started && (
        <section className="em-intro">
          <div className="em-floaters" aria-hidden="true">
            {FLOATERS.map(([f, x, y], i) => (
              <span key={i} style={{ ["--i" as string]: i, left: `${x}%`, top: `${y}%` }}>{f}</span>
            ))}
          </div>
          <Link href="/daily" className="em-back">← Daily games</Link>
          <h1 className="em-hero">
            <span>Emoji</span>
            <span>Pictionary</span>
          </h1>
          <p className="em-sub">Daily Malayalam film game{today ? ` #${today.no}` : ""}</p>

          <div className="em-reels" role="group" aria-label="Spinning emoji. Tap one to spin it.">
            {reels.map((r, i) => (
              <button key={i} type="button" className="em-reel" onClick={() => spin(i)} aria-label="Spin this emoji">
                <span key={spun[i]}>{REEL[r]}</span>
              </button>
            ))}
          </div>
          <p className="em-tip">Tap a reel to spin it</p>

          <p className="em-lede">Five rows of emoji. Each one spells out a Malayalam film. Name it in three tries.</p>

          <div className="em-demo">
            <p className="em-demo-head">Try one first</p>
            <button
              type="button"
              className={`em-demo-card${decoded ? " open" : ""}`}
              onClick={() => setDecoded((d) => !d)}
              aria-expanded={decoded}
            >
              <span className="em-demo-emoji">{TRY_ONE[sample].emoji}</span>
              <span className="em-demo-say" aria-live="polite">
                {decoded ? (
                  <>
                    <b>{TRY_ONE[sample].word}</b> means {TRY_ONE[sample].means}, so it&apos;s <b>{TRY_ONE[sample].film}</b>.
                  </>
                ) : (
                  "Tap to decode it"
                )}
              </span>
            </button>
            <button type="button" className="em-demo-next" onClick={() => { setSample((s) => (s + 1) % TRY_ONE.length); setDecoded(false); }}>
              Another one ↻
            </button>
            <p className="em-demo-note">Most are not that easy. The emoji usually spell out the words of the title, one by one.</p>
          </div>

          <ul className="em-score-tiles" aria-label="Scoring">
            <li><i>🟩</i><b>3</b><span>first try</span></li>
            <li><i>🟨</i><b>2</b><span>second</span></li>
            <li><i>🟧</i><b>1</b><span>third</span></li>
          </ul>
          <p className="em-small">A wrong try shows a hint: first the number of words, then the year. Spell it how it sounds. Manglish is fine, and a typo gets a &ldquo;Did you mean?&rdquo; Typing something that isn&apos;t a film gets a warning, not a lost try. You get three warnings per puzzle.</p>

          <button type="button" className="em-cta" disabled={!today} onClick={() => setStarted(true)}>
            {done ? "See today's result" : results.length ? `Carry on · ${results.length} of ${today?.prompts.length ?? 5} done` : "Start today's puzzles"} <span aria-hidden="true">→</span>
          </button>
          <p className="em-small dim">Answers come from Wikipedia film data</p>
          <BrandFooter />
          {today && today.days > 0 && (
            <nav className="em-days" aria-label="Practice days">
              <span>Practice days</span>
              {Array.from({ length: today.days }, (_, i) => i + 1).map((n) => (
                <a key={n} href={`?day=${n}`} className={n === day ? "on" : undefined}>{n}</a>
              ))}
            </nav>
          )}
        </section>
      )}

      {started && (
        <header className="em-top">
          <Link href="/daily" className="em-back">← Daily games</Link>
          <h1 className="em-title">Emoji Pictionary</h1>
        </header>
      )}

      {failed && <p className="em-note">No puzzles to show right now. Try again in a minute.</p>}
      {started && !today && !failed && <p className="em-note">Loading today&apos;s puzzles…</p>}

      {started && today && !done && puzzle && (
        <main className="em-play">
          <p className="em-count">
            Puzzle {cur + 1} of {today.prompts.length}
            <span className="em-dots" aria-hidden="true">
              {today.prompts.map((p, i) => (
                <i key={p.id} className={i < results.length ? "full" : i === cur ? "now" : ""} />
              ))}
            </span>
          </p>
          <div className="em-card" role="img" aria-label="Emoji clue">{puzzle.emoji}</div>

          {shown ? (
            <div className="em-result" aria-live="polite">
              <p className={shown.solved ? "em-win" : "em-miss"}>{shown.solved ? `Got it! +${points(shown)}` : "Not this time"}</p>
              <p className="em-answer">{shown.label}</p>
              {shown.note && <p className="em-explain">{shown.note}</p>}
              <button type="button" className="em-btn" onClick={next}>
                {cur + 1 === today.prompts.length ? "See my result" : "Next puzzle"} →
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (typed.trim()) guess({ text: typed.trim() });
              }}
            >
              <div className="em-tries" aria-label={`${MAX_TRIES - tries} tries left`}>
                {Array.from({ length: MAX_TRIES }, (_, i) => (
                  <i key={i} className={i < tries ? "used" : ""} />
                ))}
                <span>{MAX_TRIES - tries} {MAX_TRIES - tries === 1 ? "try" : "tries"} left</span>
              </div>
              <div className="em-row">
                <input
                  ref={input}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="Name the film…"
                  autoCapitalize="words"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  aria-label="Film name"
                  maxLength={80}
                  autoFocus
                />
                <button type="submit" className="em-btn" disabled={busy || !typed.trim()}>Guess</button>
              </div>
              <div aria-live="polite">
                {note && <p className="em-note">{note}</p>}
                {options.length > 0 && (
                  <div className="em-opts">
                    <p className="em-note">Did you mean:</p>
                    {options.map((o) => (
                      <button key={o} type="button" className="em-opt" onClick={() => guess({ picked: o })}>{o}</button>
                    ))}
                  </div>
                )}
                {hints.length > 0 && (
                  <ul className="em-hints">
                    {hints.map((h) => (
                      <li key={h}>Hint: {h}</li>
                    ))}
                  </ul>
                )}
              </div>
            </form>
          )}
        </main>
      )}

      {started && today && done && (
        <main className="em-play">
          <p className="em-count">Puzzle set #{today.no} complete</p>
          <p className="em-score">{score}<span>/{today.prompts.length * 3}</span></p>
          <p className="em-squares" aria-label="Your result">{results.map((r) => SQUARE[points(r)]).join("")}</p>
          <button type="button" className="em-btn" onClick={share}>{copied ? "Copied!" : "Share result"}</button>
          <ol className="em-list">
            {results.map((r, i) => (
              <li key={i}>
                <span>{today.prompts[i].emoji}</span>
                <b>{r.label}</b>
                <i>{r.solved ? `+${points(r)}` : "missed"}</i>
              </li>
            ))}
          </ol>
          {!day && <p className="em-note">Next puzzles in {clock}</p>}
          {day && today.days > day && (
            <Link href={`?day=${day + 1}`} className="em-btn em-link">Next practice day →</Link>
          )}
          <p className="em-more">
            <Link href="/daily">More daily games</Link>
          </p>
          <BrandFooter />
        </main>
      )}
    </div>
  );
}

const CSS = `
.em { min-height:100dvh; background:#FFD34E; color:#1C1712; font-family:var(--font-archivo), system-ui, sans-serif; padding:16px 18px 48px; max-width:560px; margin:0 auto; }
.em-top { padding-top:8px; }
.em-back { position:relative; z-index:2; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.2em; text-transform:uppercase; color:#8A2F0E; text-decoration:none; display:inline-flex; min-height:44px; align-items:center; }
.em-title { font-family:var(--font-anton), sans-serif; font-weight:400; text-transform:uppercase; font-size:44px; line-height:1; margin:6px 0 10px; }
.em-sub { margin:0 0 20px; font-size:17px; line-height:1.45; color:#1C1712CC; }
.em-play { display:grid; gap:14px; }
.em-count { margin:0; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.15em; text-transform:uppercase; color:#4A3F2E; display:flex; justify-content:space-between; align-items:center; }
.em-dots { display:inline-flex; gap:6px; }
.em-dots i { width:10px; height:10px; border-radius:50%; border:2px solid #1C1712; display:block; }
.em-dots i.full { background:#1C1712; } .em-dots i.now { background:#FFB23E; }
.em-card { background:#fff; border:2px solid #1C1712; border-radius:16px; box-shadow:6px 6px 0 #1C1712; padding:28px 14px; text-align:center; font-size:54px; line-height:1.25; word-break:break-word; letter-spacing:.06em; }
.em-row { display:flex; gap:10px; }
.em-row input { flex:1; min-width:0; font:inherit; font-size:18px; padding:0 14px; min-height:52px; border:2px solid #1C1712; border-radius:12px; background:#fff; color:#1C1712; }
.em-row input:focus-visible { outline:3px solid #B8451D; outline-offset:2px; }
.em-btn { font-family:var(--font-jetbrains-mono), monospace; font-size:13px; letter-spacing:.2em; text-transform:uppercase; min-height:52px; padding:0 22px; border:2px solid #1C1712; border-radius:12px; background:#B8451D; color:#F5F0E6; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; text-decoration:none; }
.em-btn:disabled { opacity:.45; cursor:default; }
.em-btn:focus-visible { outline:3px solid #1C1712; outline-offset:2px; }
.em-tries { display:flex; align-items:center; gap:6px; margin:0 0 10px; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.12em; text-transform:uppercase; color:#4A3F2E; }
.em-tries i { width:14px; height:14px; border-radius:4px; background:#B8451D; display:block; }
.em-tries i.used { background:transparent; border:2px solid #6A6357; }
.em-tries span { margin-left:6px; }
.em-note { margin:10px 0 0; font-size:16px; line-height:1.4; }
.em-opts { display:grid; gap:8px; margin-top:6px; }
.em-opt { text-align:left; font:inherit; font-size:17px; min-height:48px; padding:0 14px; border:2px solid #1C1712; border-radius:12px; background:#fff; cursor:pointer; }
.em-hints { margin:10px 0 0; padding:0; list-style:none; display:grid; gap:4px; font-family:var(--font-jetbrains-mono), monospace; font-size:13px; color:#4A3F2E; }
.em-result { display:grid; gap:10px; justify-items:start; }
.em-win { margin:0; font-family:var(--font-anton), sans-serif; font-size:30px; text-transform:uppercase; color:#2F7D4F; }
.em-miss { margin:0; font-family:var(--font-anton), sans-serif; font-size:30px; text-transform:uppercase; color:#B8451D; }
.em-answer { margin:0; font-size:22px; font-weight:600; }
.em-explain { margin:0; font-size:16px; line-height:1.45; max-width:34em; }
.em-score { margin:0; font-family:var(--font-anton), sans-serif; font-size:84px; line-height:1; } .em-score span { font-size:34px; color:#4A3F2E; }
.em-squares { margin:0; font-size:34px; letter-spacing:.1em; }
.em-list { list-style:none; margin:6px 0 0; padding:0; display:grid; gap:2px; border-top:1px solid #1C171233; }
.em-list li { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:4px 10px; align-items:center; padding:10px 0; border-bottom:1px solid #1C171233; font-size:15px; }
.em-list li span { font-size:22px; grid-column:1 / -1; } .em-list li i { font-style:normal; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:#4A3F2E; }
.em-link { width:100%; }
.em-more { margin:8px 0 0; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.15em; text-transform:uppercase; }
.em-more a { color:#B8451D; display:inline-flex; min-height:44px; align-items:center; }
html, body { background:#FFD34E; }
.em-intro { position:relative; display:grid; gap:14px; padding-bottom:12px; overflow:hidden; }
.em-intro > * { position:relative; z-index:1; }
.em-floaters { position:absolute !important; inset:0; z-index:0 !important; pointer-events:none; }
.em-floaters span { position:absolute; font-size:30px; opacity:.16;  }
.em-hero { margin:4px 0 0; font-family:var(--font-anton), sans-serif; font-weight:400; text-transform:uppercase; line-height:.9; font-size:clamp(56px, 19vw, 92px); letter-spacing:-.01em; }
.em-hero span { display:block; }
.em-hero span:last-child { color:#B8451D; -webkit-text-stroke:0; text-shadow:3px 3px 0 #1C1712; }
.em-intro .em-sub { margin:0; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.14em; text-transform:uppercase; }
.em-reels { display:grid; grid-template-columns:repeat(5, 1fr); gap:8px; margin-top:6px; }
.em-reel { aspect-ratio:1; border:2px solid #1C1712; border-radius:14px; background:#fff; box-shadow:0 4px 0 #1C1712; font-size:clamp(28px, 9vw, 44px); line-height:1; cursor:pointer; padding:0; overflow:hidden; display:grid; place-items:center; }
.em-reel:active { transform:translateY(3px); box-shadow:0 1px 0 #1C1712; }
.em-reel:focus-visible { outline:3px solid #1C1712; outline-offset:3px; }
.em-reel span { display:block; animation:em-drop .38s cubic-bezier(.3,1.5,.5,1); }
.em-tip { margin:-6px 0 0; font-family:var(--font-jetbrains-mono), monospace; font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:#4A3F2E; }
.em-lede { margin:4px 0 0; font-size:19px; line-height:1.4; font-weight:600; }
.em-demo { background:#fff; border:2px solid #1C1712; border-radius:16px; box-shadow:5px 5px 0 #1C1712; padding:14px; display:grid; gap:10px; }
.em-demo-head { margin:0; font-family:var(--font-jetbrains-mono), monospace; font-size:11px; letter-spacing:.2em; text-transform:uppercase; color:#B8451D; }
.em-demo-card { all:unset; box-sizing:border-box; cursor:pointer; display:flex; align-items:center; gap:14px; min-height:76px; padding:8px 12px; border-radius:12px; background:#FFF4CC; border:2px dashed #1C1712; }
.em-demo-card:focus-visible { outline:3px solid #B8451D; outline-offset:2px; }
.em-demo-card.open { background:#E7F6EA; border-style:solid; }
.em-demo-emoji { font-size:46px; line-height:1; }
.em-demo-say { font-size:16px; line-height:1.35; }
.em-demo-next { all:unset; cursor:pointer; justify-self:start; min-height:44px; display:inline-flex; align-items:center; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.14em; text-transform:uppercase; color:#8A2F0E; text-decoration:underline; text-underline-offset:4px; }
.em-demo-next:focus-visible { outline:3px solid #B8451D; outline-offset:2px; }
.em-demo-note { margin:0; font-size:14px; line-height:1.4; color:#4A3F2E; }
.em-score-tiles { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
.em-score-tiles li { background:#fff; border:2px solid #1C1712; border-radius:12px; padding:8px 4px; display:grid; justify-items:center; gap:2px; }
.em-score-tiles i { font-style:normal; font-size:22px; line-height:1; }
.em-score-tiles b { font-family:var(--font-anton), sans-serif; font-weight:400; font-size:28px; line-height:1; }
.em-score-tiles span { font-family:var(--font-jetbrains-mono), monospace; font-size:10px; letter-spacing:.12em; text-transform:uppercase; color:#4A3F2E; }
.em-small { margin:0; font-size:14px; line-height:1.45; } .em-small.dim { color:#4A3F2E; text-align:center; font-size:12px; }
.em-cta { font-family:var(--font-anton), sans-serif; font-size:24px; letter-spacing:.04em; text-transform:uppercase; min-height:62px; padding:0 20px; border:2px solid #1C1712; border-radius:14px; background:#B8451D; color:#FFF4CC; box-shadow:0 5px 0 #1C1712; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:10px; }
.em-cta:active { transform:translateY(4px); box-shadow:0 1px 0 #1C1712; }
.em-cta:disabled { opacity:.5; cursor:default; }
.em-cta:focus-visible { outline:3px solid #1C1712; outline-offset:4px; }
.em-days { display:flex; flex-wrap:wrap; gap:6px; align-items:center; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; }
.em-days span { width:100%; letter-spacing:.14em; text-transform:uppercase; color:#4A3F2E; }
.em-days a { min-width:36px; min-height:36px; display:inline-flex; align-items:center; justify-content:center; border:2px solid #1C1712; border-radius:10px; background:#fff; color:#1C1712; text-decoration:none; }
.em-days a.on { background:#1C1712; color:#FFD34E; }
@media (prefers-reduced-motion: no-preference) {
  .em-floaters span { animation:em-float 7s ease-in-out infinite; animation-delay:calc(var(--i) * -.9s); }
  .em-hero span:first-child { animation:em-pop .5s ease-out both; } .em-hero span:last-child { animation:em-pop .5s .12s ease-out both; }
}
@keyframes em-drop { 0% { transform:translateY(-110%); } 100% { transform:none; } }
@keyframes em-float { 0%,100% { transform:translateY(0) rotate(-6deg); } 50% { transform:translateY(-14px) rotate(6deg); } }
@media (prefers-reduced-motion: no-preference) { .em-card { animation:em-pop .35s ease-out; } }
@keyframes em-pop { from { transform:scale(.96); opacity:.4; } to { transform:none; opacity:1; } }
`;
