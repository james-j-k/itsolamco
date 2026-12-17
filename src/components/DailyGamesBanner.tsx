import Link from "next/link";

// A slim line under the nav that points at the daily games. The whole line is one link to /daily.
export default function DailyGamesBanner() {
  return (
    <Link
      href="/daily"
      aria-label="Daily games: Chaakara and Emoji Pictionary. Play free."
      className="dg group flex min-h-11 items-center justify-center gap-x-3 border-b border-[#1C1712]/15 bg-[#EFE7D4] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#1C1712] transition-colors hover:bg-[#E7DDC5] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#B8451D] md:text-xs"
    >
      <style>{CSS}</style>
      <span className="dg-dot" aria-hidden="true" />
      <span className="font-semibold">Daily games</span>
      <span className="hidden text-[#1C1712]/70 sm:inline">
        Chaakara <span lang="ml" className="normal-case tracking-normal">ചാകര</span> · Emoji Pictionary
      </span>
      <span className="whitespace-nowrap text-[#B8451D] underline-offset-4 group-hover:underline">Play free →</span>
    </Link>
  );
}

const CSS = `
.dg-dot { width:7px; height:7px; border-radius:50%; background:#B8451D; flex:none; }
@media (prefers-reduced-motion: no-preference) { .dg-dot { animation:dg-blink 1.6s ease-in-out infinite; } }
@keyframes dg-blink { 50% { opacity:.3; } }
`;
