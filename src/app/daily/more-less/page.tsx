import type { Metadata } from "next";
import MoreLessGame from "@/components/moreLess/MoreLessGame";
import JsonLd from "@/components/JsonLd";
import { DAILY, dailyMetadata, gameJsonLd } from "@/lib/dailySeo";

export const metadata: Metadata = dailyMetadata(DAILY.moreLess);

export default async function MoreLessPage({ searchParams }: { searchParams: Promise<{ day?: string | string[] }> }) {
  // while it is being built, ?day=N plays a practice day
  const n = Number((await searchParams).day);
  const day = Number.isInteger(n) && n >= 1 && n <= 60 ? n : undefined;
  return (
    <>
      <JsonLd data={gameJsonLd(DAILY.moreLess)} />
      <MoreLessGame key={day ?? 0} day={day} />
    </>
  );
}
