import { after, NextRequest, NextResponse } from "next/server";
import { chaakaraGame } from "@/lib/chaakara/data";
import { warm } from "@/lib/chaakara/match";

// Today's prompts, without their answers.
export async function GET(request: NextRequest) {
  try {
    const { game, days, films, characters } = await chaakaraGame(request.nextUrl.searchParams.get("day"));
    // While the player reads the start screen, get the answer checker ready, so the first guess isn't slow.
    after(() => { for (const p of game.prompts) warm(p.answers, p.kind === "character" ? characters : films); });
    return NextResponse.json(
      { no: game.no, date: game.date, days, prompts: game.prompts.map((p) => ({ id: p.id, prompt: p.prompt, kind: p.kind, example: p.hints?._example })) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "No game today." }, { status: 503 });
  }
}
