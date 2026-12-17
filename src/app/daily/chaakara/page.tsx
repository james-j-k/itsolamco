import type { Metadata, Viewport } from "next";
import { chaakaraFonts } from "@/lib/chaakara/fonts";
import ChaakaraGame from "@/components/chaakara/ChaakaraGame";
import JsonLd from "@/components/JsonLd";
import { DAILY, dailyMetadata, gameJsonLd } from "@/lib/dailySeo";

export const metadata: Metadata = dailyMetadata(DAILY.chaakara);

// resizes-content: the on-screen keyboard shrinks the page, so the answer box stays above it
export const viewport: Viewport = { themeColor: "#071521", interactiveWidget: "resizes-content" };

export default async function ChaakaraPage({ searchParams }: { searchParams: Promise<{ day?: string | string[] }> }) {
  // prototype: ?day=1 to 7 plays a day of the draft week
  const n = Number((await searchParams).day);
  const day = Number.isInteger(n) && n >= 1 && n <= 31 ? n : undefined;
  return (
    <div className={chaakaraFonts}>
      {/* the page behind the game is navy too, so no cream strip shows when the phone keyboard slides up */}
      <style>{"html, body { background: #071521 !important; overscroll-behavior: none; }"}</style>
      <JsonLd data={gameJsonLd(DAILY.chaakara)} />
      <ChaakaraGame key={day ?? 0} day={day} />
    </div>
  );
}
