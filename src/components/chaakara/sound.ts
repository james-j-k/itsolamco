// Small synthesised sounds, so the game needs no audio files. Nothing plays until the player has tapped something
// (browsers require it) and nothing plays when muted.

let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) { muted = m; }
// iPhones keep Web Audio silent while the ring/silent switch is on silent, unless the page says it is playing media.
// navigator.audioSession (Safari 16.4 and later) is how a page says so.
let session = false;
function mediaSession() {
  if (session || typeof navigator === "undefined") return;
  session = true;
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try { if (nav.audioSession) nav.audioSession.type = "playback"; } catch {}
}

export function unlockAudio() {
  if (typeof window === "undefined") return;
  mediaSession();
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  // "suspended" at first, and iPhones also put it to "interrupted" after a call, a lock or a tab switch
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
}

function tone(freq: number, end: number, dur: number, type: OscillatorType, vol: number, at = 0) {
  if (!ctx || muted) return;
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, from: number, to: number, vol: number, at = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf;
  f.type = "bandpass";
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  splash() { noise(0.55, 2400, 300, 0.5); tone(180, 60, 0.3, "sine", 0.15); },
  bubbles(n = 5) { for (let i = 0; i < n; i++) tone(420 + i * 90, 900 + i * 120, 0.08, "sine", 0.06, i * 0.09); },
  thud() { tone(110, 38, 0.35, "sine", 0.6); noise(0.08, 900, 300, 0.25); },
  tick(i = 0) { tone(1200 + i * 40, 1500 + i * 40, 0.04, "square", 0.03); },
  wrong() { tone(330, 300, 0.12, "triangle", 0.18); tone(250, 200, 0.2, "triangle", 0.18, 0.12); },
  golden() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f * 1.01, 0.35, "sine", 0.12, i * 0.08)); },
  timeUp() { tone(220, 110, 0.5, "sawtooth", 0.06); },
  // the net going under: a long falling whoosh
  sink(sec = 2) { noise(sec, 1400, 160, 0.22); tone(140, 50, sec, "sine", 0.08); },
  // passing a depth line on the way down: a wooden tok, higher for the deeper lines
  tok(i = 0) { tone(520 + i * 70, 380 + i * 60, 0.07, "triangle", 0.2); },
  // tapping the sea lights up kavaru: a glassy shimmer
  kavaru() { const b = 900 + Math.random() * 500; [1, 1.5, 2, 2.5].forEach((m, i) => tone(b * m, b * m * 1.02, 0.4, "sine", 0.035, i * 0.05)); },
  // one small bubble per key typed
  blip() { const f = 600 + Math.random() * 500; tone(f, f * 1.8, 0.05, "sine", 0.03); },
  // the last seconds of the lantern
  beat() { tone(90, 60, 0.12, "sine", 0.5); },
  count(go = false) { tone(go ? 880 : 520, go ? 880 : 520, go ? 0.22 : 0.09, "square", 0.04); },
  // pulling the net up at the end
  reel(n = 14) { for (let i = 0; i < n; i++) tone(700 + i * 25, 640 + i * 25, 0.03, "square", 0.025, i * 0.08); },
  // something lands in the net
  plop() { tone(300, 900, 0.09, "sine", 0.18); noise(0.12, 1800, 600, 0.12); },
};

// A low sea hum under the prompt screen: looping filtered noise that slowly swells like waves.
let amb: { src: AudioBufferSourceNode; g: GainNode; lfo: OscillatorNode } | null = null;
export function ambience(on: boolean) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (on && !amb && !muted) {
    const len = Math.floor(ctx.sampleRate * 3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    src.buffer = buf;
    src.loop = true;
    f.type = "lowpass";
    f.frequency.value = 320;
    lfo.frequency.value = 0.13;
    depth.gain.value = 0.025;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 1.5);
    lfo.connect(depth).connect(g.gain);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
    lfo.start(t);
    amb = { src, g, lfo };
  } else if (!on && amb) {
    const { src, g, lfo } = amb;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.8);
    src.stop(t + 0.9);
    lfo.stop(t + 0.9);
    amb = null;
  }
}

export function buzz(ms: number | number[]) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator && !muted) navigator.vibrate(ms);
}
