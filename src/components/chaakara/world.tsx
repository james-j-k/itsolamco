// The one scene the whole game happens in: the night sky over Kochi, the sea, and the seabed 500 m down.
// It never changes during a game; the camera moves over it (see ChaakaraGame). Positions are in pixels from the
// top of the sky: a depth of m metres is at worldY(m).

import { memo, type PointerEvent } from "react";
import { CheenaVala, Vallam } from "./catch";

export const SKY = 440; // height of the sky, so the sea surface is at y = SKY
export const PX = 1.2; // pixels per metre of depth
export const M_PER_POINT = 10; // every point sinks the net 10 metres
export const NET_HANG = 46; // the net's mouth hangs this far under the surface at 0 m
export const BOTTOM_M = 5200; // the seabed
export const worldY = (m: number) => SKY + NET_HANG + m * PX;
const HEIGHT = worldY(BOTTOM_M) + 160;

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// Real things at real depths, so the dive feels like going somewhere.
const LANDMARKS: { m: number; text: string }[] = [
  { m: 10, text: "pressure: 2x the surface" },
  { m: 40, text: "leisure scuba limit" },
  { m: 100, text: "pressure: 11x the surface" },
  { m: 200, text: "the twilight zone begins" },
  { m: 400, text: "animals here make their own light" },
  { m: 1000, text: "the midnight zone: no sunlight at all" },
  { m: 2000, text: "the water is about 4°C" },
  { m: 2734, text: "the Arabian Sea's average depth" },
  { m: 3800, text: "the Titanic rests at this depth" },
  { m: 4000, text: "the abyss begins" },
  { m: 4652, text: "the Arabian Sea's deepest point" },
  { m: 5000, text: "pressure: 500x the surface" },
];

// Fish that swim across the scene: small shoals near the top, lone big ones further down.
const SWIMMERS = (() => {
  const r = rand(11);
  return Array.from({ length: 18 }, (_, i) => {
    const m = i < 6 ? 15 + i * 45 + r() * 20 : 320 + (i - 6) * 400 + r() * 150;
    return { m, size: m < 250 ? 14 : 22 + r() * 34, shoal: m < 250 ? 5 : 1, left: r() > 0.5, dur: 14 + r() * 16, delay: -r() * 20 };
  });
})();

const SPECKS = (() => {
  const r = rand(29);
  return Array.from({ length: 240 }, () => ({ x: r() * 100, y: SKY + 20 + r() * (HEIGHT - SKY - 40), s: 1.4 + r() * 2.8, d: r() * 5, t: 2.5 + r() * 3.5 }));
})();

const STARS = (() => {
  const r = rand(5);
  return Array.from({ length: 30 }, () => ({ x: r() * 100, y: 20 + r() * (SKY - 160), s: 1 + r() * 1.6, d: r() * 4 }));
})();

function Silhouette({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 40 20" width={size} height={size / 2} aria-hidden="true">
      <path d="M 38 10 C 32 2, 16 2, 8 10 C 16 18, 32 18, 38 10 Z M 9 10 L 1 3 L 3 10 L 1 17 Z" fill="currentColor" />
    </svg>
  );
}

// Two coconut palms leaning over the shore on the left.
function Palms() {
  const frond = (x: number, y: number, r: number, k: string) => (
    <g key={k} className="ckw-frond" style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${-r / 40}s` }}>
      {[-150, -115, -80, -45, -10, 25].map((a) => (
        <path key={a} d={`M ${x} ${y} q ${Math.cos(((a + r) * Math.PI) / 180) * 30} ${Math.sin(((a + r) * Math.PI) / 180) * 30 - 10} ${Math.cos(((a + r) * Math.PI) / 180) * 52} ${Math.sin(((a + r) * Math.PI) / 180) * 52 + 14}`} />
      ))}
    </g>
  );
  return (
    <svg viewBox="0 0 140 200" width="140" height="200" aria-hidden="true">
      <g stroke="#06121C" fill="none" strokeLinecap="round">
        <path d="M 30 200 Q 34 120 62 60" strokeWidth="6" />
        <path d="M 74 200 Q 70 150 96 104" strokeWidth="5" />
        <g strokeWidth="3.2">{frond(62, 60, 0, "a")}{frond(96, 104, 20, "b")}</g>
      </g>
      <path d="M 0 192 Q 50 180 110 190 L 140 200 L 0 200 Z" fill="#06121C" />
    </svg>
  );
}

// A fish that is tapped darts off.
function dart(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget.firstElementChild as HTMLElement | null;
  el?.animate([{ transform: "translateX(0)" }, { transform: "translateX(70px) scale(.9)" }, { transform: "translateX(0)" }], { duration: 700, easing: "cubic-bezier(.2,.8,.3,1)" });
}

export const World = memo(function World() {
  return (
    <div className="ckw" style={{ height: HEIGHT }} aria-hidden="true">
      <div className="ckw-sky" style={{ height: SKY }}>
        <div className="ckw-far">
          {STARS.map((s, i) => <i key={i} className="ckw-star" style={{ left: `${s.x}%`, top: s.y, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />)}
          <i className="ckw-shoot" />
          <i className="ckw-shoot two" />
        </div>
        <div className="ckw-moon" />
        <div className="ckw-palms"><Palms /></div>
        <div className="ckw-vala">
          <CheenaVala width={230} />
          <i className="ckw-ripple" /><i className="ckw-ripple late" />
        </div>
        <div className="ckw-boat"><Vallam /></div>
        <div className="ckw-leap">
          <span className="ckw-leapfish"><Silhouette size={30} /></span>
          <i className="ckw-splash" /><i className="ckw-splash out" />
        </div>
      </div>
      <div className="ckw-sea" style={{ top: SKY, height: HEIGHT - SKY }} />
      <svg className="ckw-waves" style={{ top: SKY - 7 }} viewBox="0 0 400 14" preserveAspectRatio="none">
        <path d="M0 7 Q 25 0 50 7 T 100 7 T 150 7 T 200 7 T 250 7 T 300 7 T 350 7 T 400 7 V 14 H 0 Z" />
      </svg>
      <div className="ckw-shine" style={{ top: SKY + 2 }} />
      <div className="ckw-rays" style={{ top: SKY }}>{[12, 30, 52, 70, 86].map((x, i) => <i key={i} style={{ left: `${x}%`, animationDelay: `${-i * 1.3}s` }} />)}</div>

      {/* the depth ruler down the right edge */}
      {Array.from({ length: BOTTOM_M / 50 + 1 }, (_, i) => (
        <div key={i} className={`ckw-tick${i % 2 === 0 ? " big" : ""}`} style={{ top: worldY(i * 50) }}>{i % 2 === 0 && <span>{i * 50}</span>}</div>
      ))}
      {LANDMARKS.map((l) => (
        <div key={l.m} className="ckw-landmark" style={{ top: worldY(l.m) }}><span>— {l.text} · {l.m} m</span></div>
      ))}

      {SPECKS.map((p, i) => <i key={i} className="ckw-speck" style={{ left: `${p.x}%`, top: p.y, width: p.s, height: p.s, animationDelay: `${p.d}s`, animationDuration: `${p.t}s` }} />)}

      {SWIMMERS.map((f, i) => (
        <div key={i} className={`ckw-swim${f.left ? " left" : ""}`} style={{ top: worldY(f.m), animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }} onPointerDown={dart}>
          <div className="ckw-shoal">
            {Array.from({ length: f.shoal }, (_, j) => (
              <span key={j} style={{ transform: `translate(${(j % 3) * 16}px, ${(j % 2) * 9 - (j > 2 ? 10 : 0)}px)` }}><Silhouette size={f.size} /></span>
            ))}
          </div>
        </div>
      ))}

      <div className="ckw-bed" style={{ top: worldY(BOTTOM_M) + 30 }}>
        <svg viewBox="0 0 400 130" preserveAspectRatio="none" width="100%" height="130">
          <path d="M0 40 Q 60 20 120 34 T 240 30 T 400 36 V 130 H 0 Z" fill="#0B1E22" />
          <path d="M0 58 Q 80 44 160 56 T 400 52 V 130 H 0 Z" fill="#081518" />
          {/* a rusted film reel and an old chappal, half buried */}
          <g transform="translate(250 22)" stroke="#3B4B4A" fill="none" strokeWidth="3"><circle r="18" /><circle r="4" /><circle cx="0" cy="-10" r="4" /><circle cx="9" cy="5" r="4" /><circle cx="-9" cy="5" r="4" /></g>
          <path d="M 70 30 c 10 -8 34 -6 40 2 c 2 6 -20 9 -36 6 c -6 -2 -6 -5 -4 -8 Z" fill="#33464C" />
        </svg>
        {[8, 18, 62, 78, 90].map((x, i) => <i key={i} className="ckw-weed" style={{ left: `${x}%`, height: 40 + (i % 3) * 22, animationDelay: `${-i * 0.7}s` }} />)}
      </div>
    </div>
  );
});

export const WORLD_CSS = `
.ckw { position:absolute; left:0; right:0; top:0; }
.ckw-sky { position:absolute; left:0; right:0; top:0; background:linear-gradient(#050E18, #0C2134 55%, #1B4157); overflow:hidden; }
.ckw-star { position:absolute; border-radius:50%; background:#F6EBCB; animation:ckw-tw 3.5s ease-in-out infinite; }
@keyframes ckw-tw { 0%,100% { opacity:.25; } 50% { opacity:.9; } }
.ckw-far { position:absolute; inset:0; transform:translate(calc(var(--px, 0) * -6px), calc(var(--py, 0) * -4px)); transition:transform .6s ease-out; }
.ckw-moon { position:absolute; left:16%; top:${SKY - 330}px; width:38px; height:38px; border-radius:50%; background:#F6EBCB; box-shadow:0 0 50px 14px rgba(246,235,203,.16);
  transform:translate(calc(var(--px, 0) * -10px), calc(var(--py, 0) * -6px)); transition:transform .6s ease-out; animation:ckw-halo 6s ease-in-out infinite; }
@keyframes ckw-halo { 50% { box-shadow:0 0 70px 22px rgba(246,235,203,.24); } }
.ckw-shoot { position:absolute; left:70%; top:40px; width:90px; height:1.5px; background:linear-gradient(90deg, rgba(246,235,203,0), #F6EBCB); border-radius:2px; opacity:0; transform:rotate(-20deg); animation:ckw-shoot 11s linear infinite 3s; }
.ckw-shoot.two { left:35%; top:90px; width:60px; animation-duration:17s; animation-delay:9s; }
@keyframes ckw-shoot { 0% { opacity:0; transform:rotate(-20deg) translateX(0); } 1% { opacity:1; } 6% { opacity:0; transform:rotate(-20deg) translateX(-220px); } 100% { opacity:0; transform:rotate(-20deg) translateX(-220px); } }
.ckw-palms { position:absolute; left:-44px; bottom:-10px; transform:translateX(calc(var(--px, 0) * 4px)) scale(.78); transform-origin:left bottom; transition:transform .6s ease-out; }
.ckw-frond { animation:ckw-frond 4.5s ease-in-out infinite alternate; }
@keyframes ckw-frond { from { transform:rotate(-4deg); } to { transform:rotate(5deg); } }
.ckw-vala { position:absolute; right:-18px; bottom:-14px; transform:translateX(calc(var(--px, 0) * 3px)); transition:transform .6s ease-out; }
.ckw-arm { transform-box:view-box; transform-origin:214px 132px; animation:ckw-dip 10s ease-in-out infinite; }
@keyframes ckw-dip { 0%, 28% { transform:rotate(0); } 44%, 62% { transform:rotate(-22deg); } 80% { transform:rotate(2deg); } 86%, 100% { transform:rotate(0); } }
.ckw-ripple { position:absolute; left:34px; bottom:6px; width:90px; height:12px; margin-left:-45px; border:1.5px solid rgba(220,235,240,.6); border-radius:50%; opacity:0; animation:ckw-ripple 10s ease-out infinite; }
.ckw-ripple.late { animation-name:ckw-ripple2; }
@keyframes ckw-ripple { 0%, 40% { opacity:0; transform:scale(.3); } 42% { opacity:.9; } 58%, 100% { opacity:0; transform:scale(1.7); } }
@keyframes ckw-ripple2 { 0%, 70% { opacity:0; transform:scale(.3); } 72% { opacity:.8; } 90%, 100% { opacity:0; transform:scale(1.9); } }
.ckw-leap { position:absolute; left:30%; bottom:0; width:120px; height:110px; pointer-events:none; }
.ckw-leapfish { position:absolute; left:0; bottom:-30px; color:#C9D6DC; opacity:0; animation:ckw-leap 9s infinite 2s; filter:drop-shadow(0 0 6px rgba(246,235,203,.35)); }
@keyframes ckw-leap {
  0% { opacity:0; transform:translate(0, 0) rotate(-55deg); animation-timing-function:ease-out; }
  2% { opacity:1; }
  9% { transform:translate(42px, -96px) rotate(0deg); animation-timing-function:ease-in; }
  16% { opacity:1; transform:translate(84px, 0) rotate(60deg); }
  17%, 100% { opacity:0; transform:translate(84px, 10px) rotate(60deg); }
}
.ckw-splash { position:absolute; left:8px; bottom:0; width:26px; height:14px; border-radius:50% 50% 0 0; border:2px solid rgba(220,235,240,.75); border-bottom:0; opacity:0; animation:ckw-splash 9s infinite 2s; }
.ckw-splash.out { left:92px; animation-name:ckw-splash2; }
@keyframes ckw-splash { 0% { opacity:0; transform:scale(.4); } 1% { opacity:1; } 6%, 100% { opacity:0; transform:scale(1.6, 1.2); } }
@keyframes ckw-splash2 { 0%, 15.5% { opacity:0; transform:scale(.4); } 16.5% { opacity:1; } 22%, 100% { opacity:0; transform:scale(1.7, 1.3); } }
.ckw-boat { position:absolute; left:50%; bottom:-34px; transform:translateX(-70%); animation:ckw-bob 3.4s ease-in-out infinite; }
.ckw-boat .lamp { opacity:var(--lamp, 1); transition:opacity .3s linear; }
.ckw-boat circle.lamp, .ckw-boat .lamp circle { animation:ckw-flicker 2.6s steps(1) infinite; }
@keyframes ckw-flicker { 0% { opacity:1; } 18% { opacity:.82; } 22% { opacity:1; } 61% { opacity:.9; } 64% { opacity:1; } 88% { opacity:.86; } }
@keyframes ckw-bob { 0%,100% { transform:translateX(-70%) rotate(-1.5deg); } 50% { transform:translateX(-70%) translateY(4px) rotate(1.5deg); } }
.ckw-sea { position:absolute; left:0; right:0; background:linear-gradient(#1E5266 0, #163F52 4%, #0E2C3D 10%, #081C29 20%, #040E16 38%, #02070B 70%, #010305); }
.ckw-waves { position:absolute; left:-50%; width:200%; height:14px; fill:#1E5266; animation:ckw-wave 6s linear infinite; }
@keyframes ckw-wave { to { transform:translateX(25%); } }
.ckw-shine { position:absolute; left:20%; right:10%; height:2px; background:linear-gradient(90deg, transparent, rgba(255,181,71,.55) 55%, transparent); }
.ckw-rays { position:absolute; left:0; right:0; height:520px; overflow:hidden; pointer-events:none; }
.ckw-rays i { position:absolute; top:0; width:38px; height:100%; background:linear-gradient(rgba(220,235,240,.09), transparent); transform-origin:top; transform:skewX(-14deg); animation:ckw-ray 7s ease-in-out infinite alternate; }
@keyframes ckw-ray { from { opacity:.35; transform:skewX(-18deg); } to { opacity:1; transform:skewX(-8deg); } }
.ckw-tick { position:absolute; right:0; width:8px; border-top:1px solid rgba(243,230,196,.18); }
.ckw-tick.big { width:16px; border-color:rgba(243,230,196,.35); }
.ckw-tick span { position:absolute; right:20px; top:-7px; font-family:var(--font-jetbrains-mono), monospace; font-size:10px; color:rgba(243,230,196,.4); }
.ckw-landmark { position:absolute; left:0; right:0; border-top:1px dashed rgba(243,230,196,.12); }
.ckw-landmark span { position:absolute; right:44px; top:4px; font-family:var(--font-jetbrains-mono), monospace; font-size:10px; letter-spacing:.06em; color:rgba(243,230,196,.38); white-space:nowrap; }
.ckw-speck { position:absolute; border-radius:50%; background:#7CF5E0; box-shadow:0 0 8px 2px rgba(124,245,224,.5); opacity:0; animation:ckw-glow 3s ease-in-out infinite; }
@keyframes ckw-glow { 0%,100% { opacity:0; } 50% { opacity:.75; } }
.ckw-swim { position:absolute; left:0; width:100%; color:rgba(3,12,18,.75); animation:ckw-across 20s linear infinite; pointer-events:none; }
.ckw-swim .ckw-shoal { display:inline-flex; position:relative; pointer-events:auto; padding:6px; }
.ckw-swim .ckw-shoal span { position:relative; }
.ckw-swim.left { animation-name:ckw-back; }
.ckw-swim.left .ckw-shoal { transform:scaleX(-1); }
@keyframes ckw-across { from { transform:translateX(-30%); } to { transform:translateX(110%); } }
@keyframes ckw-back { from { transform:translateX(110%); } to { transform:translateX(-30%); } }
.ckw-bed { position:absolute; left:0; right:0; }
.ckw-weed { position:absolute; bottom:70px; width:6px; border-radius:6px 6px 0 0; background:linear-gradient(#1F4A3C, #0B1E22); transform-origin:bottom; animation:ckw-sway 3.2s ease-in-out infinite alternate; }
@keyframes ckw-sway { from { transform:rotate(-8deg); } to { transform:rotate(8deg); } }
`;
