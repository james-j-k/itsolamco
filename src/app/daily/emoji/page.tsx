import type { Metadata } from "next";
import EmojiGame from "@/components/emoji/EmojiGame";
import JsonLd from "@/components/JsonLd";
import { DAILY, dailyMetadata, gameJsonLd } from "@/lib/dailySeo";

export const metadata: Metadata = dailyMetadata(DAILY.emoji);

export default async function EmojiPage({ searchParams }: { searchParams: Promise<{ day?: string | string[] }> }) {
  // while it is being built, ?day=N plays a practice day
  const n = Number((await searchParams).day);
  const day = Number.isInteger(n) && n >= 1 && n <= 60 ? n : undefined;
  return (
    <>
      <JsonLd data={gameJsonLd(DAILY.emoji)} />
      <EmojiGame key={day ?? 0} day={day} />
    </>
  );
}
