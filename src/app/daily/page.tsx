import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import BrandFooter from "@/components/GameBrand";
import JsonLd from "@/components/JsonLd";
import { DAILY, dailyMetadata, hubJsonLd } from "@/lib/dailySeo";

export const metadata: Metadata = dailyMetadata(DAILY.hub);

// itsolamco.in/daily lists the daily games. Each game lives at its own address under it, e.g. /daily/chaakara.
const GAMES = [
  {
    href: "/daily/chaakara",
    name: "Chaakara",
    malayalam: "ചാകര",
    line: "Five prompts a day. Name a Malayalam film or character. The rarer your answer, the deeper your net dives.",
    meta: "5 prompts · about 2 minutes · new every day",
    look: "chaakara",
  },
  {
    href: "/daily/emoji",
    name: "Emoji Pictionary",
    malayalam: "",
    line: "Five rows of emoji, each one a Malayalam film. Name them in three tries.",
    meta: "5 puzzles · about 3 minutes · new every day",
    look: "emoji",
    emoji: "🎬🥭🌧️",
  },
  {
    href: "/daily/more-less",
    name: "More or Less",
    malayalam: "",
    line: "One film shows its number. Is the next film's box office, IMDb rating or release date more, or less? Chain right answers for a streak.",
    meta: "9 questions · about 3 minutes · new every day",
    look: "moreless",
    emoji: "",
  },
];

// How each game's card looks on the list.
const LOOKS = {
  chaakara: { card: "bg-[#071521] text-[#F3E6C4]", kicker: "text-[#7CF5E0]", body: "text-[#D9E3DC]", meta: "text-[#9DB3BA]", btn: "bg-[#FFB23E] text-[#071521] group-hover:bg-[#FFC265]" },
  emoji: { card: "bg-[#FFD34E] text-[#1C1712]", kicker: "text-[#8A2F0E]", body: "text-[#1C1712]", meta: "text-[#4A3F2E]", btn: "bg-[#B8451D] text-[#FFF4CC] group-hover:bg-[#9E3A16]" },
  moreless: { card: "bg-[#141417] text-[#EDEBE6]", kicker: "text-[#8D8D95]", body: "text-[#C9C7C1]", meta: "text-[#8D8D95]", btn: "bg-[#EDEBE6] text-[#141417] group-hover:bg-white" },
} as const;

// Games that are not ready yet. They are shown so people know more is coming.
const SOON = ["More daily games"];

export default function DailyPage() {
  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#1C1712]">
      <JsonLd data={hubJsonLd()} />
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
          {GAMES.map((g) => {
            const c = LOOKS[g.look as keyof typeof LOOKS];
            return (
              <li key={g.href}>
                <Link
                  href={g.href}
                  className={`group block rounded-2xl border-2 border-[#1C1712] p-6 md:p-8 shadow-[6px_6px_0_#1C1712] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B8451D] ${c.card}`}
                >
                  <p className={`font-mono text-xs tracking-[0.25em] uppercase ${c.kicker}`}>Daily</p>
                  <h2 className="mt-3 font-display text-4xl md:text-5xl uppercase">
                    {g.name}{" "}
                    {g.malayalam && <span className="normal-case text-[#7CF5E0]" lang="ml">{g.malayalam}</span>}
                  </h2>
                  {g.emoji && <p className="mt-2 text-4xl tracking-widest" aria-hidden="true">{g.emoji}</p>}
                  <p className={`mt-3 max-w-lg text-base md:text-lg leading-relaxed ${c.body}`}>{g.line}</p>
                  <p className={`mt-4 font-mono text-xs tracking-[0.15em] uppercase ${c.meta}`}>{g.meta}</p>
                  <span className={`mt-6 inline-flex min-h-11 items-center rounded-lg px-6 font-mono text-sm tracking-[0.2em] uppercase ${c.btn}`}>Play {g.name} →</span>
                </Link>
              </li>
            );
          })}
          {SOON.map((name) => (
            <li key={name} className="rounded-2xl border-2 border-dashed border-[#1C1712]/50 p-6 md:p-8" aria-label={`${name}, coming soon`}>
              <p className="font-mono text-xs tracking-[0.25em] uppercase text-[#6A6357]">Coming soon</p>
              <h2 className="mt-3 font-display text-3xl md:text-4xl uppercase text-[#1C1712]/60">{name}</h2>
            </li>
          ))}
        </ul>

        <BrandFooter logo={false} />
      </main>
    </div>
  );
}
