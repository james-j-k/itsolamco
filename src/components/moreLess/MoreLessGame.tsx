"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import BrandFooter from "@/components/GameBrand";
import { STATS, gap, show, type Stat } from "@/lib/moreLess/stats";
import { grotesk } from "./font";

type Round = { stat: Stat; pairs: [string, string][] };
type Today = { no: number; days: number; rounds: Round[] };
type Answer = { pick: 0 | 1; correct: boolean; winner: 0 | 1; values: [number, number]; est: [boolean, boolean] };
type Reply = Answer | { error: string };

const PER_ROUND = 3;
const TOTAL = 9;

function untilMidnightIndia() {
  const ms = 24 * 3600e3 - ((Date.now() + 5.5 * 3600e3) % (24 * 3600e3));
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

const calm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const WORD: Record<Stat, string> = { box: "earned more", rating: "is rated higher", date: "came out later" };
const TAG: Record<Stat, string> = { box: "More", rating: "Higher", date: "Later" };
const SCENE: Record<Stat, string> = { box: "Box office", rating: "IMDb rating", date: "Release date" };

// Each film is a flat block of one colour, always the same colour for the same title.
const TONES = ["#2C5A94", "#9B3B3B", "#2A7658", "#654BA0", "#94682A", "#2C7283", "#86395F", "#4A4A54"];
function tone(title: string) {
  let h = 0;
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/** Plain line icons for the three kinds of round. */
function Glyph({ stat, size = 20 }: { stat: Stat; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (stat === "box") return <svg {...p}><path d="M7 5.5h10M7 10h10M8 5.5c5 0 6 1.8 6 4.5s-1 4.5-6 4.5h-1l7 5.5" /></svg>;
  if (stat === "rating") return <svg {...p}><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z" /></svg>;
  return <svg {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>;
}

// The number that rolls up when an answer is revealed.
function Count({ stat, to }: { stat: Stat; to: number }) {
  const from = stat === "date" ? to - 7 : 0;
  const [v, setV] = useState(() => (calm() ? to : from));
  useEffect(() => {
    if (calm()) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      setV(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to]);
  return <>{show(stat, v)}</>;
}

const ROUND_LINE = ["Tough one", "Warming up", "Nicely done", "Clean sweep"];
const RESULT_LINE = (s: number) => (s === 9 ? "Perfect. Not one slip." : s >= 7 ? "Sharp. You know your Mollywood." : s >= 5 ? "Solid. Plenty of right calls." : s >= 3 ? "Warming up. Come back tomorrow." : "A rough one. Tomorrow is new.");

export default function MoreLessGame({ day }: { day?: number }) {
  const q = day ? `?day=${day}` : "";
  const [today, setToday] = useState<Today | null>(null);
  const [failed, setFailed] = useState(false);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [started, setStarted] = useState(false);
  const [introFor, setIntroFor] = useState<number | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [roundDone, setRoundDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [clock, setClock] = useState("");
  const store = `moreless4:${q || today?.no}`;

  useEffect(() => {
    fetch(`/api/more-less/today${q}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((t: Today) => {
        setToday(t);
        try {
          const saved = JSON.parse(localStorage.getItem(`moreless4:${q || t.no}`) ?? "null") as { answers: Answer[] } | null;
          if (saved?.answers?.length) {
            setAnswers(saved.answers);
            setStarted(true);
            if (saved.answers.length % PER_ROUND === 0 && saved.answers.length < TOTAL) setIntroFor(saved.answers.length / PER_ROUND);
          }
        } catch {}
      })
      .catch(() => setFailed(true));
  }, [q]);

  useEffect(() => {
    if (!today || !answers.length) return;
    try {
      localStorage.setItem(store, JSON.stringify({ answers }));
    } catch {}
  }, [today, store, answers]);

  const n = answers.length;
  const over = n >= TOTAL && !revealing && !roundDone;
  useEffect(() => {
    if (!over) return;
    const tick = () => setClock(untilMidnightIndia());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [over]);

  const i = revealing ? n - 1 : n; // the question on screen
  const r = Math.floor(Math.max(i, 0) / PER_ROUND);
  const qi = Math.max(i, 0) % PER_ROUND;
  const score = answers.filter((a) => a.correct).length;
  let best = 0;
  let streak = 0;
  for (const a of answers) {
    streak = a.correct ? streak + 1 : 0;
    best = Math.max(best, streak);
  }

  async function choose(pick: 0 | 1) {
    if (!today || busy || revealing || n >= TOTAL) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/more-less/guess", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ day, round: r, q: qi, pick }) });
      const j = (await res.json()) as Reply;
      if (!res.ok || !("values" in j)) {
        setError("error" in j ? j.error : "Something went wrong. Try again.");
        return;
      }
      setAnswers((x) => [...x, { pick, correct: j.correct, winner: j.winner, values: j.values, est: j.est }]);
      setRevealing(true);
      navigator.vibrate?.(j.correct ? 25 : [40, 50, 40]);
    } catch {
      setError("No connection. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  function next() {
    if (!revealing) return;
    setRevealing(false);
    if (qi === PER_ROUND - 1) setRoundDone(true);
  }

  function afterRound() {
    setRoundDone(false);
    if (n < TOTAL) setIntroFor(Math.floor(n / PER_ROUND));
  }

  // on a computer: left and right arrows to choose, Enter to carry on
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (!today || !started || introFor !== null || roundDone || over) return;
      if (!revealing) {
        if (e.key === "ArrowLeft") choose(0);
        if (e.key === "ArrowRight") choose(1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        next();
      }
    };
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const rows = (round: number) => answers.slice(round * PER_ROUND, round * PER_ROUND + PER_ROUND);
  const squares = (round: number) => rows(round).map((a) => (a.correct ? "🟩" : "🟥")).join("");

  async function share() {
    if (!today) return;
    const msg = `More or Less #${today.no} · ${score}/${TOTAL}\n${today.rounds.map((rd, k) => `${STATS[rd.stat].icon}${squares(k)}`).join(" ")}\nitsolamco.in/daily/more-less`;
    try {
      if (navigator.share) await navigator.share({ text: msg });
      else {
        await navigator.clipboard.writeText(msg);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {}
  }

  const shell = (children: React.ReactNode) => (
    <div className={`ml ${grotesk.variable}`}>
      <style>{CSS}</style>
      <div className="ml-wrap">{children}</div>
    </div>
  );

  if (failed)
    return shell(
      <>
        <Link href="/daily" className="ml-back">← Daily games</Link>
        <h1 className="ml-h1">No game right now</h1>
        <p className="ml-sub">Today&apos;s More or Less could not be loaded. Check your connection and try again in a moment.</p>
      </>
    );
  if (!today) return shell(<p className="ml-sub" style={{ marginTop: 90, textAlign: "center" }}>Loading today&apos;s game…</p>);

  const round = today.rounds[Math.min(r, today.rounds.length - 1)];
  const pair = round.pairs[qi];
  const shown = revealing ? answers[n - 1] : undefined;
  const doneRound = Math.floor((n - 1) / PER_ROUND);

  return shell(
    <>
      {/* ---------------------------------------------------------------- start screen */}
      {!started && !over && (
        <section className="ml-intro">
          <div className="ml-top">
            <Link href="/daily" className="ml-back">← Daily games</Link>
            <span className="ml-no">Game {String(today.no).padStart(2, "0")}</span>
          </div>

          <h1 className="ml-title">More or Less?</h1>
          <p className="ml-lede">Two Malayalam films, side by side. Tap the one with more. Nine questions in three rounds, and a new game every day.</p>

          <ol className="ml-rounds">
            {(["box", "rating", "date"] as Stat[]).map((s, k) => (
              <li key={s}>
                <span className="ml-rn">{k + 1}</span>
                <span className="ml-rt">
                  <b>{SCENE[s]}</b>
                  <small>{STATS[s].ask}</small>
                </span>
                <Glyph stat={s} size={22} />
              </li>
            ))}
          </ol>

          <button
            type="button"
            className="ml-go"
            onClick={() => {
              setStarted(true);
              setIntroFor(0);
            }}
          >
            Play today&apos;s game
          </button>
          <p className="ml-facts">9 questions · about 3 minutes · free</p>

          {today.days > 0 && (
            <div className="ml-practice">
              <p>Practice days</p>
              <div>
                {Array.from({ length: Math.min(today.days, 30) }, (_, d) => (
                  <a key={d} href={`/daily/more-less?day=${d + 1}`} className={day === d + 1 ? "on" : ""}>{d + 1}</a>
                ))}
              </div>
            </div>
          )}
          <p className="ml-fine">Box office and release dates from Wikipedia. Ratings from IMDb.</p>
          <BrandFooter dark />
        </section>
      )}

      {/* ---------------------------------------------------------------- the clapperboard before each round */}
      {started && introFor !== null && !over && (
        <section className="ml-rintro" key={`ri${introFor}`}>
          <div className="ml-clap">
            <div className="ml-clap-arm" aria-hidden="true" />
            <div className="ml-clap-body">
              <div className="ml-clap-row"><span>Round</span><b>{introFor + 1} <small>of 3</small></b></div>
              <div className="ml-clap-row"><span>Title</span><b><Glyph stat={today.rounds[introFor].stat} size={22} /> {SCENE[today.rounds[introFor].stat]}</b></div>
              <div className="ml-clap-row"><span>Takes</span><b>3</b></div>
              <p className="ml-clap-note">{STATS[today.rounds[introFor].stat].blurb}</p>
            </div>
          </div>
          <p className="ml-sub">Tap the film that {WORD[today.rounds[introFor].stat].replace("is rated", "rates")}.</p>
          <button type="button" className="ml-go" autoFocus onClick={() => setIntroFor(null)}>Action</button>
        </section>
      )}

      {/* ---------------------------------------------------------------- a question */}
      {started && introFor === null && !roundDone && !over && (
        <section className="ml-play">
          <div className="ml-bar">
            <Link href="/daily" className="ml-back">← Daily</Link>
            <span className="ml-pill"><Glyph stat={round.stat} size={15} /> {SCENE[round.stat]} · {qi + 1}/3</span>
          </div>
          <div className="ml-strip" aria-label={`Question ${i + 1} of ${TOTAL}`}>
            {Array.from({ length: TOTAL }, (_, k) => (
              <i key={k} className={`${k < n ? (answers[k].correct ? "ok" : "bad") : ""} ${k === i && !revealing ? "now" : ""} ${k % PER_ROUND === 0 && k > 0 ? "gapl" : ""}`} />
            ))}
          </div>
          <p className="ml-streak">{streak >= 2 ? `Streak ×${streak}` : " "}</p>

          <h2 className="ml-ask">{STATS[round.stat].ask}</h2>
          <div className="ml-duel" key={`q${i}`}>
            {([0, 1] as const).map((side) => {
              const isWinner = shown?.winner === side;
              const picked = shown?.pick === side;
              const cls = shown ? `${isWinner ? "win" : "lose"} ${picked ? (shown.correct ? "right" : "wrong") : ""}` : "";
              return (
                <button
                  key={side}
                  type="button"
                  className={`ml-card ${cls}`}
                  style={{ background: tone(pair[side]) }}
                  disabled={busy || revealing}
                  onClick={() => choose(side)}
                  aria-label={shown ? `${pair[side]}, ${show(round.stat, shown.values[side])}` : `Pick ${pair[side]}`}
                >
                  <span className={`ml-cname ${pair[side].length > 15 ? "long" : ""}`}>{pair[side]}</span>
                  <span className="ml-cval">
                    {shown ? (
                      <>
                        <small>{isWinner ? `▲ ${TAG[round.stat]}` : " "}</small>
                        <b><Count stat={round.stat} to={shown.values[side]} /></b>
                        <small>{shown.est[side] ? "estimated" : " "}</small>
                      </>
                    ) : (
                      <b className="q">?</b>
                    )}
                  </span>
                </button>
              );
            })}
            <span className="ml-vs" aria-hidden="true">vs</span>
          </div>

          {!revealing ? (
            <>
              <p className="ml-hint">Tap the film you pick</p>
              {error && <p className="ml-error" role="alert">{error}</p>}
            </>
          ) : (
            <>
              <p className="ml-verdict" role="status">
                <strong className={shown!.correct ? "ok" : "bad"}>{shown!.correct ? "Correct." : "Not quite."}</strong> {pair[shown!.winner]} {WORD[round.stat]}, {gap(round.stat, shown!.values[0], shown!.values[1])}.
              </p>
              <button type="button" className="ml-go" autoFocus onClick={next}>
                {qi === PER_ROUND - 1 ? "See the round result" : "Next"}
              </button>
            </>
          )}
        </section>
      )}

      {/* ---------------------------------------------------------------- end of a round */}
      {roundDone && (
        <section className="ml-cut" key={`rd${doneRound}`}>
          <p className="ml-kicker">Round {doneRound + 1} · {SCENE[today.rounds[doneRound].stat]}</p>
          <h2 className="ml-cut-word">Cut!</h2>
          <div className="ml-frames" aria-label="This round">
            {rows(doneRound).map((a, k) => <span key={k} className={a.correct ? "ok" : "bad"}>{a.correct ? "✓" : "✗"}</span>)}
          </div>
          <p className="ml-sub"><b>{ROUND_LINE[rows(doneRound).filter((a) => a.correct).length]}.</b> {rows(doneRound).filter((a) => a.correct).length} of 3 right{doneRound > 0 ? ` · ${score} of ${n} so far` : ""}{streak >= 2 ? ` · streak ×${streak}` : ""}</p>
          <button type="button" className="ml-go" autoFocus onClick={afterRound}>{n >= TOTAL ? "See your result" : `On to round ${doneRound + 2}`}</button>
        </section>
      )}

      {/* ---------------------------------------------------------------- the result */}
      {over && (
        <section className="ml-result">
          <Link href="/daily" className="ml-back">← Daily games</Link>
          <p className="ml-kicker left">More or Less · Game {String(today.no).padStart(2, "0")}</p>
          <div className="ml-score"><b>{score}</b><span>/{TOTAL}</span></div>
          <p className="ml-line">{RESULT_LINE(score)}</p>
          <p className="ml-meta">Best streak ×{best}{!day && clock ? ` · Next game in ${clock}` : ""}</p>

          <div className="ml-tally">
            {today.rounds.map((rd, k) => (
              <div key={k}>
                <span><Glyph stat={rd.stat} size={18} /> {SCENE[rd.stat]}</span>
                <i>{rows(k).map((a, j) => <u key={j} className={a.correct ? "ok" : "bad"}>{a.correct ? "✓" : "✗"}</u>)}</i>
              </div>
            ))}
          </div>

          <button type="button" className="ml-go" onClick={share}>{copied ? "Copied" : "Share my score"}</button>

          <details className="ml-ledger">
            <summary>See every answer</summary>
            <ul>
              {today.rounds.map((rd, k) =>
                rows(k).map((a, j) => {
                  const p = rd.pairs[j];
                  return (
                    <li key={k * PER_ROUND + j} className={a.correct ? "ok" : "bad"}>
                      <span aria-hidden="true">{a.correct ? "✓" : "✗"}</span>
                      <p>
                        <b className={a.winner === 0 ? "w" : ""}>{p[0]}</b> <em>{show(rd.stat, a.values[0])}</em>
                        <br />
                        <b className={a.winner === 1 ? "w" : ""}>{p[1]}</b> <em>{show(rd.stat, a.values[1])}</em>
                      </p>
                    </li>
                  );
                })
              )}
            </ul>
          </details>

          {day && <p className="ml-next-in">Practice day {day}. <a href={`/daily/more-less?day=${Math.min(day + 1, today.days)}`}>Try another →</a></p>}
          <div className="ml-more-games">
            <Link href="/daily/emoji">Play Emoji Pictionary <span>→</span></Link>
            <Link href="/daily/chaakara">Play Chaakara <span>→</span></Link>
          </div>
          <p className="ml-fine">Box office and release dates from Wikipedia. Ratings from IMDb.</p>
          <BrandFooter dark />
        </section>
      )}
    </>
  );
}

const CSS = `
html, body { background:#141417; }
:root { color-scheme:dark; }
.ml { --bg:#141417; --ink:#EDEBE6; --mute:#8D8D95; --line:#2A2A30; --ok:#3DBE7A; --bad:#E5604D; min-height:100svh; background:var(--bg); color:var(--ink); font-family:var(--font-grotesk), system-ui, sans-serif; }
.ml * { box-sizing:border-box; }
.ml-wrap { width:100%; max-width:480px; margin:0 auto; padding:0 20px 32px; min-height:100svh; display:flex; flex-direction:column; }
.ml-back { display:inline-flex; align-items:center; min-height:48px; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.04em; color:var(--mute); text-decoration:none; }
.ml-back:hover { color:var(--ink); text-decoration:underline; }
.ml-kicker { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.04em; color:var(--mute); margin:10px 0 4px; text-align:center; } .ml-kicker.left { text-align:left; margin-top:6px; }
.ml-h1 { font-weight:800; font-size:clamp(32px,10vw,44px); line-height:1.05; letter-spacing:-.02em; margin:6px 0 10px; }
.ml-sub { font-size:16px; line-height:1.5; margin:0 0 14px; color:rgba(237,235,230,.78); } .ml-sub b { color:var(--ink); }
.ml-fine { font-family:var(--font-jetbrains-mono), monospace; font-size:11px; color:var(--mute); margin:20px 0 0; text-align:center; }
button:focus-visible, a:focus-visible, summary:focus-visible { outline:3px solid var(--ink); outline-offset:3px; }

.ml-go { appearance:none; width:100%; min-height:58px; border:0; border-radius:14px; background:var(--ink); color:var(--bg); font-family:inherit; font-weight:700; font-size:17px; cursor:pointer; transition:transform .1s, background .15s; }
.ml-go:hover { background:#fff; } .ml-go:active { transform:scale(.985); }

/* ---- start screen */
.ml-intro { display:flex; flex-direction:column; }
.ml-top { display:flex; align-items:center; justify-content:space-between; }
.ml-no { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--mute); }
.ml-title { font-weight:800; font-size:clamp(52px,17vw,76px); line-height:.98; letter-spacing:-.035em; margin:28px 0 14px; }
.ml-lede { font-size:18px; line-height:1.45; color:rgba(237,235,230,.78); margin:0 0 28px; max-width:30ch; }
.ml-rounds { list-style:none; padding:0; margin:0 0 28px; border-top:1px solid var(--line); }
.ml-rounds li { display:flex; align-items:center; gap:16px; padding:16px 0; border-bottom:1px solid var(--line); }
.ml-rn { flex:none; width:30px; height:30px; border-radius:50%; background:var(--ink); color:var(--bg); display:grid; place-items:center; font-weight:700; font-size:14px; }
.ml-rt { flex:1; display:grid; gap:2px; } .ml-rt b { font-weight:700; font-size:17px; } .ml-rt small { font-size:14px; color:var(--mute); }
.ml-rounds svg { flex:none; color:var(--mute); }
.ml-facts { text-align:center; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--mute); margin:12px 0 0; }
.ml-practice { margin-top:26px; } .ml-practice p { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--mute); margin:0 0 8px; }
.ml-practice div { display:flex; flex-wrap:wrap; gap:8px; }
.ml-practice a { min-width:44px; min-height:44px; display:grid; place-items:center; border:1px solid var(--line); border-radius:10px; color:var(--ink); text-decoration:none; font-family:var(--font-jetbrains-mono), monospace; font-size:13px; }
.ml-practice a.on { background:var(--ink); color:var(--bg); border-color:var(--ink); }

/* ---- the clapperboard */
.ml-rintro, .ml-cut { margin:auto 0; padding:24px 0; }
.ml-clap { margin:0 0 22px; }
.ml-clap-arm { height:30px; background:repeating-linear-gradient(115deg, var(--ink) 0 22px, var(--bg) 22px 44px); border:2px solid var(--ink); border-radius:6px 6px 0 0; transform-origin:0 100%; }
.ml-clap-body { background:var(--bg); border:2px solid var(--ink); border-top:0; border-radius:0 0 6px 6px; padding:4px 18px 16px; }
.ml-clap-row { display:flex; align-items:baseline; justify-content:space-between; gap:12px; padding:12px 0; border-bottom:1px solid var(--line); }
.ml-clap-row span { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--mute); }
.ml-clap-row b { font-weight:800; font-size:24px; letter-spacing:-.01em; display:inline-flex; align-items:center; gap:8px; text-align:right; }
.ml-clap-row small { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; font-weight:400; color:var(--mute); }
.ml-clap-note { margin:12px 0 0; font-size:14px; line-height:1.45; color:var(--mute); }

/* ---- playing */
.ml-play { display:flex; flex-direction:column; flex:1; }
.ml-bar { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.ml-pill { display:inline-flex; align-items:center; gap:7px; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--mute); }
.ml-strip { display:flex; gap:4px; margin:6px 0 0; }
.ml-strip i { flex:1; height:4px; border-radius:2px; background:var(--line); } .ml-strip i.gapl { margin-left:8px; }
.ml-strip i.ok { background:var(--ok); } .ml-strip i.bad { background:var(--bad); } .ml-strip i.now { background:var(--ink); }
.ml-streak { height:18px; margin:8px 0 6px; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--mute); }
.ml-ask { font-weight:800; font-size:clamp(28px,8.6vw,36px); line-height:1.05; letter-spacing:-.025em; margin:0 0 16px; }
.ml-duel { position:relative; display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.ml-card { appearance:none; position:relative; border:0; border-radius:16px; aspect-ratio:3/4; padding:16px 14px 14px; display:flex; flex-direction:column; justify-content:space-between; align-items:flex-start; text-align:left; color:#fff; font-family:inherit; cursor:pointer; transition:opacity .3s, transform .12s; -webkit-tap-highlight-color:transparent; }
.ml-card:active:not(:disabled) { transform:scale(.98); }
.ml-card:disabled { cursor:default; }
.ml-cname { font-weight:800; font-size:clamp(22px,7vw,28px); line-height:1.05; letter-spacing:-.02em; overflow-wrap:anywhere; }
.ml-cname.long { font-size:clamp(18px,5.6vw,22px); }
.ml-cval { display:grid; gap:2px; width:100%; }
.ml-cval b { font-weight:800; font-size:clamp(24px,7.4vw,32px); line-height:1.05; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
.ml-cval b.q { font-size:44px; opacity:.45; }
.ml-cval small { font-family:var(--font-jetbrains-mono), monospace; font-size:11px; opacity:.8; min-height:14px; }
.ml-vs { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:36px; height:36px; border-radius:50%; background:var(--ink); color:var(--bg); display:grid; place-items:center; font-weight:800; font-size:12px; text-transform:uppercase; box-shadow:0 0 0 4px var(--bg); pointer-events:none; }
.ml-card.lose { opacity:.4; }
.ml-card.lose.wrong { opacity:.75; }
.ml-card.right { outline:4px solid var(--ok); outline-offset:3px; }
.ml-card.wrong { outline:4px solid var(--bad); outline-offset:3px; }
.ml-hint { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--mute); margin:18px 0 0; text-align:center; }
.ml-verdict { font-size:16px; line-height:1.45; margin:18px 0 14px; }
.ml-verdict strong { font-weight:800; } .ml-verdict .ok { color:var(--ok); } .ml-verdict .bad { color:var(--bad); }
.ml-error { color:var(--bad); text-align:center; font-weight:600; margin:12px 0 0; }

/* ---- end of a round */
.ml-cut-word { font-weight:800; font-size:clamp(96px,32vw,140px); line-height:.9; letter-spacing:-.04em; margin:4px 0 18px; }
.ml-frames { display:flex; gap:10px; margin:0 0 18px; }
.ml-frames span { width:64px; height:64px; border-radius:14px; display:grid; place-items:center; font-size:28px; font-weight:700; color:#fff; }
.ml-frames .ok { background:var(--ok); } .ml-frames .bad { background:var(--bad); }

/* ---- the result */
.ml-result { display:flex; flex-direction:column; align-items:stretch; }
.ml-score { line-height:.9; margin:4px 0 8px; } .ml-score b { font-weight:800; font-size:clamp(120px,40vw,168px); letter-spacing:-.05em; } .ml-score span { font-weight:700; font-size:44px; color:var(--mute); margin-left:6px; }
.ml-line { font-weight:700; font-size:20px; margin:0 0 6px; }
.ml-meta { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--mute); margin:0 0 24px; }
.ml-tally { display:grid; border-top:1px solid var(--line); margin-bottom:22px; }
.ml-tally > div { display:flex; align-items:center; justify-content:space-between; padding:14px 0; border-bottom:1px solid var(--line); }
.ml-tally span { display:inline-flex; align-items:center; gap:10px; font-weight:700; font-size:16px; }
.ml-tally svg { color:var(--mute); }
.ml-tally i { display:flex; gap:6px; font-style:normal; }
.ml-tally u { text-decoration:none; width:30px; height:30px; border-radius:8px; display:grid; place-items:center; color:#fff; font-size:15px; font-weight:700; }
.ml-tally u.ok { background:var(--ok); } .ml-tally u.bad { background:var(--bad); }
.ml-ledger { margin:14px 0 4px; border-top:1px solid var(--line); }
.ml-ledger summary { cursor:pointer; list-style:none; min-height:52px; display:flex; align-items:center; justify-content:space-between; font-weight:700; font-size:15px; }
.ml-ledger summary::-webkit-details-marker { display:none; } .ml-ledger summary::after { content:"+"; font-size:20px; font-weight:400; color:var(--mute); } .ml-ledger[open] summary::after { content:"–"; }
.ml-ledger ul { list-style:none; padding:0; margin:0 0 8px; display:grid; }
.ml-ledger li { display:flex; gap:12px; align-items:center; padding:10px 0; border-top:1px solid var(--line); font-size:14px; line-height:1.45; }
.ml-ledger li > span { flex:none; width:22px; font-weight:700; text-align:center; } .ml-ledger li.ok > span { color:var(--ok); } .ml-ledger li.bad > span { color:var(--bad); }
.ml-ledger p { margin:0; color:var(--mute); } .ml-ledger b { font-weight:500; } .ml-ledger b.w { font-weight:800; color:var(--ink); } .ml-ledger em { font-style:normal; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; margin-left:4px; }
.ml-next-in { margin:14px 0 4px; font-size:14px; color:var(--mute); } .ml-next-in a { color:var(--ink); font-weight:700; }
.ml-more-games { display:grid; margin-top:6px; border-top:1px solid var(--line); }
.ml-more-games a { display:flex; align-items:center; justify-content:space-between; min-height:54px; border-bottom:1px solid var(--line); color:var(--ink); text-decoration:none; font-weight:700; font-size:16px; }
.ml-more-games a:hover span { transform:translateX(3px); } .ml-more-games span { transition:transform .15s; }

@media (prefers-reduced-motion: no-preference) {
  .ml-card:nth-child(1) { animation:ml-in .35s cubic-bezier(.2,.8,.2,1) both; } .ml-card:nth-child(2) { animation:ml-in .35s .06s cubic-bezier(.2,.8,.2,1) both; }
  .ml-card.wrong { animation:ml-shake .4s; }
  .ml-verdict { animation:ml-fade .3s .35s both; }
  .ml-clap-arm { animation:ml-clap .5s .1s cubic-bezier(.3,1.5,.5,1) both; } .ml-clap-body { animation:ml-fade .35s both; }
  .ml-cut-word { animation:ml-in .4s both; }
  .ml-frames span { animation:ml-pop .35s both; } .ml-frames span:nth-child(2) { animation-delay:.1s; } .ml-frames span:nth-child(3) { animation-delay:.2s; }
  .ml-score { animation:ml-in .45s both; }
}
@keyframes ml-in { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:none; } }
@keyframes ml-fade { from { opacity:0; } to { opacity:1; } }
@keyframes ml-pop { from { opacity:0; transform:scale(.7); } to { opacity:1; transform:none; } }
@keyframes ml-shake { 0%,100% { transform:translateX(0); } 25% { transform:translateX(-7px); } 50% { transform:translateX(7px); } 75% { transform:translateX(-4px); } }
@keyframes ml-clap { from { transform:rotate(-20deg); } to { transform:none; } }
`;
