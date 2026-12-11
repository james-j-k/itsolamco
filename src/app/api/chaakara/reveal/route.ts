import { NextResponse } from "next/server";
import { chaakaraData } from "@/lib/chaakara/data";

// After the game: for each prompt, the best answer and a few rare ones the player could have given.
// PROTOTYPE: anyone can ask for this. The real game will only answer once today's game is finished on that phone.
export async function GET() {
  const { game } = await chaakaraData();
  const order = ["Kodiyil Oruvan", "Kidilan", "Pwoli", "Kollaam", "Mathi"];
  const pick = (n: number, list: { label: string; level: string }[]) => {
    const out: { label: string; level: string }[] = [];
    for (const lvl of order) for (const a of list) if (a.level === lvl && out.length < n) out.push({ label: a.label, level: a.level });
    return out;
  };
  return NextResponse.json(
    {
      prompts: game.prompts.map((p) => ({
        id: p.id,
        count: p.answers.length,
        best: pick(4, p.answers),
        common: p.answers.filter((a) => a.level === "Mathi").slice(0, 3).map((a) => a.label),
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
