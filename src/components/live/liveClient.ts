"use client";

import { useEffect, useRef, useState } from "react";

// Two routes to the server. A browser keeps one long-lived connection to a site, and now and then that connection goes
// quiet for many seconds while the internet is perfectly fine: the screen says "no internet" and falls behind the
// others. Requests sent without cookies travel on a second connection of their own. So every request goes down the
// route that last worked, and if no answer comes quickly the same request is also sent down the other one. Whichever
// answers first is used, and that route is preferred from then on. The server ignores a repeated tap or buzz.
//
// The second route used to be "the same address, without cookies". That separates the connections in Chrome and Edge but
// was never shown to in other browsers, which may keep sending both down the one stalled connection. So the second route
// now goes to the site's other web address (itsolamco.vercel.app, which is itsolamco.in's twin): a different name, a
// different certificate and a different server address, so no browser can put the two on one connection.
type Route = 0 | 1; // 0 = the usual connection, 1 = the other web address (or, where there is none, the one without cookies)

const TWIN_HOSTS: Record<string, string> = {
  "itsolamco.in": "itsolamco.vercel.app",
  "itsolamco.vercel.app": "itsolamco.in",
  localhost: "127.0.0.1", // so the same thing can be tried on a laptop
  "127.0.0.1": "localhost",
};

// "https://itsolamco.vercel.app" while this page is on itsolamco.in (and the other way round); null anywhere else.
export function twinOrigin(): string | null {
  if (typeof location === "undefined") return null;
  const twin = TWIN_HOSTS[location.hostname];
  return twin ? `${location.protocol}//${twin}${location.port ? `:${location.port}` : ""}` : null;
}

let preferred: Route = 0;
let preferredSince = 0;
const STICKY_MS = 30_000; // the twin address is only favoured for a while: the usual connection will have recovered by then
function prefer(route: Route) {
  if (route !== preferred) preferredSince = Date.now();
  preferred = route;
}
function firstRoute(): Route {
  return preferred === 1 && Date.now() - preferredSince > STICKY_MS ? 0 : preferred;
}

export type Answer<T = unknown> = { status: number; ok: boolean; data: T; sentTwice: boolean };

export function liveFetch<T = { error?: string; stale?: boolean }>(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string },
  { backupAfter, timeout }: { backupAfter: number; timeout: number }
): Promise<Answer<T>> {
  return new Promise((resolve, reject) => {
    const first: Route = firstRoute();
    const second: Route = first === 0 ? 1 : 0;
    const twin = twinOrigin();
    const controllers: AbortController[] = [];
    let waiting = 0;
    let sentTwice = false;
    let done = false;
    let serverError: Answer<T> | null = null; // not worth stopping for while the other route may still answer properly

    const finish = (settle: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(backupTimer);
      clearTimeout(giveUp);
      controllers.forEach((c) => c.abort());
      settle();
    };
    const noAnswer = () => finish(() => (serverError ? resolve(serverError) : reject(new Error("No answer"))));

    function send(route: Route) {
      const controller = new AbortController();
      controllers.push(controller);
      waiting++;
      fetch(route === 1 && twin ? twin + url : url, { ...init, cache: "no-store", credentials: route === 1 ? "omit" : "same-origin", signal: controller.signal })
        .then(async (res) => {
          const text = await res.text(); // the whole answer, so one that stops half way counts as no answer
          let data = {} as T;
          try {
            data = JSON.parse(text) as T;
          } catch {
            // not JSON (an error page): the status says enough
          }
          waiting--;
          const answer = { status: res.status, ok: res.ok, data, sentTwice };
          if (res.status >= 500) serverError = answer;
          // (a 401 on the second route only means it had no valid pass: wait for the first route instead)
          if (res.status >= 500 || (route === 1 && res.status === 401)) return tryOther();
          prefer(route);
          finish(() => resolve(answer));
        })
        .catch(() => {
          waiting--;
          tryOther();
        });
    }
    function backup() {
      if (done || sentTwice) return;
      sentTwice = true;
      clearTimeout(backupTimer);
      send(second);
    }
    // that attempt got nowhere: try the other route now, or give up if both have been tried
    function tryOther() {
      if (done) return;
      if (!sentTwice) backup();
      else if (waiting === 0) noAnswer();
    }

    const backupTimer = setTimeout(backup, backupAfter);
    const giveUp = setTimeout(() => {
      prefer(second);
      noAnswer();
    }, timeout);
    send(first);
  });
}

// Asks the server for the night's state over and over, but only gets the full picture back when
// something changed (the server answers a repeat of the same version with a tiny "unchanged").
// `offset` is how far the server's clock is from this device's clock, so timers agree everywhere.
// `confirmedAt` is the server time of the latest answer of any kind, including "nothing changed": proof that the
// picture we hold was still the current one at that moment.
export function useLivePoll<T extends { version: number; now: number }>(url: string | null, intervalMs: number | (() => number), headers?: Record<string, string>) {
  const [state, setState] = useState<T | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [offset, setOffset] = useState(0);
  const [confirmedAt, setConfirmedAt] = useState(0);
  const [failures, setFailures] = useState(0); // answers in a row that didn't come (or came back as a server error)
  const [nonce, setNonce] = useState(0);
  const versionRef = useRef<number | null>(null);
  const missedRef = useRef(0); // answers missed in a row
  const headersRef = useRef<Record<string, string> | undefined>(headers);
  const intervalRef = useRef(intervalMs); // read on every round (a number, or a function that says the pace right now), so the pace can change without starting over

  useEffect(() => {
    headersRef.current = headers;
    intervalRef.current = intervalMs;
  });

  useEffect(() => {
    if (!url) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    versionRef.current = null;

    async function run() {
      inFlight = true;
      try {
        const known = versionRef.current;
        const sep = url!.includes("?") ? "&" : "?";
        // A request that never answers must not freeze the screen: the other route is tried within a second.
        const res = await liveFetch<{ error?: string; now?: number; state?: T }>(known === null ? url! : `${url}${sep}v=${known}`, { headers: headersRef.current }, { backupAfter: 500, timeout: 5000 });
        const data = res.data;
        if (stopped) return;
        if (!res.ok) {
          // a "no" from the server means we reached it; a 5xx counts as a missed answer
          missedRef.current = res.status >= 500 ? missedRef.current + 1 : 0;
          setFailures(missedRef.current);
          if (res.status < 500 || missedRef.current >= 2) setError({ status: res.status, message: data.error ?? "Connection problem" });
        } else {
          missedRef.current = 0;
          setError(null);
          setFailures(0);
          const serverNow: number | undefined = data.state?.now ?? data.now;
          if (typeof serverNow === "number") {
            const next = serverNow - Date.now();
            setOffset((cur) => (Math.abs(cur - next) > 150 ? next : cur));
            setConfirmedAt(serverNow);
          }
          if (data.state) {
            versionRef.current = data.state.version;
            setState(data.state);
          }
        }
      } catch {
        if (!stopped) {
          // One missed answer (both routes silent for several seconds) only turns the small dot amber. The red banner waits for
          // a second one in a row, so a short dip in the network does not flash an alarm at the room.
          missedRef.current += 1;
          setFailures(missedRef.current);
          if (missedRef.current >= 2) setError({ status: 0, message: "Connection lost. Trying again..." });
        }
      }
      inFlight = false;
      if (!stopped) timer = setTimeout(run, typeof intervalRef.current === "function" ? intervalRef.current() : intervalRef.current);
    }
    run();
    // Phones throttle timers when the screen is off or the tab is in the background. Catch up the moment it is back.
    const wake = () => {
      if (document.visibilityState === "visible" && !stopped && !inFlight) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(run, 0);
      }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [url, nonce]);

  // Ask again right now (after you press a button), instead of waiting for the next poll.
  const poke = () => setNonce((n) => n + 1);
  return { state, error, offset, confirmedAt, failures, poke };
}

// How good this device's connection is right now: "offline" after two missed answers in a row, "slow" after one missed
// answer or when the quickest ping to the server took close to a second.
export type ConnState = "good" | "slow" | "offline";
export function connectionOf(failures: number, rtt: number | null): ConnState {
  if (failures >= 2) return "offline";
  if (failures === 1 || (rtt !== null && rtt > 900)) return "slow";
  return "good";
}

// Once a team has buzzed the order stays open for a moment (the server's `lockUntil`). It is final when that moment has
// passed AND the picture we hold was confirmed current after it. Until then nobody is shown as "answering".
export function useOrderFinal(lockUntil: number | null, confirmedAt: number, offset: number): boolean {
  const reached = useReached(lockUntil, offset);
  return lockUntil === null || (reached && confirmedAt >= lockUntil);
}

// How far this device's clock is from the server's (server minus device, in ms). It asks the server for its time a few
// times and trusts the answer that came back fastest: a quick round trip leaves the least room for the two directions
// to have taken different times. It checks again every 20 seconds, and the moment the phone wakes or comes back online.
// Until the first answer comes in, `ready` is false and callers should use the poll's rougher offset.
export function useClockSync(): { offset: number; ready: boolean; rtt: number | null } {
  const [sync, setSync] = useState<{ offset: number; ready: boolean; rtt: number | null }>({ offset: 0, ready: false, rtt: null });
  useEffect(() => {
    let stopped = false;
    let running = false;
    const samples: { rtt: number; offset: number; at: number }[] = [];
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let turn = 0;

    async function sample() {
      const t0 = Date.now();
      try {
        // both routes take turns, which also keeps the second connection open and ready
        const viaTwin = turn++ % 2 === 1;
        const origin = viaTwin ? (twinOrigin() ?? "") : "";
        const res = await fetch(`${origin}/api/live/time`, { cache: "no-store", credentials: viaTwin ? "omit" : "same-origin", signal: AbortSignal.timeout(2000) });
        const data = (await res.json()) as { now?: number };
        const t1 = Date.now();
        if (typeof data.now !== "number") return;
        const rtt = t1 - t0;
        samples.push({ rtt, offset: data.now - (t0 + rtt / 2), at: t1 });
      } catch {
        // a lost ping is fine, the next one will do
      }
    }

    async function burst(count: number, gap: number) {
      if (running) return;
      running = true;
      for (let i = 0; i < count && !stopped; i++) {
        await sample();
        if (i < count - 1) await pause(gap);
      }
      running = false;
      if (stopped) return;
      const cutoff = Date.now() - 90_000;
      while (samples.length > 0 && samples[0].at < cutoff) samples.shift();
      if (samples.length > 12) samples.splice(0, samples.length - 12);
      if (samples.length === 0) return;
      const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
      // Small differences are noise: keep the old offset so timers don't restart for nothing.
      setSync((cur) => {
        const sameOffset = cur.ready && Math.abs(cur.offset - best.offset) < 8;
        if (sameOffset && Math.abs((cur.rtt ?? 0) - best.rtt) < 100) return cur;
        return { offset: sameOffset ? cur.offset : best.offset, ready: true, rtt: best.rtt };
      });
    }

    void burst(6, 180);
    const every = setInterval(() => void burst(3, 250), 20_000);
    const wake = () => {
      if (document.visibilityState === "visible") void burst(4, 200);
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      clearInterval(every);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, []);
  return sync;
}

// True once the server's clock has reached `target` (always true for null). It flips at that exact moment, not at the next
// tick of a clock, so a question opens on every screen and phone at the same instant.
export function useReached(target: number | null, offset: number): boolean {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (target === null) return;
    const wait = target - (Date.now() + offset);
    if (wait <= 0) return;
    const t = setTimeout(() => setTick((n) => n + 1), wait + 3);
    return () => clearTimeout(t);
  }, [target, offset]);
  // Reading the clock while drawing is the point here: the timer above forces a redraw at the moment it matters.
  // eslint-disable-next-line react-hooks/purity
  return target === null || Date.now() + offset >= target;
}

// Keeps the screen awake while the page is open. A phone that locks itself in the middle of a quiz stops asking the server
// for anything, which is exactly what "connection lost" is. The browser lets go of the lock whenever the page is hidden,
// so it is asked for again each time the page comes back. Browsers without this feature simply carry on as before.
type WakeSentinel = { released?: boolean; release: () => Promise<void> };
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeSentinel | null = null;
    let stopped = false;
    async function grab() {
      try {
        const wl = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeSentinel> } }).wakeLock;
        if (!wl || document.visibilityState !== "visible" || (lock && !lock.released)) return;
        const got = await wl.request("screen");
        if (stopped) {
          void got.release().catch(() => {});
          return;
        }
        lock = got;
      } catch {
        // not allowed right now (low battery, or the page is hidden): try again next time it is shown
      }
    }
    void grab();
    const again = () => void grab();
    document.addEventListener("visibilitychange", again);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", again);
      void lock?.release().catch(() => {});
    };
  }, []);
}

// When a press really happened, as a time on this device's clock. A phone can be busy for a moment before it runs the
// tap handler, so the event's own timestamp is used to look back to the real moment of the touch.
export function pressTime(e: { timeStamp: number }): number {
  const age = performance.now() - e.timeStamp;
  return Date.now() - (age >= 0 && age < 1000 ? age : 0);
}

// A clock that re-renders its component every `ms` milliseconds.
export function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function seconds(ms: number, digits = 2): string {
  return `${(ms / 1000).toFixed(digits)} s`;
}

export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
