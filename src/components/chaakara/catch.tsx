// What comes up in the net for each level, and how it is drawn. Kept apart from the game so the end card,
// the legend and the reveal all use the same pictures.

export type Level = "Shashi aayi" | "Mathi" | "Buddhijeevi" | "Kollaam" | "Pwoli" | "Kidilan" | "Kodiyil Oruvan";

export const CATCH: Record<Level, { fish: string; points: number; depth: number; emoji: string; stamp: string }> = {
  "Shashi aayi": { fish: "An old chappal", points: 0, depth: 4, emoji: "🩴", stamp: "SHASHI AAYI" },
  Mathi: { fish: "Mathi", points: 10, depth: 10, emoji: "🐟", stamp: "MATHI" },
  Buddhijeevi: { fish: "Unakkameen", points: 15, depth: 15, emoji: "🧠", stamp: "BUDDHIJEEVI" },
  Kollaam: { fish: "Ayala", points: 30, depth: 30, emoji: "🐠", stamp: "KOLLAAM" },
  Pwoli: { fish: "Karimeen", points: 60, depth: 60, emoji: "🐡", stamp: "PWOLI!" },
  Kidilan: { fish: "Neymeen", points: 85, depth: 85, emoji: "🦈", stamp: "KIDILAN!" },
  "Kodiyil Oruvan": { fish: "The golden fish", points: 100, depth: 100, emoji: "🌟", stamp: "KODIYIL ORUVAN" },
};

export const LEGEND: Level[] = ["Mathi", "Kollaam", "Pwoli", "Kidilan", "Kodiyil Oruvan"];

type Look = { body: string; belly: string; fin: string; len: number; tall: number; pattern: "none" | "stripes" | "spots" | "bands" | "shine" };
const LOOK: Record<Exclude<Level, "Shashi aayi">, Look> = {
  Mathi: { body: "#9FB4BD", belly: "#E4ECEE", fin: "#7D939C", len: 1.15, tall: 0.62, pattern: "none" },
  Buddhijeevi: { body: "#B9905A", belly: "#E2C99A", fin: "#8E6A3E", len: 1.05, tall: 0.7, pattern: "none" },
  Kollaam: { body: "#3F7F8C", belly: "#D9E8E6", fin: "#2E6470", len: 1.05, tall: 0.78, pattern: "stripes" },
  Pwoli: { body: "#3D6B52", belly: "#9DBB95", fin: "#2B4F3B", len: 0.9, tall: 1, pattern: "spots" },
  Kidilan: { body: "#5B7FA6", belly: "#DCE6EF", fin: "#3F6188", len: 1.4, tall: 0.6, pattern: "bands" },
  "Kodiyil Oruvan": { body: "#F2B632", belly: "#FFE7A3", fin: "#D98E1C", len: 1.05, tall: 0.85, pattern: "shine" },
};

// One fish, facing right, in a 120 x 80 box. Each kind changes its proportions, colours and markings.
export function Fish({ level, size = 120, title }: { level: Level; size?: number; title?: string }) {
  if (level === "Shashi aayi") return <Chappal size={size} title={title} />;
  const k = LOOK[level];
  const L = 46 * k.len, H = 24 * k.tall, cx = 62, cy = 40;
  const nose = cx + L, tailRoot = cx - L;
  const body = `M ${nose} ${cy} C ${nose - 10} ${cy - H}, ${tailRoot + 14} ${cy - H * 1.05}, ${tailRoot} ${cy} C ${tailRoot + 14} ${cy + H * 1.05}, ${nose - 10} ${cy + H}, ${nose} ${cy} Z`;
  const id = `f-${level.replace(/\s/g, "")}`;
  return (
    <svg viewBox="0 0 120 80" width={size} height={(size * 80) / 120} role="img" aria-label={title ?? LOOK_NAME(level)}>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={k.body} />
          <stop offset="0.55" stopColor={k.body} />
          <stop offset="1" stopColor={k.belly} />
        </linearGradient>
        <clipPath id={`${id}-c`}><path d={body} /></clipPath>
      </defs>
      <path d={`M ${tailRoot + 4} ${cy} L ${tailRoot - 16} ${cy - H * 0.95} Q ${tailRoot - 10} ${cy} ${tailRoot - 16} ${cy + H * 0.95} Z`} fill={k.fin} />
      <path d={`M ${cx + 6} ${cy - H * 0.82} Q ${cx - 6} ${cy - H * 1.55} ${cx - 20} ${cy - H * 0.9} Z`} fill={k.fin} />
      <path d={body} fill={`url(#${id}-g)`} />
      <g clipPath={`url(#${id}-c)`}>
        {k.pattern === "stripes" && [0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M ${tailRoot + 18 + i * 11} ${cy - H} q 4 ${H * 0.5} 0 ${H * 0.9}`} stroke="#1E4B55" strokeWidth="2.2" fill="none" opacity="0.8" />)}
        {k.pattern === "spots" && [[0, -6], [10, -10], [20, -4], [-10, -2], [-2, 6], [12, 4], [-18, -8], [26, 6]].map(([x, y], i) => <circle key={i} cx={cx + x} cy={cy + y} r="2.1" fill="#E8F1D8" opacity="0.85" />)}
        {k.pattern === "bands" && [0, 1, 2, 3, 4, 5, 6].map((i) => <ellipse key={i} cx={tailRoot + 22 + i * 12} cy={cy - 2} rx="2.4" ry={H * 0.45} fill="#2F4F73" opacity="0.55" />)}
        {k.pattern === "shine" && <path d={`M ${tailRoot + 10} ${cy - H * 0.4} Q ${cx} ${cy - H * 1.1} ${nose - 8} ${cy - H * 0.25}`} stroke="#FFF6D2" strokeWidth="4" fill="none" opacity="0.8" />}
        <path d={`M ${cx + L * 0.55} ${cy - H} q -6 ${H} 0 ${H * 2}`} stroke={k.fin} strokeWidth="1.6" fill="none" opacity="0.7" />
      </g>
      <circle cx={nose - 11} cy={cy - H * 0.22} r="3.4" fill="#0B1A24" />
      <circle cx={nose - 10} cy={cy - H * 0.3} r="1.1" fill="#fff" />
    </svg>
  );
}
const LOOK_NAME = (l: Level) => CATCH[l].fish;

function Chappal({ size, title }: { size: number; title?: string }) {
  return (
    <svg viewBox="0 0 120 80" width={size} height={(size * 80) / 120} role="img" aria-label={title ?? "An old chappal"}>
      <g transform="rotate(-14 60 40)">
        <path d="M 22 40 C 22 24, 52 20, 78 24 C 100 27, 104 40, 100 48 C 96 56, 70 58, 44 56 C 28 55, 22 50, 22 40 Z" fill="#6F8A99" />
        <path d="M 26 41 C 26 29, 52 26, 76 29 C 96 32, 99 41, 96 47 C 92 53, 70 54, 46 52 C 31 51, 26 48, 26 41 Z" fill="#93AAB6" />
        <path d="M 74 30 C 64 36, 58 44, 50 50 M 74 30 C 78 40, 80 46, 82 52" stroke="#2B3B45" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M 40 46 l 6 -3 M 56 50 l 5 -4" stroke="#5B7280" strokeWidth="2" />
      </g>
    </svg>
  );
}

// The Chinese fishing net of the Kochi shore, as a silhouette with its lantern.
export function CheenaVala({ width = 260 }: { width?: number }) {
  return (
    <svg viewBox="0 0 260 200" width={width} height={(width * 200) / 260} aria-hidden="true">
      <defs>
        <radialGradient id="ck-lamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFD58A" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#FFB547" stopOpacity="0.45" />
          <stop offset="1" stopColor="#FFB547" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g stroke="#06121C" strokeLinecap="round" fill="none">
        {/* the platform and the post the arm rocks on */}
        <path d="M 168 196 L 168 150 L 250 150" strokeWidth="6" />
        <path d="M 200 150 L 214 128 L 228 150" strokeWidth="4" />
      </g>
      {/* the arm: poles, ropes, stones and net rock together, dipping the net into the sea */}
      <g className="ckw-arm" stroke="#06121C" strokeLinecap="round" fill="none">
        <path d="M 182 150 L 40 30" strokeWidth="5" />
        <path d="M 196 150 L 70 22" strokeWidth="5" />
        <path d="M 200 150 L 236 96" strokeWidth="4" />
        <path d="M 236 96 L 248 150" strokeWidth="3" />
        {/* the ropes and the counterweight stones */}
        <path d="M 40 30 L 236 96 M 70 22 L 236 96" strokeWidth="1.4" />
        <path d="M 226 110 l 0 14 M 232 116 l 0 16 M 240 112 l 0 12" strokeWidth="5" />
        {/* the net, hanging from the tips of the poles */}
        <path d="M 40 30 Q 24 96 46 140 Q 76 160 110 140 Q 112 80 70 22" strokeWidth="1.6" />
        <path d="M 46 140 L 40 30 M 60 148 L 52 26 M 78 152 L 62 24 M 94 148 L 66 23 M 110 140 L 70 22" strokeWidth="0.9" />
        <path d="M 30 70 Q 70 82 108 70 M 33 100 Q 72 114 110 102 M 40 124 Q 76 138 110 126" strokeWidth="0.9" />
      </g>
      <circle cx="160" cy="138" r="34" fill="url(#ck-lamp)" />
      <rect x="156" y="132" width="8" height="12" rx="2" fill="#FFB547" />
      <path d="M 160 126 l 0 6" stroke="#06121C" strokeWidth="1.5" />
    </svg>
  );
}

// The net that drops through the water in the reveal.
export function DropNet() {
  return (
    <svg viewBox="0 0 120 110" width="124" height="114" aria-hidden="true">
      <path d="M 60 0 L 60 18" stroke="#D8C9A3" strokeWidth="2" />
      <path d="M 60 18 L 14 40 M 60 18 L 106 40" stroke="#D8C9A3" strokeWidth="1.6" />
      <path d="M 14 40 Q 18 96 60 104 Q 102 96 106 40" stroke="#E9DDBA" strokeWidth="2" fill="rgba(233,221,186,0.06)" />
      <path d="M 14 40 L 106 40" stroke="#E9DDBA" strokeWidth="2.5" />
      {[24, 36, 48, 60, 72, 84, 96].map((x) => <path key={x} d={`M ${x} 40 Q ${x + (60 - x) * 0.25} 80 ${60 + (x - 60) * 0.35} 102`} stroke="#E9DDBA" strokeWidth="0.9" opacity="0.8" fill="none" />)}
      {[54, 68, 82, 94].map((y) => <path key={y} d={`M ${16 + (y - 40) * 0.2} ${y} Q 60 ${y + 10} ${104 - (y - 40) * 0.2} ${y}`} stroke="#E9DDBA" strokeWidth="0.9" opacity="0.8" fill="none" />)}
    </svg>
  );
}

// A country boat with its kerosene lantern; the lantern's glow is set from outside (--lamp) to show time running out.
export function Vallam() {
  return (
    <svg viewBox="0 -20 220 140" width="220" height="140" aria-hidden="true" style={{ overflow: "visible" }}>
      <defs>
        <radialGradient id="ck-boatlamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFD58A" stopOpacity="0.9" />
          <stop offset="0.4" stopColor="#FFB547" stopOpacity="0.35" />
          <stop offset="1" stopColor="#FFB547" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="lamp">
        <circle cx="150" cy="44" r="52" fill="url(#ck-boatlamp)" />
        <ellipse cx="150" cy="104" rx="46" ry="6" fill="#FFB547" opacity="0.22" />
      </g>
      <path d="M 150 30 L 150 40" stroke="#06121C" strokeWidth="2" />
      <rect x="145" y="40" width="10" height="13" rx="2.5" fill="#FFB547" className="lamp" />
      <path d="M 150 53 L 150 80" stroke="#06121C" strokeWidth="3" />
      <path d="M 18 70 Q 30 92 70 96 L 160 96 Q 196 92 206 66 Q 180 80 110 80 Q 46 80 18 70 Z" fill="#06121C" />
      <path d="M 64 80 L 96 40 M 96 40 L 100 80" stroke="#06121C" strokeWidth="3" strokeLinecap="round" />
      <circle cx="96" cy="36" r="6" fill="#06121C" />
      <path d="M 40 84 L 18 112" stroke="#06121C" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
