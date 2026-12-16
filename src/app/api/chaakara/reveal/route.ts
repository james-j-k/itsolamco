import { NextRequest, NextResponse } from "next/server";
import { chaakaraGame } from "@/lib/chaakara/data";
import { finishedPrompts } from "@/lib/chaakara/done";

// After a prompt: the best answer and a few rare ones the player could have given. Only for prompts this player has
// already finished, so the rare answers can't be read before playing.
export async function GET(request: NextRequest) {
  const { game } = await chaakaraGame(request.nextUrl.searchParams.get("day"));
  const done = new Set(finishedPrompts(request, game.date));
  const order = ["Kodiyil Oruvan", "Kidilan", "Pwoli", "Kollaam", "Mathi"];
  const pick = (n: number, list: { label: string; level: string }[]) => {
    const out: { label: string; level: string }[] = [];
    for (const lvl of order) for (const a of list) if (a.level === lvl && out.length < n) out.push({ label: a.label, level: a.level });
    return out;
  };
  return NextResponse.json(
    {
      prompts: game.prompts
        .filter((p) => done.has(p.id))
        .map((p) => ({
          id: p.id,
          count: p.answers.length,
          best: pick(4, p.answers),
          common: p.answers.filter((a) => a.level === "Mathi").slice(0, 3).map((a) => a.label),
        })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
