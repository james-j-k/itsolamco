import { Anek_Malayalam, Shrikhand } from "next/font/google";

// Chaakara's lettering, only downloaded on its own pages.
// Anek Malayalam carries both scripts (ചാകര and the English prompts) and stretches wide for the title.
// Shrikhand is the painted-signboard face used only for the catch stamp ("KIDILAN!").
const anek = Anek_Malayalam({ subsets: ["malayalam", "latin"], axes: ["wdth"], variable: "--font-ck", display: "swap" });
const stamp = Shrikhand({ weight: "400", subsets: ["latin"], variable: "--font-ck-stamp", display: "swap" });

export const chaakaraFonts = `${anek.variable} ${stamp.variable}`;
