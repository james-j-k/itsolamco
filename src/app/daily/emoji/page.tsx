import type { Metadata } from "next";
import EmojiGame from "@/components/emoji/EmojiGame";

export const metadata: Metadata = {
  title: "Emoji Pictionary · daily Malayalam film game",
  description: "Five rows of emoji, each one a Malayalam film. Name them in three tries.",
  robots: { index: false, follow: false }, // until it is ready to launch
};

export default async function EmojiPage({ searchParams }: { searchParams: Promise<{ day?: string | string[] }> }) {
  // while it is being built, ?day=N plays a practice day
  const n = Number((await searchParams).day);
  const day = Number.isInteger(n) && n >= 1 && n <= 60 ? n : undefined;
  return <EmojiGame key={day ?? 0} day={day} />;
}
