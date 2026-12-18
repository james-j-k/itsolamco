"use client";

import BrandFooter from "@/components/GameBrand";
import { Fragment, useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { CATCH, DropNet, Fish, LEGEND, type Level } from "./catch";
import { ambience, buzz, setMuted, sfx, unlockAudio } from "./sound";
import { BOTTOM_M, M_PER_POINT, NET_HANG, PX, World, WORLD_CSS, worldY } from "./world";

// Chaakara prototype. The whole game is one dive: your net hangs from a boat off Fort Kochi, and every right
// answer sinks it deeper (1 point = 1 metre), so after five prompts your depth is your score. Rarer answers sink it
// further and bring up better fish. Each point sinks the net 10 m. A miss brings up an old chappal.

type PromptInfo = { id: string; prompt: string; kind: "film" | "character"; example?: string };
type Today = { no: number; date: string; days?: number; prompts: PromptInfo[] };
type Result = { promptId: string; label: string | null; level: Level; points: number; timedOut?: boolean };
type Reveal = { prompts: { id: string; count: number; best: { label: string; level: string }[]; common: string[] }[] };
type Feedback =
  | { kind: "none" }
  | { kind: "tooShort" }
  | { kind: "unknown"; typed: string }
  | { kind: "offline" }
  | { kind: "notThisOne"; label: string; hint: string | null }
  | { kind: "didYouMean"; typed: string; options: string[] };
type Phase = "intro" | "ready" | "ask" | "dive" | "haul" | "end";
type Stage = "sink" | "catch" | "result";
type Burst = { id: number; x: number; y: number; kind: "kavaru" | "bubble" };

const SECONDS = 25;
const NET_MOUTH = 41; // where the mouth of the drawn net sits, from the top of its picture
const storeKey = (date: string) => `chaakara:${date}`;

// each level's colour on the result screen
const TINT: Record<Level, string> = {
  "Shashi aayi": "#8FA3AD", Mathi: "#C9D6DC", Buddhijeevi: "#D9B77E", Kollaam: "#6FC8D4", Pwoli: "#8FD68A", Kidilan: "#8DB6F0", "Kodiyil Oruvan": "#F7C948",
};

const LINE: Record<Level, string> = {
  "Shashi aayi": "Just an old chappal in the net.",
  Mathi: "Everyone's first thought.",
  Buddhijeevi: "Clever, but so is half of Kerala.",
  Kollaam: "Not everyone thinks of this one.",
  Pwoli: "A proper deep cut.",
  Kidilan: "Hardly anyone goes this deep.",
  "Kodiyil Oruvan": "One in a crore. Rare as they come.",
};

// What a day's total is worth, shallow to deep. Shown on the end screen with the player's own band lit.
const BANDS = [
  { min: 0, ml: "കരയിൽ തന്നെ", en: "Still on the shore", note: "The net barely got wet." },
  { min: 60, ml: "ചെറിയ വള്ളം", en: "A small boat's worth", note: "Enough for one curry." },
  { min: 160, ml: "നല്ല കോള്", en: "A good catch", note: "The market will be happy." },
  { min: 280, ml: "ചാകര!", en: "A full haul", note: "The whole coast heard about it." },
  { min: 400, ml: "കടലിന്റെ രാജാവ്", en: "King of the sea", note: "Rare answers, every time." },
];
const bandOf = (total: number) => [...BANDS].reverse().find((b) => total >= b.min) ?? BANDS[0];
const titleFor = bandOf;

// Days played on this phone: date -> total. Gives the streak, average and best on the end screen.
type Logbook = Record<string, number>;
function readLog(): Logbook {
  try { return JSON.parse(localStorage.getItem("chaakara:log") ?? "{}") as Logbook; } catch { return {}; }
}
function logStats(log: Logbook, today: string) {
  const days = Object.keys(log).sort();
  const totals = days.map((d) => log[d]);
  let streak = 0;
  for (let d = new Date(`${today}T00:00:00Z`); log[d.toISOString().slice(0, 10)] !== undefined; d.setUTCDate(d.getUTCDate() - 1)) streak++;
  return { played: days.length, streak, avg: totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : 0, best: totals.length ? Math.max(...totals) : 0 };
}
// time until the next game, at midnight in India
function untilNext(now: number) {
  const ist = now + 5.5 * 3600e3;
  const left = 86400e3 - (ist % 86400e3);
  const h = Math.floor(left / 3600e3), m = Math.floor((left % 3600e3) / 60e3), s = Math.floor((left % 60e3) / 1000);
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

// the dive: a short build-up, a fast drop, then a long slow settle (cubic-bezier .45, 0, .15, 1)
function plunge(p: number) {
  const x1 = 0.45, x2 = 0.15;
  let t = p;
  for (let i = 0; i < 6; i++) {
    const x = 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t - p;
    const dx = 3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (Math.abs(dx) < 1e-6) break;
    t = Math.min(1, Math.max(0, t - x / dx));
  }
  return 3 * (1 - t) * t * t + t * t * t; // y1 = 0, y2 = 1
}
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Where fish already caught sit inside the net picture.
const SLOTS = [[22, 50], [56, 47], [36, 64], [68, 63], [48, 80]];

/** Prototype: the draft week's days to try, as links to ?day=N (shown only when the week file is there). */
function DayPicker({ days, day }: { days?: number; day?: number }) {
  if (!days) return null;
  return (
    <nav className="ck-days" aria-label="Practice days">
      <span>Practice week</span>
      {Array.from({ length: days }, (_, i) => i + 1).map((n) => (
        <a key={n} href={`?day=${n}`} className={n === day ? "on" : undefined} aria-current={n === day ? "page" : undefined}>{n}</a>
      ))}
    </nav>
  );
}

export default function ChaakaraGame({ day }: { day?: number }) {
  const q = day ? `?day=${day}` : "";
  const [today, setToday] = useState<Today | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [phase, setPhase] = useState<Phase>("intro");
  const [results, setResults] = useState<Result[]>([]);
  const [cur, setCur] = useState(0); // the prompt being played
  const [count, setCount] = useState(3);
  const [stage, setStage] = useState<Stage>("sink");
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null); // a suggestion waiting to be confirmed
  const [feedback, setFeedback] = useState<Feedback>({ kind: "none" });
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(0);
  const [muted, setMutedState] = useState(false);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [copied, setCopied] = useState(false);
  const [peek, setPeek] = useState<Level | null>(null); // the fish tapped on the start screen
  const [open, setOpen] = useState<number | null>(null); // which round is opened on the end screen
  const [stats, setStats] = useState<ReturnType<typeof logStats> | null>(null);
  const [clock, setClock] = useState(0);
  const [shownScore, setShownScore] = useState(0);
  const [gain, setGain] = useState(0);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [diving, setDiving] = useState(false);
  const [short, setShort] = useState(false); // the visible area is small (the phone keyboard is up)
  const [first, setFirst] = useState(false); // nobody has played on this phone yet: show how it works

  const rootRef = useRef<HTMLElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const netRef = useRef<HTMLDivElement>(null);
  const ropeRef = useRef<HTMLDivElement>(null);
  const depthRef = useRef<HTMLElement>(null);
  const darkRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cam = useRef({ a: 0, d: 0 }); // a: where the net's mouth is on screen; d: how deep the net is, in metres
  const tweenId = useRef(0);
  const finishing = useRef(false);
  const burstId = useRef(0);
  const busyRef = useRef(false);
  const resolving = useRef<Promise<unknown> | null>(null); // telling the server a prompt ended without a right answer

  const total = results.reduce((a, r) => a + r.points, 0);
  const prompt = today?.prompts[cur] ?? null;
  const base = results.slice(0, cur).reduce((a, r) => a + r.points, 0); // depth before this prompt
  const last = results[results.length - 1];

  // ---- the camera ----------------------------------------------------------------------------------------------
  const apply = useCallback(() => {
    const { a, d } = cam.current;
    const y = worldY(d);
    // the screen itself must never scroll (the browser tries to when the answer box gets focus)
    if (rootRef.current && rootRef.current.scrollTop) rootRef.current.scrollTop = 0;
    if (worldRef.current) worldRef.current.style.transform = `translate3d(0, ${a - y}px, 0)`;
    if (netRef.current) netRef.current.style.transform = `translate3d(-50%, ${y - NET_MOUTH}px, 0)`;
    if (ropeRef.current) ropeRef.current.style.height = `${Math.max(0, y - NET_MOUTH - worldY(0) + NET_HANG + 6)}px`;
    if (depthRef.current) depthRef.current.textContent = String(Math.round(d));
    if (darkRef.current) darkRef.current.style.opacity = String(Math.min(0.7, Math.sqrt(d / BOTTOM_M) * 0.75));
  }, []);

  const move = useCallback(
    (to: { a?: number; d?: number }, ms: number, ease = easeInOut, onFrame?: (d: number, p: number) => void) =>
      new Promise<void>((done) => {
        const id = ++tweenId.current;
        const from = { ...cam.current };
        const target = { a: to.a ?? from.a, d: to.d ?? from.d };
        if (ms <= 0 || reduced()) {
          cam.current = target;
          apply();
          onFrame?.(target.d, 1);
          return done();
        }
        const t0 = performance.now();
        const step = (t: number) => {
          if (id !== tweenId.current) return done();
          const p = Math.min(1, (t - t0) / ms);
          const e = ease(p);
          cam.current = { a: from.a + (target.a - from.a) * e, d: from.d + (target.d - from.d) * e };
          apply();
          onFrame?.(cam.current.d, p);
          if (p < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      }),
    [apply]
  );

  const height = () => rootRef.current?.clientHeight ?? (typeof window !== "undefined" ? window.innerHeight : 800);
  // Looking at the boat from above the water (start and end screens).
  const skyAnchor = useCallback((d: number) => height() * 0.34 + NET_HANG + d * PX, []);
  // While playing: the net sits between the prompt card and the answer box.
  const playAnchor = useCallback(() => {
    const h = height();
    // offsetTop/offsetHeight ignore the card's swing-in animation, so this is where it will come to rest
    const cardBottom = cardRef.current ? cardRef.current.offsetTop + cardRef.current.offsetHeight : h * 0.36;
    const wanted = cardBottom + Math.min(150, Math.max(40, (h - cardBottom - 100) * 0.3)) + 14;
    // the net runs 41 px above its mouth to 73 px below it: keep all of it clear of the answer box (about 112 px tall)
    const lowest = h - 112 - 8 - 73;
    return Math.max(cardBottom + 24, Math.min(wanted, lowest));
  }, []);

  // Keep the scene placed when the phone rotates or the keyboard opens.
  useEffect(() => {
    // iPhones don't shrink the page for the keyboard: they slide the page up instead, which hides the prompt. So the
    // game fits itself to the part of the screen that can actually be seen.
    const fit = () => {
      const vv = window.visualViewport;
      const el = rootRef.current;
      if (!vv || !el) return;
      el.style.setProperty("--vvt", `${Math.round(vv.offsetTop)}px`);
      el.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
      setShort(vv.height < 560);
    };
    const onScroll = () => fit();
    fit();
    const place = () => {
      if (phase === "intro" || phase === "end") cam.current.a = skyAnchor(cam.current.d);
      else if (phase === "ready" || phase === "ask") cam.current.a = playAnchor();
      apply();
    };
    let later: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      fit();
      place();
      // the keyboard slides in over a moment: place the scene again once it has settled
      clearTimeout(later);
      later = setTimeout(() => { fit(); place(); }, 450);
    };
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("scroll", onScroll);
    return () => {
      clearTimeout(later);
      window.visualViewport?.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [phase, apply, skyAnchor, playAnchor]);

  // ---- loading ---------------------------------------------------------------------------------------------------
  useEffect(() => {
    cam.current = { a: skyAnchor(0), d: 0 };
    apply();
    fetch(`/api/chaakara/today${q}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((t: Today) => {
        setToday(t);
        try {
          const saved = JSON.parse(localStorage.getItem(storeKey(t.date)) ?? "null") as Result[] | null;
          if (saved?.length) {
            const sum = saved.reduce((a, r) => a + r.points, 0);
            setResults(saved);
            setShownScore(sum);
            setCur(saved.length);
            if (saved.length >= t.prompts.length) setPhase("end");
            else { cam.current = { a: skyAnchor(sum * M_PER_POINT), d: sum * M_PER_POINT }; apply(); }
          }
          setFirst(!localStorage.getItem("chaakara:seen"));
          const m = localStorage.getItem("chaakara:muted") === "1";
          setMutedState(m);
          setMuted(m);
        } catch {}
      })
      .catch(() => setLoadError(true));
  }, [apply, skyAnchor, q]);

  useEffect(() => {
    if (today) localStorage.setItem(storeKey(today.date), JSON.stringify(results));
  }, [results, today]);

  useEffect(() => {
    if (phase !== "end" || !today) return;
    const log = readLog();
    log[today.date] = results.reduce((a, r) => a + r.points, 0);
    localStorage.setItem("chaakara:log", JSON.stringify(log));
    const raf = requestAnimationFrame(() => { setStats(logStats(log, today.date)); setClock(Date.now()); });
    const t = setInterval(() => setClock(Date.now()), 1000);
    return () => { cancelAnimationFrame(raf); clearInterval(t); };
  }, [phase, today, results]);

  useEffect(() => {
    if (phase !== "end" && !(phase === "dive" && stage === "result")) return;
    // the server only reveals prompts that are finished, so ask again after each one (once a pass has been recorded)
    let live = true;
    void (resolving.current ?? Promise.resolve())
      .then(() => fetch(`/api/chaakara/reveal${q}`))
      .then((r) => r.json())
      .then((d: Reveal) => { if (live) setReveal(d); })
      .catch(() => {});
    return () => { live = false; };
  }, [phase, stage, results.length, q]);

  // ---- a prompt: three seconds to read it, then the lantern is lit -------------------------------------------------
  useEffect(() => {
    if (phase !== "ready") return;
    const raf = requestAnimationFrame(() => void move({ a: playAnchor() }, 900));
    sfx.count();
    const t1 = setTimeout(() => { setCount(2); sfx.count(); }, 800);
    const t2 = setTimeout(() => { setCount(1); sfx.count(); }, 1600);
    const t3 = setTimeout(() => {
      sfx.count(true);
      finishing.current = false;
      setDeadline(Date.now() + SECONDS * 1000);
      setNow(Date.now());
      setPhase("ask");
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    }, 2400);
    return () => { cancelAnimationFrame(raf); clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [phase, cur, move, playAnchor]);

  useEffect(() => {
    if (phase !== "ask") return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase]);
  const left = phase === "ask" ? Math.max(0, deadline - now) : phase === "ready" ? SECONDS * 1000 : 0;
  const secs = Math.ceil(left / 1000);

  // a trail of bubbles from the net while it sinks
  useEffect(() => {
    if (!diving) return;
    const t = setInterval(() => {
      const w = rootRef.current?.clientWidth ?? 375;
      const id = ++burstId.current;
      const b: Burst = { id, kind: "bubble", x: w / 2 + (Math.random() * 70 - 35), y: cam.current.a + 20 + Math.random() * 40 };
      setBursts((all) => [...all.slice(-14), b]);
      setTimeout(() => setBursts((all) => all.filter((z) => z.id !== id)), 1100);
    }, 90);
    return () => clearInterval(t);
  }, [diving]);

  // the last five seconds: a heartbeat
  useEffect(() => {
    if (phase === "ask" && secs <= 5 && secs > 0) { sfx.beat(); buzz(12); }
  }, [phase, secs]);

  function startPrompt(i: number) {
    unlockAudio();
    try { localStorage.setItem("chaakara:seen", "1"); } catch {}
    // the answer checker takes a few seconds to get ready on a freshly started server: ask again now so it is ready for the first guess
    if (i === 0) void fetch(`/api/chaakara/today${q}`).catch(() => {});
    setCur(i);
    setText("");
    setPending(null);
    setFeedback({ kind: "none" });
    setStage("sink");
    setCount(3);
    setPhase("ready");
  }

  // ---- the dive ---------------------------------------------------------------------------------------------------
  const dive = useCallback(
    async (r: Result) => {
      if (finishing.current) return;
      finishing.current = true;
      inputRef.current?.blur();
      if (!r.points) {
        resolving.current = fetch("/api/chaakara/resolve", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ promptId: r.promptId, day }) }).catch(() => {});
      }
      setResults((rs) => [...rs, r]);
      setPhase("dive");
      setStage("sink");
      setFeedback({ kind: "none" });
      setPending(null);
      setText("");
      setGain(0);
      const from = cam.current.d;
      await sleep(260); // let the keyboard close
      const anchor = height() * 0.4; // the prompt card is gone during the dive, so the net takes the middle
      if (r.points > 0) {
        // One smooth plunge: quick to start, easing out as it reaches its depth. The camera trails the net a little
        // while it is moving fast, then catches up.
        const lines = Array.from(worldRef.current?.querySelectorAll<HTMLElement>(".ck-tier") ?? []);
        const passed = new Set<number>();
        const ms = 1300 + r.points * 18;
        const lag = Math.min(120, 30 + r.points);
        const startA = cam.current.a;
        sfx.splash();
        sfx.sink(ms / 1000);
        buzz(20);
        setDiving(true);
        await move({ d: from + r.points * M_PER_POINT }, ms, plunge, (d, p) => {
          cam.current.a = startA + (anchor - startA) * Math.min(1, p * 2) + lag * Math.pow(Math.sin(Math.PI * p), 1.6);
          apply();
          lines.forEach((el, i) => {
            if (!passed.has(i) && d >= from + Number(el.dataset.m) - 0.1) {
              passed.add(i);
              el.classList.add("hit");
              sfx.tok(i);
              buzz(8);
            }
          });
        });
        cam.current.a = anchor;
        apply();
        setDiving(false);
      } else {
        await move({ a: anchor }, 500);
      }
      setStage("catch");
      sfx.plop();
      await sleep(r.points > 0 ? 900 : 1000);
      setStage("result");
      sfx.thud();
      if (r.level === "Kodiyil Oruvan") { sfx.golden(); buzz([30, 40, 30, 40, 90]); } else buzz(35);
      // count the score up
      for (let i = 1; i <= 12 && r.points; i++) {
        await sleep(45);
        setGain(Math.round((r.points * i) / 12));
        setShownScore((s) => s + Math.round((r.points * i) / 12) - Math.round((r.points * (i - 1)) / 12));
        sfx.tick(i);
      }
    },
    [move, apply, day]
  );

  // Time's up: the lantern goes out. An answer already on its way gets a moment to arrive first.
  const timeUp = useRef<() => void>(() => {});
  useEffect(() => {
    timeUp.current = () => {
      if (busyRef.current) return void setTimeout(() => timeUp.current(), 300);
      if (Date.now() < deadlineRef.current) return; // the time spent waiting for the check was given back
      if (!prompt) return;
      sfx.timeUp();
      void dive({ promptId: prompt.id, label: null, level: "Shashi aayi", points: 0, timedOut: true });
    };
  }, [prompt, dive]);
  useEffect(() => {
    if (phase !== "ask") return;
    const t = setTimeout(() => timeUp.current(), Math.max(0, deadline - Date.now()) + 150);
    return () => clearTimeout(t);
  }, [phase, deadline]);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  const deadlineRef = useRef(0);
  useEffect(() => { deadlineRef.current = deadline; }, [deadline]);
  useEffect(() => { apply(); }, [phase, apply]);

  async function send(body: { text?: string; picked?: string }) {
    if (!prompt || busy || finishing.current || phase !== "ask") return;
    if (body.text !== undefined && body.text.trim().length < 2) { setFeedback({ kind: "tooShort" }); return; }
    setBusy(true);
    const started = Date.now();
    try {
      // A check normally takes under a second. If a server is slow to wake up, ask again rather than leave the player waiting.
      let res: Response | null = null;
      for (const wait of [6000, 15000]) {
        try {
          res = await fetch("/api/chaakara/guess", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ promptId: prompt.id, day, ...body }), signal: AbortSignal.timeout(wait) });
          if (res.status < 500) break;
        } catch {
          res = null;
        }
      }
      if (!res) throw new Error("no answer");
      const v = await res.json();
      // time spent waiting for the check is not the player's: give it back (up to 20 s)
      if (v.kind !== "correct") setDeadline((d) => d + Math.min(20000, Date.now() - started));
      if (v.kind === "correct") {
        void dive({ promptId: prompt.id, label: v.label, level: v.level as Level, points: v.points });
        return;
      }
      if (v.kind === "didYouMean") {
        // Offer the closest name in the box: casting again confirms it, typing changes it.
        const typed = body.text ?? "";
        setFeedback({ kind: "didYouMean", typed, options: v.options });
        if (v.options.length === 1) { setText(v.options[0]); setPending(v.options[0]); } else setPending(null);
        sfx.blip();
        setTimeout(() => sfx.blip(), 90);
        return;
      }
      sfx.wrong();
      buzz(40);
      setShake(true);
      setTimeout(() => setShake(false), 400);
      setPending(null);
      if (v.kind === "notThisOne") setFeedback({ kind: "notThisOne", label: v.label, hint: (v as { hint?: string | null }).hint ?? null });
      else if (v.reason === "tooShort") setFeedback({ kind: "tooShort" });
      else setFeedback({ kind: "unknown", typed: body.text ?? body.picked ?? "" });
      setText("");
    } catch {
      setFeedback({ kind: "offline" }); // the answer stays in the box: cast again to retry
    } finally {
      setBusy(false);
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    }
  }

  function submit() {
    if (pending && text === pending) void send({ picked: pending });
    else void send({ text });
  }

  function next() {
    if (!today) return;
    if (results.length < today.prompts.length) return startPrompt(results.length);
    // haul the net up
    setPhase("haul");
    sfx.reel(18);
    void move({ a: skyAnchor(0), d: 0 }, 1900, easeInOut).then(() => { sfx.plop(); setPhase("end"); });
  }

  // ---- little things you can touch -------------------------------------------------------------------------------
  function spawn(kind: Burst["kind"], x: number, y: number) {
    const id = ++burstId.current;
    setBursts((b) => [...b.slice(-8), { id, x, y, kind }]);
    setTimeout(() => setBursts((b) => b.filter((z) => z.id !== id)), kind === "kavaru" ? 1300 : 1100);
  }

  // Tapping the sea lights up kavaru, like the glowing water at Kumbalangi.
  // The sea hums under the prompt screen and the dive, and goes quiet elsewhere.
  useEffect(() => {
    ambience(phase === "ready" || phase === "ask" || phase === "dive");
  }, [phase]);
  useEffect(() => () => ambience(false), []);

  // Start screen: a tapped fish wriggles and says what it is worth.
  function showFish(l: Level, el: HTMLElement) {
    unlockAudio();
    if (l === "Kodiyil Oruvan") sfx.golden(); else sfx.blip();
    buzz(10);
    setPeek(l);
    el.querySelector(".ck-rate-fish")?.animate(
      [{ transform: "none" }, { transform: "translateY(-10px) rotate(-14deg)" }, { transform: "translateY(-4px) rotate(12deg)" }, { transform: "translateY(-6px) rotate(-8deg)" }, { transform: "none" }],
      { duration: 650, easing: "cubic-bezier(.3,1.3,.5,1)" },
    );
  }

  // Start screen: the sky shifts a little with the finger or mouse.
  function tilt(e: RPointerEvent<HTMLElement>) {
    if (phase !== "intro" || !rootRef.current) return;
    const b = rootRef.current.getBoundingClientRect();
    rootRef.current.style.setProperty("--px", ((e.clientX - b.left) / b.width * 2 - 1).toFixed(3));
    rootRef.current.style.setProperty("--py", ((e.clientY - b.top) / b.height * 2 - 1).toFixed(3));
  }

  function touchSea(e: RPointerEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest("button, input, a, .ck-dock, .ck-end, .ck-hud")) return;
    const box = rootRef.current?.getBoundingClientRect();
    if (!box) return;
    const y = e.clientY - box.top;
    const surface = cam.current.a - (worldY(cam.current.d) - worldY(0)) - NET_HANG;
    if (y < surface) return; // that's the sky
    unlockAudio();
    sfx.kavaru();
    spawn("kavaru", e.clientX - box.left, y);
  }

  function typed(v: string) {
    if (v.length > text.length && phase === "ask") {
      const w = rootRef.current?.clientWidth ?? 375;
      spawn("bubble", w / 2 + (Math.random() * 36 - 18), cam.current.a + 30);
      sfx.blip();
      netRef.current?.querySelector(".ck-net-in")?.animate(
        [{ transform: "translateY(0)" }, { transform: "translateY(6px) rotate(1deg)" }, { transform: "translateY(0)" }],
        { duration: 280, easing: "ease-out", composite: "add" },
      );
    }
    setText(v);
    if (pending && v !== pending) setPending(null);
    if (feedback.kind !== "none" && v !== pending) setFeedback({ kind: "none" });
  }

  function toggleMute() {
    const m = !muted;
    setMutedState(m);
    setMuted(m);
    if (m) ambience(false); else if (phase === "ready" || phase === "ask" || phase === "dive") ambience(true);
    localStorage.setItem("chaakara:muted", m ? "1" : "0");
  }

  function playAgain() {
    if (!today) return;
    localStorage.removeItem(storeKey(today.date));
    setResults([]);
    setReveal(null);
    setShownScore(0);
    setCur(0);
    cam.current = { a: skyAnchor(0), d: 0 };
    apply();
    setPhase("intro");
  }

  // A picture of the dive for WhatsApp or Instagram: score, depth and the fish from each prompt. Never the answers.
  async function shareImage(): Promise<File | null> {
    if (!today) return null;
    try {
      await document.fonts?.ready;
      const W = 1080, H = 1350;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const g = c.getContext("2d");
      if (!g) return null;
      const fam = rootRef.current ? getComputedStyle(rootRef.current).fontFamily : "system-ui, sans-serif";
      const sea = g.createLinearGradient(0, 0, 0, H);
      sea.addColorStop(0, "#0E3B55"); sea.addColorStop(0.55, "#0A2536"); sea.addColorStop(1, "#050E16");
      g.fillStyle = sea; g.fillRect(0, 0, W, H);
      g.textAlign = "center";
      g.fillStyle = "#F3E6C4"; g.font = `800 200px ${fam}`; g.fillText("ചാകര", W / 2, 250);
      g.fillStyle = "#9DB3BA"; g.font = `500 32px ${fam}`; g.fillText(`THE DAILY MALAYALAM CINEMA DIVE · #${today.no}`, W / 2, 320);
      g.fillStyle = "#F3E6C4"; g.font = `600 220px ${fam}`; g.fillText(String(total), W / 2, 570);
      g.fillStyle = "#FFB547"; g.font = `500 54px ${fam}`; g.fillText(`−${(total * M_PER_POINT).toLocaleString("en-IN")} m`, W / 2, 650);
      g.font = `800 58px ${fam}`; g.fillText(titleFor(total).ml, W / 2, 745);
      g.fillStyle = "#C9D7D3"; g.font = `500 34px ${fam}`; g.fillText(titleFor(total).en, W / 2, 795);
      results.forEach((r, i) => {
        const y = 880 + i * 74;
        g.fillStyle = TINT[r.level]; g.beginPath(); g.arc(300, y - 12, 22, 0, Math.PI * 2); g.fill();
        g.textAlign = "left"; g.fillStyle = "#F3E6C4"; g.font = `600 38px ${fam}`; g.fillText(r.level, 350, y);
        g.textAlign = "right"; g.fillStyle = "#9DB3BA"; g.fillText(`+${r.points}`, 780, y);
        g.textAlign = "center";
      });
      g.fillStyle = "#7CF5E0"; g.font = `600 34px ${fam}`; g.fillText("itsolamco.in/daily/chaakara", W / 2, 1290);
      const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/png"));
      return blob ? new File([blob], `chaakara-${today.no}.png`, { type: "image/png" }) : null;
    } catch { return null; }
  }

  async function share() {
    if (!today) return;
    const line = results.map((r) => CATCH[r.level].emoji).join(" ");
    const msg = `Chaakara #${today.no} · ${total} points · sank to ${(total * M_PER_POINT).toLocaleString("en-IN")} m\n${line}\n${titleFor(total).en}\nitsolamco.in/daily/chaakara`;
    try {
      const pic = await shareImage();
      if (pic && navigator.canShare?.({ files: [pic] })) await navigator.share({ files: [pic], text: msg });
      else if (navigator.share) await navigator.share({ text: msg });
      else { await navigator.clipboard.writeText(msg); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch {}
  }

  const playing = phase === "ready" || phase === "ask" || phase === "dive";
  const caught = results.filter((r, i) => !(phase === "dive" && i === results.length - 1));
  const frac = left / (SECONDS * 1000);
  const gold = phase === "dive" && stage !== "sink" && last?.level === "Kodiyil Oruvan";

  return (
    <main ref={rootRef} className={`ck ${phase}${short ? " short" : ""}${phase === "dive" && stage === "result" ? " landed" : ""}${gold ? " gold" : ""}${diving ? " diving" : ""}${phase === "ask" && secs <= 5 ? " low" : ""}`} onPointerDown={touchSea} onPointerMove={tilt} style={{ ["--lamp" as string]: phase === "ask" ? String(0.2 + 0.8 * frac) : "1", ["--dim" as string]: phase === "ask" ? String(1 - frac) : "0" }}>
      <style>{CSS}</style>
      <style>{WORLD_CSS}</style>

      {/* the scene and the net, moved by the camera */}
      <div ref={worldRef} className="ck-world">
        <World />
        <div className="ck-rope" ref={ropeRef} />
        {playing && prompt && (
          <div className="ck-tiers" key={cur}>
            {LEGEND.map((l, i) => (
              <div key={l} className="ck-tier" data-m={CATCH[l].points * M_PER_POINT} style={{ top: worldY((base + CATCH[l].points) * M_PER_POINT) }}>
                <span><Fish level={l} size={26} /> {l} <b>+{CATCH[l].points}</b></span>
                <i className="ck-ghost" style={{ animationDuration: `${16 + i * 3}s`, animationDelay: `${-i * 4.5}s` }}><Fish level={l} size={l === "Kodiyil Oruvan" ? 40 : 30} /></i>
              </div>
            ))}
          </div>
        )}
        <div ref={netRef} className={`ck-net${phase === "dive" && stage === "sink" ? " sinking" : ""}${shake ? " jolt" : ""}`}>
          {phase === "dive" && stage !== "result" && last && <div className={`ck-tag${last.points ? "" : " miss"}`}>{last.label ? `“${last.label}”` : last.timedOut ? "lantern out" : "passed"}</div>}
          <div className="ck-net-in">
            <DropNet />
            {caught.map((r, i) => (
              <div key={i} className="ck-slot" style={{ left: SLOTS[i % 5][0], top: SLOTS[i % 5][1] }}><Fish level={r.level} size={34} /></div>
            ))}
          </div>
          {(phase === "ready" || phase === "ask") && (
            <div className="ck-nibblers" aria-hidden="true">
              {[0, 1, 2].map((k) => (
                <i key={k} style={{ top: 50 + k * 22, animationDuration: `${7 + k * 2.2}s`, animationDelay: `${-k * 2.6}s` }}>
                  <svg viewBox="0 0 40 20" width={18 - k * 3} height={9 - k * 1.5}><path d="M 38 10 C 32 2, 16 2, 8 10 C 16 18, 32 18, 38 10 Z M 9 10 L 1 3 L 3 10 L 1 17 Z" fill="currentColor" /></svg>
                </i>
              ))}
            </div>
          )}
          {phase === "dive" && stage !== "sink" && last && (
            <div className={`ck-catch${last.points ? "" : " chappal"}`}><Fish level={last.level} size={last.level === "Kodiyil Oruvan" ? 150 : 128} /></div>
          )}
        </div>
      </div>
      <div ref={darkRef} className="ck-dark" />
      <div className="ck-vig" aria-hidden="true" />
      {phase === "ask" && <div className="ck-ignite" key={`ig${cur}`} aria-hidden="true" />}
      {gold && <div className="ck-rays" />}

      <div className="ck-fx" aria-hidden="true">
        {bursts.map((b) => (
          <div key={b.id} className={`ck-${b.kind}`} style={{ left: b.x, top: b.y }}>
            {b.kind === "kavaru" ? Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ["--r" as string]: `${i * 30}deg`, ["--k" as string]: `${28 + (i % 3) * 16}px` }} />) : <i />}
          </div>
        ))}
      </div>

      {loadError && <p className="ck-error ck-ui">Today&apos;s game didn&apos;t load. Check your connection and reload the page.</p>}

      {/* top bar */}
      {!loadError && today && phase !== "intro" && phase !== "end" && (
        <header className="ck-hud ck-ui">
          <div className="ck-gauge"><small>Depth</small><span><b ref={depthRef} /> m</span></div>
          <ol className="ck-pips" aria-label="Your catch so far">
            {today.prompts.map((p, i) => {
              const r = results[i];
              return <li key={p.id} className={i === cur && playing && !r ? "now" : ""}>{r ? <Fish level={r.level} size={22} /> : null}</li>;
            })}
          </ol>
          <div className="ck-gauge right"><small>Score</small><span><b>{shownScore}</b></span></div>
        </header>
      )}
      <button className="ck-mute ck-ui" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? "Turn sound on" : "Turn sound off"}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />{muted ? <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" /> : <path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" strokeWidth="2" fill="none" />}</svg>
      </button>

      {/* start */}
      {!loadError && phase === "intro" && (
        <section className="ck-intro ck-ui">
          <h1 className="ck-title" lang="ml" aria-label="ചാകര">
            {["ചാ", "ക", "ര"].map((g, i) => (
              <span key={g} className="ck-letter" style={{ ["--i" as string]: i }} aria-hidden="true"><span>{g}</span></span>
            ))}
          </h1>
          <p className="ck-sub">The daily Malayalam cinema dive{today ? ` · #${today.no}` : ""}</p>
          <p className="ck-lede">Name one film or character in 25 seconds. The rarer your answer, the deeper the net sinks and the better the fish.</p>

          <details className="ck-how">
            <summary>{first ? "New here? How it works" : "How it works"}</summary>
            <ol>
              <li>Each prompt gives you 25 seconds. Type one answer that fits.</li>
              <li>Spell it how it sounds. Manglish is fine, and a typo gets a &ldquo;Did you mean?&rdquo;</li>
              <li>The first answer everyone thinks of earns little. The rarer the answer, the deeper the net sinks.</li>
              <li>A wrong guess costs nothing but time. Stuck? Pass and move on.</li>
              <li>No list can hold every right answer. Ours comes from public film data, so a real film or character may be missing. If yours is turned down, that is the list, not you.</li>
            </ol>
          </details>

          <div className="ck-board">
            <p className="ck-board-head"><span>Harbour rates</span><span>points per fish</span></p>
            <ul className="ck-legend">
              {LEGEND.map((l, i) => (
                <li key={l}>
                  <button className={`ck-rate${peek === l ? " on" : ""}${l === "Kodiyil Oruvan" ? " gold" : ""}`} onClick={(e) => showFish(l, e.currentTarget)} aria-label={`${l}, ${CATCH[l].points} points`}>
                    <span className="ck-rate-fish" style={{ animationDelay: `${-i * 0.7}s` }}><Fish level={l} size={44} /></span>
                    <b>{CATCH[l].points}</b>
                    <span className="ck-rate-name">{l}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="ck-board-say" aria-live="polite">
              {peek ? <><b style={{ color: TINT[peek] }}>{peek}</b> · {LINE[peek]}</> : "Tap a fish to see what it means."}
            </p>
          </div>

          <button className="ck-cta" disabled={!today} onClick={() => startPrompt(results.length)}>
            <span>{results.length ? `Carry on · ${results.length} of ${today?.prompts.length ?? 5} done` : "Cast the net"}</span>
            <span className="ck-cta-arrow" aria-hidden="true">▾</span>
          </button>
          <p className="ck-small"><i className="ck-tapdot" aria-hidden="true" />Tap the water to light up the kavaru</p>
          <p className="ck-small dim">Answers come from Wikipedia film data</p>
          <p className="ck-small dim">No list can hold every right answer, so a real one may not be counted.</p>
          <BrandFooter dark />
          <DayPicker days={today?.days} day={day} />
        </section>
      )}

      {/* the prompt, hanging like a signboard */}
      {!loadError && (phase === "ready" || phase === "ask") && prompt && today && (
        <div ref={cardRef} className="ck-card ck-ui" key={cur}>
          <p className="ck-eyebrow">Prompt {cur + 1} of {today.prompts.length} · {prompt.kind === "film" ? "name a film" : "name a character"}</p>
          <h2 className="ck-prompt" aria-label={prompt.prompt}>
            {prompt.prompt.split(" ").map((w, i) => (
              <Fragment key={i}><span className="ck-word" style={{ ["--w" as string]: i }} aria-hidden="true">{w}</span>{" "}</Fragment>
            ))}
          </h2>
          {prompt.example && <p className="ck-eg">{prompt.example}</p>}
          <p className="ck-hint">{cur === 0 ? "spell it how it sounds · " : ""}rarer answers sink deeper ▾</p>
        </div>
      )}

      {!loadError && phase === "ready" && (
        <div className="ck-count ck-ui" aria-live="polite">
          <span>lantern lights in</span>
          <b key={count}>{count}</b>
        </div>
      )}

      {/* the answer box */}
      {!loadError && phase === "ask" && prompt && (
        <div className="ck-dock ck-ui">
          <div className="ck-pill" aria-live="polite">
            {feedback.kind === "tooShort" && <p>Type a bit more of the name.</p>}
            {feedback.kind === "unknown" && <p>Nothing by that name in our sea. Try another.</p>}
            {feedback.kind === "offline" && <p>Couldn&rsquo;t check that one. Your answer is still here: cast again.</p>}
            {feedback.kind === "notThisOne" && <p><b>{feedback.label}</b> is real, but it&apos;s not in this net.{feedback.hint ? <> {feedback.hint}</> : null} Try another.</p>}
            {feedback.kind === "didYouMean" && feedback.options.length === 1 && (
              <button className="ck-dym" onClick={() => send({ picked: feedback.options[0] })} disabled={busy}>
                <span className="was">“{feedback.typed}”</span> <span className="arrow">→</span> <span className="now">{feedback.options[0]}?</span>
                <small>Did you mean this? Cast again to confirm, or edit it.</small>
              </button>
            )}
            {feedback.kind === "didYouMean" && feedback.options.length > 1 && (
              <div className="ck-dym many">
                <small>“{feedback.typed}”: did you mean</small>
                <div className="ck-chips">
                  {feedback.options.map((o) => <button key={o} onClick={() => send({ picked: o })} disabled={busy}>{o}</button>)}
                </div>
              </div>
            )}
          </div>
          <form className="ck-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className={`ck-dial${secs <= 5 ? " low" : ""}`} aria-label={`${secs} seconds left`}>
              <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" className="track" /><circle cx="24" cy="24" r="21" className="fill" style={{ strokeDashoffset: `${132 * (1 - frac)}` }} /></svg>
              <b>{secs}</b>
            </div>
            <input
              ref={inputRef}
              className={`${shake ? "shake" : ""}${pending ? " suggested" : ""}`}
              value={text}
              onChange={(e) => typed(e.target.value)}
              placeholder={prompt.kind === "film" ? "Type a film…" : "Type a character…"}
              aria-label="Your answer"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="words"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={80}
            />
            <button type="submit" disabled={busy || !text.trim()}>{busy ? "…" : pending && text === pending ? "Yes!" : "Cast"}</button>
          </form>
          <button className="ck-pass" onClick={() => dive({ promptId: prompt.id, label: null, level: "Shashi aayi", points: 0 })}>Pass this one</button>
        </div>
      )}

      {/* what came up */}
      {!loadError && phase === "dive" && stage === "result" && last && today && (
        <div className="ck-res ck-ui" aria-live="polite" style={{ ["--lv" as string]: TINT[last.level] }}>
          <div className="ck-res-text">
            <p className="ck-fishname">{last.points ? `you caught · ${CATCH[last.level].fish}` : "you caught · an old chappal"}</p>
            <p className={`ck-lvl${last.level.length > 10 ? " long" : ""}`}>{last.level}</p>
            <p className="ck-what">{last.label ? `“${last.label}”` : last.timedOut ? "The lantern went out" : "Passed"}</p>
            <p className="ck-gain">{last.points ? <><b>+{gain} pts</b> · sank {(last.points * M_PER_POINT).toLocaleString("en-IN")} m</> : <>no points · the net stays put</>}</p>
            <p className="ck-line">{LINE[last.level]}</p>
            {(() => {
              const rv = reveal?.prompts.find((x) => x.id === last.promptId);
              if (!rv) return null;
              const more = rv.best.filter((b) => b.label !== last.label && (last.points === 0 || CATCH[b.level as Level].points > last.points)).slice(0, 2);
              if (!more.length) return last.points ? <p className="ck-also">That&apos;s as deep as it goes.</p> : null;
              return <p className="ck-also">{last.points ? "Deeper still" : "Could have caught"}: {more.map((b) => b.label).join(" · ")}</p>;
            })()}
          </div>
          <button className="ck-go" onClick={next} autoFocus>{results.length >= today.prompts.length ? "Haul the net up ▲" : "Next prompt ▼"}</button>
        </div>
      )}

      {/* the end: the whole dive at a glance */}
      {!loadError && phase === "end" && today && (
        <section className="ck-end ck-ui">
          <header className="ck-end-top">
            <span className="ck-brand" lang="ml">ചാകര</span>
            <span>Dive #{today.no} complete</span>
          </header>

          <div className="ck-end-hero">
            <div>
              <p className="ck-big">{total}</p>
              <p className="ck-sunk">−{(total * M_PER_POINT).toLocaleString("en-IN")} m</p>
            </div>
            <div className="ck-haul">
              <DropNet />
              {results.map((r, i) => <div key={i} className="ck-slot" style={{ left: SLOTS[i % 5][0], top: SLOTS[i % 5][1], animationDelay: `${0.3 + i * 0.12}s` }}><Fish level={r.level} size={34} /></div>)}
            </div>
          </div>
          <p className="ck-band-now"><span lang="ml">{titleFor(total).ml}</span> · {titleFor(total).en}</p>
          {stats && stats.streak > 0 && <p className="ck-streak">{stats.streak}-day streak{stats.streak === stats.best ? "" : ` · best total ${stats.best}`}</p>}

          <div className="ck-endbtns">
            <button className="ck-btn hot" onClick={share}>{copied ? "Copied ✓" : "Share result"}</button>
            {!!today.days && <button className="ck-btn cool" onClick={playAgain}>Play again (practice) ⟲</button>}
            {!!today.days && (day ?? 0) < today.days && <a className="ck-btn cool" href={`?day=${(day ?? 0) + 1}`}>Next practice day: Day {(day ?? 0) + 1} →</a>}
          </div>
          <DayPicker days={today.days} day={day} />

          <div className="ck-panel">
            <p className="ck-label">Dive log <em>deeper = rarer</em></p>
            <div className="ck-log-chart">
              <div className="ck-axis"><span>0 m</span><span>−500</span><span>−1,000</span></div>
              {today.prompts.map((p, i) => {
                const r = results[i];
                const h = ((r?.points ?? 0) / 100) * 100;
                return (
                  <div key={p.id} className="ck-col" style={{ ["--lv" as string]: TINT[r?.level ?? "Shashi aayi"] }}>
                    <div className="ck-stick" style={{ height: `${h}%`, animationDelay: `${0.2 + i * 0.12}s` }} />
                    <div className="ck-col-fish" style={{ top: `${h}%`, animationDelay: `${0.5 + i * 0.12}s` }}>{r && <Fish level={r.level} size={30} />}</div>
                    <span className="ck-col-no">{i + 1}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ck-panel">
            <p className="ck-label">The haul</p>
            <ol className="ck-bands">
              {BANDS.map((b, i) => {
                const next = BANDS[i + 1]?.min;
                const mine = b === titleFor(total);
                return (
                  <li key={b.min} className={mine ? "mine" : ""}>
                    <span className="range">{next ? `${b.min}–${next - 1}` : `${b.min}+`}</span>
                    <span className="what"><b lang="ml">{b.ml}</b> {b.en}. {b.note}</span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="ck-panel">
            <p className="ck-label">The catch <em>tap a round for the deep answers</em></p>
            <ol className="ck-catchlist">
              {today.prompts.map((p, i) => {
                const r = results[i];
                const rv = reveal?.prompts.find((x) => x.id === p.id);
                const deep = rv?.best.filter((b) => b.label !== r?.label) ?? [];
                return (
                  <li key={p.id} style={{ ["--lv" as string]: TINT[r?.level ?? "Shashi aayi"] }}>
                    <button className="ck-round" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                      <span className="no">{i + 1}</span>
                      <span className="body">
                        <span className="q">{p.prompt}</span>
                        <span className="a">{r?.label ?? "No answer"}</span>
                        <span className="lv">{r?.level ?? "Shashi aayi"}{CATCH[r?.level ?? "Shashi aayi"].fish !== (r?.level ?? "Shashi aayi") ? ` · ${CATCH[r?.level ?? "Shashi aayi"].fish}` : ""}</span>
                      </span>
                      <span className="pts">{r?.points ?? 0}</span>
                      <span className="plus">{open === i ? "−" : "+"}</span>
                    </button>
                    {open === i && (
                      <div className="ck-deep">
                        {deep.length > 0 ? deep.map((b) => <p key={b.label}><span style={{ color: TINT[b.level as Level] }}>{b.level}</span> {b.label}</p>) : <p>Loading the deep answers…</p>}
                        {rv && rv.common.length > 0 && <p className="common">Most common: {rv.common.join(", ")}</p>}
                        {rv && <p className="common">{rv.count} answers in the net for this one.</p>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="ck-panel ck-logbook">
            <p className="ck-label">Logbook</p>
            {stats && <p>Streak {stats.streak} · Played {stats.played} · Avg {stats.avg} · Best {stats.best}</p>}
            <p className="next">Next dive in {clock ? untilNext(clock) : "…"}</p>
          </div>
          <p className="ck-small dim">Answers come from Wikipedia film data</p>
          <p className="ck-small dim">No list can hold every right answer, so a real one may not be counted.</p>
          <BrandFooter dark />
        </section>
      )}
    </main>
  );
}

const CSS = `
.ck { --night:#071521; --lantern:#FFB547; --ember:#E2603A; --cream:#F3E6C4; --mist:#9DB3BA; --kavaru:#7CF5E0; --gold:#F7C948;
  position:fixed; inset:0; top:var(--vvt, 0px); bottom:auto; height:var(--vvh, 100%); max-width:520px; margin:0 auto; color:var(--cream); background:var(--night); overflow:hidden; overflow:clip;
  font-family:var(--font-ck), "Noto Sans Malayalam", system-ui, sans-serif; touch-action:manipulation; user-select:none; -webkit-tap-highlight-color:transparent; }
.ck input { user-select:text; }
.ck button { font:inherit; cursor:pointer; }
.ck button:focus-visible, .ck input:focus-visible { outline:3px solid var(--lantern); outline-offset:3px; }
.ck-world { position:absolute; inset:0 0 auto 0; will-change:transform; }
/* on the start and end screens the sea is scenery: no net, no ruler */
.ck.intro .ck-net, .ck.intro .ck-rope, .ck.end .ck-net, .ck.end .ck-rope, .ck.intro .ckw-tick, .ck.intro .ckw-landmark, .ck.end .ckw-tick, .ck.end .ckw-landmark { opacity:0; }
.ck-net, .ck-rope, .ckw-tick, .ckw-landmark { transition:opacity .6s; }
.ck-dark { position:absolute; inset:0; pointer-events:none; background:radial-gradient(ellipse at 50% 45%, transparent 20%, #000 85%); opacity:0; }
/* the lantern burning down: the edges of the sea close in, and blush red in the last seconds */
.ck-vig { position:absolute; inset:0; z-index:3; pointer-events:none; background:radial-gradient(ellipse at 50% 42%, transparent 40%, rgba(2,6,10,.9)); opacity:calc(var(--dim, 0) * .85); transition:opacity .4s linear; }
.ck-vig::after { content:""; position:absolute; inset:0; opacity:0; box-shadow:inset 0 0 90px 10px rgba(255,92,60,.5); }
.ck.low .ck-vig::after { animation:ck-redbeat 1s ease-out infinite; }
@keyframes ck-redbeat { 0% { opacity:.9; } 60%, 100% { opacity:.15; } }
.ck.ask .ckw-rays { opacity:var(--lamp, 1); transition:opacity .4s linear; }
/* the lantern catching: one warm flash across the sea when the timer starts */
.ck-ignite { position:absolute; inset:0; z-index:3; pointer-events:none; background:radial-gradient(circle at 50% 30%, rgba(255,200,110,.45), rgba(255,181,71,.12) 40%, transparent 70%); animation:ck-ignite 1.1s ease-out both; }
@keyframes ck-ignite { from { opacity:1; } to { opacity:0; } }
.ck-error { position:absolute; inset:40% 24px auto; text-align:center; }

/* the net and its rope */
.ck-rope { position:absolute; left:50%; top:${worldY(0) - NET_HANG - 6}px; width:2px; margin-left:-1px; background:linear-gradient(rgba(216,201,163,.8), rgba(216,201,163,.5)); }
.ck-net { position:absolute; left:50%; top:0; width:124px; height:114px; z-index:2; }
.ck-net > svg { display:block; }
.ck-net-in { position:absolute; inset:0; transform-origin:50% 0; }
.ck-net.sinking .ck-net-in { animation:ck-sway .9s ease-in-out infinite alternate; }
.ck.ask .ck-net-in, .ck.ready .ck-net-in { animation:ck-netbob 3.6s ease-in-out infinite; }
.ck.low .ck-net-in { animation:ck-netbob 1s ease-in-out infinite; }
@keyframes ck-netbob { 0%, 100% { transform:translateY(0) rotate(-1.5deg); } 50% { transform:translateY(7px) rotate(1.5deg); } }
.ck-nibblers { position:absolute; left:50%; top:0; width:0; height:0; pointer-events:none; }
.ck-nibblers i { position:absolute; left:0; color:#8FB1BC; opacity:.55; animation:ck-nibble 8s ease-in-out infinite; }
.ck-nibblers svg { display:block; filter:drop-shadow(0 0 4px rgba(124,245,224,.35)); }
@keyframes ck-nibble {
  0% { transform:translate(-110px, 0) scaleX(1); } 22% { transform:translate(-40px, -8px) scaleX(1); } 44% { transform:translate(84px, 4px) scaleX(1); }
  50% { transform:translate(92px, 0) scaleX(-1); } 72% { transform:translate(30px, 10px) scaleX(-1); } 94% { transform:translate(-104px, -2px) scaleX(-1); } 100% { transform:translate(-110px, 0) scaleX(1); } }
.ck.low .ck-nibblers i { animation-duration:2.2s !important; }
.ck-net.jolt { animation:ck-jolt .35s; }
@keyframes ck-sway { from { transform:rotate(-4deg); } to { transform:rotate(4deg); } }
@keyframes ck-jolt { 25% { margin-left:-6px; } 75% { margin-left:6px; } }
.ck-slot { position:absolute; animation:ck-in .4s cubic-bezier(.2,1.5,.4,1) both; }
@keyframes ck-in { from { transform:scale(0); } }
.ck-catch { position:absolute; left:50%; top:58%; transform:translate(-50%, -50%); filter:drop-shadow(0 0 18px rgba(124,245,224,.5)); animation:ck-swimin 1.05s cubic-bezier(.25,.9,.3,1.1) both; }
.ck-catch svg { display:block; animation:ck-wiggle .3s ease-in-out 3; }
.ck-catch.chappal { animation:ck-dropin .8s cubic-bezier(.3,1.3,.5,1) both; filter:none; }
.ck.gold .ck-catch { filter:drop-shadow(0 0 34px rgba(247,201,72,.95)); }
@keyframes ck-swimin { from { transform:translate(-260%, -40%) rotate(-8deg); opacity:0; } 60% { opacity:1; } to { transform:translate(-50%, -50%); } }
@keyframes ck-wiggle { 50% { transform:rotate(-6deg) scaleX(.96); } }
@keyframes ck-dropin { from { transform:translate(-50%, -320%) rotate(160deg); opacity:0; } to { transform:translate(-50%, -50%) rotate(-10deg); opacity:1; } }

/* the answer rides down on a tag tied to the rope */
.ck-tag { position:absolute; left:50%; bottom:calc(100% - 6px); transform:translateX(-50%) rotate(-3deg); max-width:76vw; padding:6px 12px; border-radius:8px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  background:rgba(6,20,30,.85); border:1.5px solid rgba(255,181,71,.8); color:var(--lantern); font-weight:750; font-size:16px; letter-spacing:.02em;
  box-shadow:0 0 18px rgba(255,181,71,.45), inset 0 0 10px rgba(255,181,71,.15); text-shadow:0 0 10px rgba(255,181,71,.7); animation:ck-tagin .35s ease-out both; }
.ck-tag.miss { border-color:rgba(159,180,189,.5); color:#9FB4BD; box-shadow:none; text-shadow:none; }
@keyframes ck-tagin { from { opacity:0; transform:translateX(-50%) translateY(14px) rotate(-3deg); } }
.ck.diving .ck-tag { animation:ck-tagsway 1.2s ease-in-out infinite alternate; }
@keyframes ck-tagsway { from { transform:translateX(-50%) rotate(-4deg); } to { transform:translateX(-50%) rotate(3deg); } }

/* depth lines for this prompt */
.ck-tier { position:absolute; left:0; right:24px; border-top:1px dashed rgba(255,181,71,.35); transition:border-color .2s; }
.ck-ghost { position:absolute; left:0; top:-18px; width:100%; opacity:.28; pointer-events:none; animation:ck-patrol 18s linear infinite; }
.ck-ghost svg { filter:drop-shadow(0 0 6px rgba(255,255,255,.25)); }
@keyframes ck-patrol { 0% { transform:translateX(-15%) scaleX(1); } 49% { transform:translateX(95%) scaleX(1); } 50% { transform:translateX(95%) scaleX(-1); } 99% { transform:translateX(-15%) scaleX(-1); } 100% { transform:translateX(-15%) scaleX(1); } }
.ck.dive .ck-ghost { opacity:0; transition:opacity .4s; }
.ck-tier span { position:absolute; left:12px; top:-24px; display:flex; align-items:center; gap:6px; font-size:12px; color:rgba(243,230,196,.6); white-space:nowrap; transition:color .2s, transform .2s; }
.ck-tier b { font-family:var(--font-jetbrains-mono), monospace; font-weight:500; color:rgba(255,181,71,.75); }
.ck-tier.hit { border-top:2px solid var(--lantern); }
.ck-tier.hit span { color:var(--cream); transform:scale(1.18); transform-origin:left; text-shadow:0 0 12px rgba(255,181,71,.8); }
.ck-tier.hit { animation:ck-flash .5s ease-out; }
@keyframes ck-flash { from { box-shadow:0 0 24px 6px rgba(255,181,71,.6); } }

/* touch effects */
.ck-fx { position:absolute; inset:0; pointer-events:none; z-index:3; }
.ck-kavaru { position:absolute; }
.ck-kavaru i { position:absolute; width:5px; height:5px; margin:-2.5px; border-radius:50%; background:var(--kavaru); box-shadow:0 0 10px 3px rgba(124,245,224,.7); animation:ck-spark 1.2s ease-out both; }
@keyframes ck-spark { from { transform:rotate(var(--r)) translateX(0); opacity:1; } to { transform:rotate(var(--r)) translateX(var(--k)); opacity:0; } }
.ck-bubble i { position:absolute; width:7px; height:7px; border-radius:50%; border:1.5px solid rgba(220,245,255,.7); animation:ck-up 1.1s ease-out both; }
@keyframes ck-up { from { transform:translate(0, 0) scale(.5); opacity:1; } to { transform:translate(6px, -110px) scale(1.2); opacity:0; } }
.ck-rays { position:absolute; inset:-30%; pointer-events:none; z-index:1; background:repeating-conic-gradient(from 0deg at 50% 45%, rgba(247,201,72,.16) 0 8deg, transparent 8deg 20deg); animation:ck-spin 14s linear infinite, ck-fade .6s ease-out both; mask:radial-gradient(circle at 50% 45%, #000 10%, transparent 60%); }
@keyframes ck-spin { to { transform:rotate(360deg); } }
@keyframes ck-fade { from { opacity:0; } }

/* top bar */
.ck-hud { position:absolute; inset:0 0 auto 0; z-index:5; display:flex; align-items:center; gap:10px; padding:10px 12px; background:linear-gradient(rgba(5,14,22,.85), rgba(5,14,22,0)); }
.ck-gauge { display:flex; flex-direction:column; min-width:64px; padding:4px 10px; border:1px solid rgba(243,230,196,.18); border-radius:10px; background:rgba(5,14,22,.6); }
.ck-gauge.right { align-items:flex-end; margin-right:42px; }
.ck-gauge small { font-size:10px; letter-spacing:.14em; text-transform:uppercase; color:var(--mist); }
.ck-gauge span { font-family:var(--font-jetbrains-mono), monospace; font-size:13px; color:var(--mist); white-space:nowrap; }
.ck-gauge b { font-size:20px; font-weight:500; color:var(--kavaru); }
.ck-gauge.right b { color:var(--lantern); }
.ck-pips { flex:1; list-style:none; display:flex; justify-content:center; gap:5px; margin:0; padding:0; }
.ck-pips li { width:26px; height:20px; border-radius:6px; display:grid; place-items:center; background:rgba(243,230,196,.06); border:1px solid rgba(243,230,196,.16); }
.ck-pips li.now { border-color:var(--lantern); box-shadow:0 0 10px rgba(255,181,71,.5); animation:ck-blink 1.2s ease-in-out infinite; }
@keyframes ck-blink { 50% { box-shadow:0 0 2px rgba(255,181,71,.2); } }
.ck-mute { position:absolute; top:14px; right:12px; z-index:6; width:36px; height:36px; display:grid; place-items:center; color:var(--cream); background:rgba(5,14,22,.6); border:1px solid rgba(243,230,196,.2); border-radius:10px; }

/* start */
/* The whole screen scrolls (not a box under the sky), so the title lifts away smoothly instead of being sliced at the waterline. */
.ck-intro { position:absolute; inset:0; z-index:4; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; -webkit-overflow-scrolling:touch; padding:0 20px max(22px, env(safe-area-inset-bottom)); display:flex; flex-direction:column; gap:10px; }
.ck-intro::before { content:""; flex:none; height:calc(34% - 6px); }
.ck-title { margin:0; display:flex; font-size:clamp(70px, 21.5vw, 112px); line-height:1; font-weight:800; font-stretch:118%;
  filter:drop-shadow(0 3px 0 #06121C) drop-shadow(0 0 26px rgba(255,181,71,.35)); }
.ck-letter { position:relative; display:inline-block; animation:ck-drop .9s cubic-bezier(.3,1.5,.5,1) both; animation-delay:calc(.25s + var(--i) * .14s); }
.ck-letter > span { display:inline-block; color:transparent; -webkit-background-clip:text; background-clip:text;
  background-image:linear-gradient(105deg, #F3E6C4 0 42%, #FFE8B0 47%, #FFFFFF 50%, #FFE8B0 53%, #F3E6C4 58% 100%); background-size:320% 100%; background-position:100% 0;
  animation:ck-float 3.8s ease-in-out infinite, ck-sheen 5.5s ease-in-out infinite; animation-delay:calc(var(--i) * -.7s), calc(1.6s + var(--i) * .12s); }
.ck-letter::after { content:""; position:absolute; left:10%; right:10%; bottom:2px; height:14px; border:2px solid rgba(220,235,240,.7); border-radius:50%; opacity:0;
  animation:ck-ring .9s ease-out both; animation-delay:calc(.55s + var(--i) * .14s); }
@keyframes ck-drop { from { opacity:0; transform:translateY(-150px) rotate(-10deg); } 55% { opacity:1; } }
@keyframes ck-float { 0%, 100% { transform:translateY(0) rotate(-1.2deg); } 50% { transform:translateY(5px) rotate(1.2deg); } }
@keyframes ck-sheen { 0% { background-position:100% 0; } 40%, 100% { background-position:0 0; } }
@keyframes ck-ring { from { opacity:.9; transform:scale(.2); } to { opacity:0; transform:scale(1.5); } }
.ck-sub { margin:0; font-size:12px; letter-spacing:.14em; text-transform:uppercase; color:#C9D7D3; font-weight:600; animation:ck-rise .6s .7s ease-out both; }
.ck-lede { margin:0; font-size:16px; line-height:1.45; color:#E8DDC0; max-width:36ch; animation:ck-rise .6s .82s ease-out both; }

.ck-board { padding:10px 10px 10px; border-radius:10px; background:linear-gradient(rgba(8,22,32,.72), rgba(5,14,22,.82)); border:1px solid rgba(243,230,196,.16);
  box-shadow:inset 0 1px 0 rgba(243,230,196,.08); animation:ck-rise .6s .95s ease-out both; }
.ck-board-head { display:flex; justify-content:space-between; margin:0 4px 6px; font-family:var(--font-jetbrains-mono), monospace; font-size:10px; letter-spacing:.16em; text-transform:uppercase; color:var(--mist); }
.ck-board-head span:last-child { color:#5F7780; }
.ck-legend { list-style:none; display:grid; grid-template-columns:repeat(5, 1fr); gap:4px; padding:0; margin:0; }
.ck-rate { width:100%; display:flex; flex-direction:column; align-items:center; gap:1px; padding:6px 0 7px; border-radius:8px; border:1px solid transparent; background:none; color:inherit; transition:background .2s, border-color .2s, transform .1s; }
.ck-rate:active { transform:scale(.94); }
.ck-rate.on { background:rgba(243,230,196,.07); border-color:rgba(243,230,196,.18); }
.ck-rate.gold { background:radial-gradient(circle at 50% 35%, rgba(247,201,72,.18), transparent 70%); }
.ck-rate-fish { display:block; animation:ck-idle 3.2s ease-in-out infinite; }
.ck-rate.gold .ck-rate-fish { filter:drop-shadow(0 0 8px rgba(247,201,72,.7)); animation:ck-idle 3.2s ease-in-out infinite, ck-glint 2.4s ease-in-out infinite; }
@keyframes ck-idle { 0%, 100% { transform:translate(-2px, 0) rotate(-3deg); } 50% { transform:translate(2px, -3px) rotate(3deg); } }
@keyframes ck-glint { 50% { filter:drop-shadow(0 0 14px rgba(247,201,72,1)); } }
.ck-rate b { font-family:var(--font-jetbrains-mono), monospace; font-size:13px; color:var(--lantern); }
.ck-rate-name { font-size:11px; line-height:1.1; color:#C9D7D3; text-align:center; }
.ck-board-say { margin:8px 4px 0; min-height:18px; font-size:13px; color:#AFC4C0; text-align:center; }

.ck-cta { position:relative; overflow:hidden; width:100%; display:flex; justify-content:center; align-items:center; gap:10px; background:var(--lantern); color:#1A1207; border:0; border-radius:16px; padding:16px 18px;
  font-size:20px; font-weight:800; font-stretch:112%; box-shadow:0 6px 0 #A8661A, 0 0 30px rgba(255,181,71,.3); transition:transform .08s, box-shadow .08s;
  animation:ck-rise .6s 1.08s ease-out both, ck-breathe 2.8s 1.7s ease-in-out infinite; }
.ck-cta::after { content:""; position:absolute; top:0; bottom:0; left:-40%; width:30%; background:linear-gradient(100deg, transparent, rgba(255,255,255,.55), transparent); transform:skewX(-18deg); animation:ck-glide 3.6s 2s ease-in-out infinite; }
@keyframes ck-glide { 0% { left:-40%; } 35%, 100% { left:130%; } }
@keyframes ck-breathe { 50% { box-shadow:0 6px 0 #A8661A, 0 0 46px rgba(255,181,71,.55); } }
.ck-cta-arrow { display:inline-block; animation:ck-bob 1.4s ease-in-out infinite; }
@keyframes ck-bob { 50% { transform:translateY(4px); } }
.ck-cta:active { transform:translateY(4px); box-shadow:0 2px 0 #A8661A; }
.ck-cta:disabled { opacity:.5; animation:none; }
.ck-small { margin:0; font-size:13px; color:#AFC4C0; text-align:center; animation:ck-rise .6s 1.2s ease-out both; }
.ck-small.dim { font-size:11px; color:#6F858D; }
.ck-days { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:6px; margin:2px 0 0; animation:ck-rise .6s 1.3s ease-out both; }
.ck-days span { width:100%; text-align:center; font-family:var(--font-jetbrains-mono), monospace; font-size:10px; letter-spacing:.16em; text-transform:uppercase; color:#6F858D; }
.ck-days a { min-width:36px; height:36px; display:grid; place-items:center; border-radius:999px; border:1px solid rgba(243,230,196,.2); color:#C9D7D3; font-weight:700; font-size:14px; text-decoration:none; background:rgba(5,14,22,.55); }
.ck-days a.on { background:var(--gold); color:#1B1434; border-color:transparent; }
.ck-days a:focus-visible { outline:2px solid var(--cream); outline-offset:2px; }
.ck-tapdot { display:inline-block; width:7px; height:7px; margin-right:8px; border-radius:50%; background:var(--kavaru); box-shadow:0 0 0 0 rgba(124,245,224,.6); vertical-align:1px; animation:ck-ping 1.8s ease-out infinite; }
@keyframes ck-ping { to { box-shadow:0 0 0 9px rgba(124,245,224,0); } }

/* the prompt card */
.ck-card { position:absolute; left:14px; right:14px; top:64px; z-index:4; padding:16px 18px 14px; border-radius:14px;
  background:linear-gradient(rgba(10,26,38,.94), rgba(6,18,28,.94)); border:1px solid rgba(255,181,71,.35); box-shadow:0 10px 30px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,181,71,.2);
  transform-origin:50% -60px; animation:ck-hang .9s cubic-bezier(.3,1.4,.5,1) both, ck-swing 6s .9s ease-in-out infinite; transition:padding .3s; }
@keyframes ck-swing { 0%, 100% { transform:rotate(0); } 25% { transform:rotate(.8deg); } 75% { transform:rotate(-.8deg); } }
.ck.low .ck-card { animation:ck-hang .9s cubic-bezier(.3,1.4,.5,1) both, ck-swing 1s ease-in-out infinite; border-color:rgba(255,92,60,.55); }
/* lantern light from above, dimming as the time runs down */
.ck-card > * { position:relative; }
.ck-card > p:first-child::before { content:""; position:absolute; left:-18px; right:-18px; top:-16px; height:90px; z-index:-1; border-radius:14px 14px 0 0; pointer-events:none;
  background:radial-gradient(ellipse at 50% 0, rgba(255,181,71,.16), transparent 70%); opacity:var(--lamp, 1); transition:opacity .4s linear; }
.ck-card::before, .ck-card::after { content:""; position:absolute; top:-64px; width:2px; height:64px; background:rgba(216,201,163,.45); }
.ck-card::before { left:28px; } .ck-card::after { right:28px; }
@keyframes ck-hang { from { transform:translateY(-140%) rotate(-6deg); } 60% { transform:translateY(0) rotate(2deg); } to { transform:none; } }
.ck-eyebrow { margin:0; font-size:12px; letter-spacing:.1em; text-transform:uppercase; color:var(--lantern); font-weight:600; }
.ck-prompt { margin:6px 0 0; font-size:clamp(25px, 7.6vw, 34px); line-height:1.12; font-weight:750; font-stretch:108%; }
.ck-word { display:inline-block; animation:ck-ink .55s ease-out both; animation-delay:calc(.45s + var(--w) * .08s); }
@keyframes ck-ink { from { opacity:0; filter:blur(6px); transform:translateY(8px); } }
.ck-eg { margin:8px 0 0; font-size:14px; line-height:1.35; color:#D9E3DC; }
.ck-hint { margin:8px 0 0; font-family:var(--font-jetbrains-mono), monospace; font-size:11px; color:var(--mist); letter-spacing:.06em; }
@media (max-height:560px) { .ck-card { top:58px; padding:10px 14px; } .ck-prompt { font-size:21px; } .ck-hint { display:none; } .ck-eg { font-size:12.5px; margin-top:5px; } }
.ck.short .ck-card { top:70px; padding:10px 14px; } .ck.short .ck-prompt { font-size:21px; } .ck.short .ck-hint { display:none; } .ck.short .ck-eg { font-size:12.5px; margin-top:5px; }

/* countdown */
.ck-count { position:absolute; left:50%; bottom:calc(28px + env(safe-area-inset-bottom)); transform:translateX(-50%); z-index:4; display:flex; align-items:center; gap:12px; padding:10px 18px; border-radius:999px; background:rgba(5,14,22,.8); border:1px solid rgba(243,230,196,.2); white-space:nowrap; font-size:14px; color:var(--mist); }
.ck-count b { font-family:var(--font-jetbrains-mono), monospace; font-size:26px; color:var(--lantern); animation:ck-tickin .5s cubic-bezier(.2,1.6,.4,1) both; }
@keyframes ck-tickin { from { transform:scale(2); opacity:0; } }

/* the answer box */
.ck-dock { position:absolute; left:0; right:0; bottom:0; z-index:4; padding:8px 12px calc(10px + env(safe-area-inset-bottom)); background:linear-gradient(rgba(5,14,22,0), rgba(5,14,22,.9) 40%); }
.ck-pill { min-height:0; margin-bottom:8px; }
.ck-pill > p { margin:0; padding:10px 14px; border-radius:12px; background:rgba(5,14,22,.9); border:1px solid rgba(226,96,58,.5); font-size:15px; color:#F0DCC8; animation:ck-pop .3s cubic-bezier(.2,1.5,.4,1) both; }
@keyframes ck-pop { from { transform:translateY(10px) scale(.95); opacity:0; } }
.ck-dym { display:block; width:100%; text-align:left; padding:10px 14px; border-radius:12px; background:rgba(8,30,40,.95); border:1px solid rgba(124,245,224,.6); color:var(--cream); box-shadow:0 0 22px rgba(124,245,224,.18); animation:ck-pop .3s cubic-bezier(.2,1.5,.4,1) both; }
.ck-dym .was { color:var(--mist); text-decoration:line-through; text-decoration-color:rgba(226,96,58,.7); }
.ck-dym .arrow { color:var(--kavaru); }
.ck-dym .now { font-weight:750; font-size:18px; color:var(--kavaru); }
.ck-dym small { display:block; margin-top:3px; font-size:12px; color:var(--mist); }
.ck-dym.many small { margin:0 0 8px; }
.ck-chips { display:flex; flex-wrap:wrap; gap:8px; }
.ck-chips button { background:rgba(124,245,224,.1); color:var(--cream); border:1px solid rgba(124,245,224,.5); border-radius:999px; padding:8px 13px; font-size:15px; }
.ck-form { display:flex; gap:8px; align-items:center; }
.ck-dial { position:relative; flex:none; width:52px; height:52px; display:grid; place-items:center; }
.ck-dial svg { position:absolute; inset:0; transform:rotate(-90deg); }
.ck-dial circle { fill:rgba(5,14,22,.85); stroke-width:4; }
.ck-dial .track { stroke:rgba(243,230,196,.12); }
.ck-dial .fill { fill:none; stroke:var(--lantern); stroke-dasharray:132; stroke-linecap:round; transition:stroke-dashoffset .1s linear; filter:drop-shadow(0 0 4px rgba(255,181,71,.8)); }
.ck-dial b { position:relative; font-family:var(--font-jetbrains-mono), monospace; font-size:18px; font-weight:500; color:var(--cream); }
.ck-dial.low .fill { stroke:var(--ember); }
.ck-dial.low b { color:var(--ember); animation:ck-beat 1s ease-out infinite; }
@keyframes ck-beat { 0% { transform:scale(1.35); } 40% { transform:scale(1); } }
.ck-form input { flex:1; min-width:0; height:52px; font:inherit; font-size:19px; padding:0 14px; border-radius:12px; border:2px solid rgba(124,245,224,.35); background:rgba(5,14,22,.92); color:var(--cream); transition:border-color .2s, box-shadow .2s; }
.ck-form input:focus { border-color:var(--kavaru); box-shadow:0 0 18px rgba(124,245,224,.2); outline:none; }
.ck-form input::placeholder { color:#5F7780; }
.ck-form input.suggested { border-color:var(--kavaru); color:var(--kavaru); }
.ck-form input.shake { animation:ck-shake .35s; border-color:var(--ember); }
@keyframes ck-shake { 20%,60% { transform:translateX(-7px); } 40%,80% { transform:translateX(7px); } }
.ck-form button { height:52px; flex:none; background:var(--ember); color:#fff; border:0; border-radius:12px; padding:0 18px; font-size:17px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; box-shadow:0 4px 0 #8C3418; }
.ck-form button:active { transform:translateY(3px); box-shadow:0 1px 0 #8C3418; }
.ck-form button:disabled { opacity:.45; }
.ck-pass { display:block; margin:8px auto 0; background:none; border:0; color:#A9BDC4; font-size:14px; padding:6px 12px; text-decoration:underline; text-underline-offset:3px; }

/* result: everything centred over the open sea, in the colour of the level caught */
.ck-res { position:absolute; inset:0; z-index:4; pointer-events:none; }
.ck-res-text { position:absolute; left:0; right:0; top:calc(40% + 128px); padding:0 24px; text-align:center; display:flex; flex-direction:column; align-items:center; gap:6px; }
.ck-res-text::before { content:""; position:absolute; inset:-30px -10px; z-index:-1; background:radial-gradient(ellipse at center, rgba(3,10,16,.82), rgba(3,10,16,0) 70%); }
.ck-res-text > * { margin:0; animation:ck-rise .5s ease-out both; }
.ck-res-text > :nth-child(2) { animation-delay:.08s; } .ck-res-text > :nth-child(3) { animation-delay:.2s; } .ck-res-text > :nth-child(4) { animation-delay:.32s; } .ck-res-text > :nth-child(5) { animation-delay:.44s; }
.ck-fishname { font-family:var(--font-jetbrains-mono), monospace; font-size:11px; letter-spacing:.16em; text-transform:uppercase; color:#8FA6AE; }
@keyframes ck-rise { from { opacity:0; transform:translateY(10px); } }
.ck-lvl { font-size:clamp(30px, 9.5vw, 42px); font-weight:800; font-stretch:125%; letter-spacing:.14em; text-transform:uppercase; line-height:1.05; color:var(--lv); text-shadow:0 0 24px var(--lv); }
.ck-lvl.long { font-size:clamp(24px, 7.4vw, 34px); letter-spacing:.08em; white-space:nowrap; }
.ck-what { font-size:19px; font-weight:700; color:var(--cream); }
.ck-gain { font-family:var(--font-jetbrains-mono), monospace; font-size:14px; color:var(--mist); }
.ck-gain b { color:var(--lv); font-weight:600; font-size:17px; }
.ck-also { margin:2px 0 0; max-width:34ch; font-size:13px; line-height:1.4; color:#C9D7D3; }
.ck-streak { margin:2px 0 0; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.08em; color:var(--kavaru); }
.ck-how { width:100%; max-width:36ch; font-size:14px; color:#D9E3DC; animation:ck-rise .6s .9s ease-out both; }
.ck-how summary { cursor:pointer; color:var(--lantern); font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.12em; text-transform:uppercase; padding:6px 0; }
.ck-how ol { margin:4px 0 6px; padding-left:20px; display:flex; flex-direction:column; gap:6px; line-height:1.4; }
.ck-line { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.03em; color:#8FA6AE; max-width:32ch; }
.ck-go { position:absolute; left:50%; bottom:calc(28px + env(safe-area-inset-bottom)); transform:translateX(-50%); pointer-events:auto; min-width:220px; padding:16px 26px;
  background:rgba(5,14,22,.85); color:var(--cream); border:2px solid var(--lv); border-radius:4px; box-shadow:0 0 0 4px rgba(5,14,22,.85), 0 0 22px color-mix(in srgb, var(--lv) 45%, transparent);
  font-size:17px; font-weight:800; letter-spacing:.16em; text-transform:uppercase; animation:ck-rise .5s .5s ease-out both; }
.ck-go:active { transform:translateX(-50%) translateY(2px); }
.ck .ck-go:focus-visible { outline:none; box-shadow:0 0 0 4px rgba(5,14,22,.85), 0 0 30px var(--lv); }
.ck.landed .ck-tiers, .ck.landed .ckw-landmark { opacity:.3; transition:opacity .5s; }

/* end */
.ck-end { position:absolute; inset:0; z-index:4; overflow:auto; padding:14px 16px 40px; display:flex; flex-direction:column; gap:14px; user-select:text;
  background:linear-gradient(rgba(5,14,22,.55), rgba(5,14,22,.78) 30%, rgba(5,14,22,.92)); }
.ck-end-top { display:flex; justify-content:space-between; align-items:center; padding-right:46px; font-family:var(--font-jetbrains-mono), monospace; font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:var(--mist); }
.ck-brand { font-size:22px; font-weight:800; letter-spacing:0; text-transform:none; color:var(--cream); }
.ck-end-hero { display:flex; justify-content:space-between; align-items:center; animation:ck-rise .6s ease-out both; }
.ck-big { margin:0; font-family:var(--font-jetbrains-mono), monospace; font-size:76px; font-weight:500; line-height:1; color:var(--cream); text-shadow:0 0 24px rgba(243,230,196,.25); }
.ck-sunk { margin:4px 0 0; font-family:var(--font-jetbrains-mono), monospace; font-size:14px; color:var(--kavaru); }
.ck-haul { position:relative; width:124px; height:114px; flex:none; filter:drop-shadow(0 0 18px rgba(124,245,224,.25)); animation:ck-haulin 1s cubic-bezier(.3,1.4,.5,1) both; }
@keyframes ck-haulin { from { transform:translateY(60px); opacity:0; } }
.ck-band-now { margin:-4px 0 0; font-size:15px; color:var(--lantern); letter-spacing:.02em; }
.ck-band-now span { font-size:20px; font-weight:800; }
.ck-panel { padding:14px; border:1px solid rgba(243,230,196,.14); border-radius:6px; background:rgba(5,14,22,.6); animation:ck-rise .6s ease-out both; }
.ck-label { margin:0 0 12px; font-family:var(--font-jetbrains-mono), monospace; font-size:11px; letter-spacing:.16em; text-transform:uppercase; color:var(--mist); }
.ck-label em { font-style:normal; color:#5F7780; margin-left:8px; letter-spacing:.08em; }

.ck-log-chart { position:relative; height:190px; display:grid; grid-template-columns:44px repeat(5, 1fr); padding-bottom:22px; background:repeating-linear-gradient(to bottom, rgba(243,230,196,.07) 0 1px, transparent 1px 42px); }
.ck-axis { position:relative; height:168px; }
.ck-axis span { position:absolute; left:0; font-family:var(--font-jetbrains-mono), monospace; font-size:10px; color:#5F7780; transform:translateY(-50%); }
.ck-axis span:nth-child(1) { top:0; } .ck-axis span:nth-child(2) { top:50%; } .ck-axis span:nth-child(3) { top:100%; }
.ck-col { position:relative; height:168px; }
.ck-stick { position:absolute; left:50%; top:0; width:2px; margin-left:-1px; background:linear-gradient(rgba(255,255,255,.15), var(--lv)); transform-origin:top; animation:ck-grow .7s ease-out both; box-shadow:0 0 8px var(--lv); }
@keyframes ck-grow { from { transform:scaleY(0); } }
.ck-col-fish { position:absolute; left:50%; transform:translate(-50%, -50%); filter:drop-shadow(0 0 6px var(--lv)); animation:ck-fadein .4s ease-out both; }
@keyframes ck-fadein { from { opacity:0; } }
.ck-col-no { position:absolute; bottom:-20px; left:0; right:0; text-align:center; font-family:var(--font-jetbrains-mono), monospace; font-size:11px; color:#5F7780; }

.ck-bands { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:10px; }
.ck-bands li { display:grid; grid-template-columns:62px 1fr; gap:10px; align-items:baseline; color:#6F858D; font-size:14px; line-height:1.35; }
.ck-bands .range { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; }
.ck-bands b { font-size:15px; }
.ck-bands li.mine { color:var(--cream); }
.ck-bands li.mine .range, .ck-bands li.mine b { color:var(--lantern); }

.ck-endbtns { display:flex; flex-direction:column; gap:10px; animation:ck-rise .6s .2s ease-out both; }
.ck-btn { width:100%; padding:16px; border-radius:4px; font-size:16px; font-weight:800; letter-spacing:.16em; text-transform:uppercase; border:2px solid; box-shadow:0 0 0 3px rgba(5,14,22,.8); }
.ck-btn.hot { background:var(--lantern); border-color:var(--lantern); color:#1A1207; }
a.ck-btn { display:block; text-align:center; text-decoration:none; box-sizing:border-box; }
.ck-btn.cool { background:rgba(124,245,224,.12); border-color:var(--kavaru); color:var(--kavaru); }

.ck-catchlist { list-style:none; margin:0; padding:0; }
.ck-catchlist li { border-top:1px solid rgba(243,230,196,.1); }
.ck-round { width:100%; display:grid; grid-template-columns:22px 1fr auto 18px; gap:10px; align-items:center; padding:12px 0; background:none; border:0; color:inherit; text-align:left; }
.ck-round .no { font-family:var(--font-jetbrains-mono), monospace; font-size:12px; color:var(--lv); }
.ck-round .body { display:flex; flex-direction:column; gap:2px; min-width:0; }
.ck-round .q { font-family:var(--font-jetbrains-mono), monospace; font-size:10px; letter-spacing:.08em; text-transform:uppercase; color:#6F858D; }
.ck-round .a { font-size:17px; font-weight:750; color:var(--cream); }
.ck-round .lv { font-size:12px; color:var(--lv); }
.ck-round .pts { font-family:var(--font-jetbrains-mono), monospace; font-size:15px; color:var(--lv); }
.ck-round .plus { font-family:var(--font-jetbrains-mono), monospace; color:var(--mist); }
.ck-deep { padding:0 0 12px 32px; font-size:14px; color:#C9D7D3; }
.ck-deep p { margin:0 0 4px; }
.ck-deep span { font-family:var(--font-jetbrains-mono), monospace; font-size:11px; text-transform:uppercase; letter-spacing:.06em; margin-right:6px; }
.ck-deep .common { color:#6F858D; font-size:12px; }
.ck-logbook p { margin:0; font-family:var(--font-jetbrains-mono), monospace; font-size:12px; letter-spacing:.06em; color:#C9D7D3; }
.ck-logbook .next { margin-top:6px; color:var(--kavaru); }

@media (prefers-reduced-motion: reduce) {
  .ck *, .ck *::before, .ck *::after { animation-duration:.01ms !important; animation-iteration-count:1 !important; transition:none !important; }
}
`;
