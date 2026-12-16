import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";

export const metadata: Metadata = {
  title: "Daily games · It's Olam Company",
  description: "A new Malayalam cinema game every day, free to play, no sign-up.",
};

// itsolamco.in/daily lists the daily games. Each game lives at its own address under it, e.g. /daily/chaakara.
const GAMES = [
  {
    href: "/daily/chaakara",
    name: "Chaakara",
    malayalam: "ചാകര",
    line: "Five prompts a day. Name a Malayalam film or character. The rarer your answer, the deeper your net dives.",
    meta: "5 prompts · about 2 minutes · new every day",
  },
];

export default function DailyPage() {
  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#1C1712]">
      <nav className="sticky top-0 z-50 bg-[#F5F0E6] border-b-2 border-[#1C1712] px-8 py-4 flex items-center">
        <Link href="/">
          <Image src="/logo.png" alt="It's Olam Company" width={2000} height={1042} className="h-12 w-auto" />
        </Link>
      </nav>

      <main className="max-w-3xl mx-auto px-6 md:px-8 py-12 md:py-20">
        <Link href="/" className="inline-flex min-h-11 items-center font-mono text-xs tracking-[0.2em] uppercase text-[#B8451D] hover:underline">
          ← Back home
        </Link>
        <h1 className="font-display text-5xl md:text-6xl mt-6 mb-3 uppercase">Daily games</h1>
        <p className="mb-10 max-w-xl text-lg leading-relaxed text-[#1C1712]/80">
          A little Mollywood trivia every day, free to play, with no sign-up. Come back tomorrow for a new one.
        </p>

        <ul className="grid gap-6">
          {GAMES.map((g) => (
            <li key={g.href}>
              <Link
                href={g.href}
                className="group block rounded-2xl border-2 border-[#1C1712] bg-[#071521] p-6 md:p-8 text-[#F3E6C4] shadow-[6px_6px_0_#1C1712] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B8451D]"
              >
                <p className="font-mono text-xs tracking-[0.25em] uppercase text-[#7CF5E0]">Today</p>
                <h2 className="mt-3 font-display text-4xl md:text-5xl uppercase">
                  {g.name} <span className="normal-case text-[#7CF5E0]" lang="ml">{g.malayalam}</span>
                </h2>
                <p className="mt-3 max-w-lg text-base md:text-lg leading-relaxed text-[#D9E3DC]">{g.line}</p>
                <p className="mt-4 font-mono text-xs tracking-[0.15em] uppercase text-[#9DB3BA]">{g.meta}</p>
                <span className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#FFB23E] px-6 font-mono text-sm tracking-[0.2em] uppercase text-[#071521] group-hover:bg-[#FFC265]">
                  Play {g.name} →
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-10 font-mono text-xs tracking-[0.15em] uppercase text-[#6A6357]">More daily games are on the way.</p>
      </main>
    </div>
  );
}
