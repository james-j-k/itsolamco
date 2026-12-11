import type { Metadata, Viewport } from "next";
import { chaakaraFonts } from "@/lib/chaakara/fonts";
import ChaakaraGame from "@/components/chaakara/ChaakaraGame";

export const metadata: Metadata = {
  title: "Chaakara · daily Malayalam cinema game",
  description: "Five prompts a day. Name a film, and the rarer your answer, the better your catch.",
  robots: { index: false, follow: false }, // prototype
};

// resizes-content: the on-screen keyboard shrinks the page, so the answer box stays above it
export const viewport: Viewport = { themeColor: "#071521", interactiveWidget: "resizes-content" };

export default function ChaakaraPage() {
  return (
    <div className={chaakaraFonts}>
      <ChaakaraGame />
    </div>
  );
}
